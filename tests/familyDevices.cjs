const assert=require('node:assert/strict')
const http=require('node:http')
const {chromium}=require('playwright-core')
const {buildSync}=require('esbuild')

const code=buildSync({entryPoints:['src/services/familySync.ts'],bundle:true,write:false,format:'iife',globalName:'FamilySyncTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const space='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
let rows=[{id:'a',title:'Before'}],revision=1,holdNextPut=false,releasePut
const server=http.createServer((request,response)=>{
 const path=new URL(request.url,'http://127.0.0.1').pathname
 if(path==='/test'){response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Family devices</title>');return}
 response.setHeader('Content-Type','application/json')
 if(path===`/api/v1/family/${space}`&&request.method==='GET'){
  response.end(JSON.stringify({documents:[{name:'agenda',body:JSON.stringify(rows),revision}]}));return
 }
 if(path===`/api/v1/family/${space}/documents`&&request.method==='PUT'){
  let text='';request.on('data',chunk=>text+=chunk);request.on('end',async()=>{
   if(holdNextPut){holdNextPut=false;await new Promise(resolve=>{releasePut=resolve})}
   const change=JSON.parse(text)
   if(change.revision!==revision){response.writeHead(409);response.end(JSON.stringify({message:'Conflito'}));return}
   rows=JSON.parse(change.body);revision++;response.end(JSON.stringify({revision}))
  });return
 }
 response.writeHead(404);response.end('{}')
})
const jwt=id=>'test.'+Buffer.from(JSON.stringify({sub:String(id),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.test'
async function device(browser,id){
 const context=await browser.newContext({serviceWorkers:'block'})
 const page=await context.newPage()
 await page.goto('http://127.0.0.1:4415/test')
 await page.evaluate(token=>localStorage.setItem('authToken',token),jwt(id))
 await page.reload()
 await page.addScriptTag({content:code})
 return {context,page}
}
async function queue(page,owner,base,next){
 await page.evaluate(({space,owner,base,next})=>FamilySyncTest.queueFamilyRows(owner,space,'agenda',base,next),{space,owner,base,next})
}
async function flush(page){return page.evaluate(space=>FamilySyncTest.flushFamilySpace(space),space)}

;(async()=>{
 await new Promise(resolve=>server.listen(4415,'127.0.0.1',resolve))
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  const first=await device(browser,1),second=await device(browser,2)
  let base=structuredClone(rows)
  await queue(first.page,'1',base,[...base,{id:'b',title:'From first'}])
  await queue(second.page,'2',base,[{id:'a',title:'From second'}])
  await flush(first.page)
  await second.context.setOffline(true)
  await assert.rejects(flush(second.page))
  assert.equal(rows.find(row=>row.id==='a').title,'Before')
  await second.context.setOffline(false)
  await flush(second.page)
  assert.deepEqual(rows.map(row=>row.title),['From second','From first'])
  assert.equal(await second.page.evaluate(space=>FamilySyncTest.queuedFamilyRows('2',space,'agenda'),space),null)

  base=structuredClone(rows)
  await queue(first.page,'1',base,[...base.filter(row=>row.id!=='a')])
  await queue(second.page,'2',base,base.map(row=>row.id==='a'?{...row,title:'Concurrent edit'}:row))
  await flush(first.page)
  await assert.rejects(flush(second.page))
  assert.equal(rows.some(row=>row.id==='a'),false)
  const conflict=await second.page.evaluate(space=>FamilySyncTest.familyQueueItems().find(item=>item.space===space)?.conflict,space)
  assert.equal(conflict,true)

  base=structuredClone(rows)
  await queue(first.page,'1',base,[...base,{id:'c',title:'First edit'}])
  holdNextPut=true
  const sending=flush(first.page)
  for(let attempt=0;attempt<50&&!releasePut;attempt++)await new Promise(resolve=>setTimeout(resolve,10))
  assert.equal(typeof releasePut,'function')
  await queue(first.page,'1',base,[...base,{id:'c',title:'First edit'},{id:'d',title:'Edited during send'}])
  releasePut();await sending
  const pending=await first.page.evaluate(space=>FamilySyncTest.queuedFamilyRows('1',space,'agenda'),space)
  assert.deepEqual(pending.map(row=>row.id),['b','c','d'])
  await flush(first.page)
  assert.deepEqual(rows.map(row=>row.id),['b','c','d'])
  await first.context.close();await second.context.close()
  console.log('Two browser profiles: offline retry, independent merge, delete conflict and edit during send OK')
 }finally{await browser?.close();server.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
