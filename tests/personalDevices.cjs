const assert=require('node:assert/strict')
const http=require('node:http')
const {chromium}=require('playwright-core')
const {buildSync}=require('esbuild')

const code=buildSync({entryPoints:['src/services/diarySync.ts'],bundle:true,write:false,format:'iife',globalName:'PersonalSyncTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const docs=new Map([
 ['notes',{name:'notes',body:JSON.stringify([{id:'a',text:'Before'}]),revision:1}],
 ['goals',{name:'goals',body:JSON.stringify([{id:'g',title:'Before'}]),revision:1}]
])
const versions=[]
const server=http.createServer((request,response)=>{
 const path=new URL(request.url,'http://127.0.0.1').pathname
 if(path==='/test'){response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Personal devices</title>');return}
 response.setHeader('Content-Type','application/json')
 if(path==='/api/v1/personal'&&request.method==='GET'){response.end(JSON.stringify({documents:[...docs.values()]}));return}
 if(path==='/api/v1/versions'&&request.method==='GET'){response.end('[]');return}
 if(path==='/api/v1/personal'&&request.method==='POST'){
  let text='';request.on('data',part=>text+=part);request.on('end',()=>{
   const item=JSON.parse(text),current=docs.get(item.name)
   if(item.revision!==(current?.revision||0)){response.writeHead(409);response.end('{}');return}
   docs.set(item.name,{name:item.name,body:item.body,revision:item.revision+1})
   response.end(JSON.stringify({revision:item.revision+1}))
  });return
 }
 if(path==='/api/v1/versions'&&request.method==='POST'){
  let text='';request.on('data',part=>text+=part);request.on('end',()=>{const entry=JSON.parse(text);versions.push(entry);response.end(JSON.stringify({id:entry.id}))});return
 }
 response.writeHead(404);response.end('{}')
})
const token='test.'+Buffer.from(JSON.stringify({sub:'1',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.test'
async function device(browser){
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage()
 await page.goto('http://127.0.0.1:4416/test')
 await page.evaluate(token=>localStorage.setItem('authToken',token),token)
 await page.reload();await page.addScriptTag({content:code})
 return {context,page}
}
const sync=page=>page.evaluate(()=>PersonalSyncTest.sync())
const save=(page,name,rows)=>page.evaluate(({name,rows})=>PersonalSyncTest.saveDocument(PersonalSyncTest.prefix()+name,JSON.stringify(rows)),{name,rows})

;(async()=>{
 await new Promise(resolve=>server.listen(4416,'127.0.0.1',resolve))
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  const first=await device(browser),second=await device(browser)
  await sync(first.page);await sync(second.page)

  await first.context.setOffline(true)
  await save(first.page,'notes',[])
  await assert.rejects(sync(first.page))
  assert.equal(JSON.parse(docs.get('notes').body).length,1)
  await first.context.setOffline(false)
  await sync(first.page)
  assert.deepEqual(JSON.parse(docs.get('notes').body),[])
  assert.equal(await first.page.evaluate(()=>PersonalSyncTest.unsent().some(key=>key.endsWith('.notes'))),false)

  await save(first.page,'goals',[{id:'g',title:'First edit'}])
  await save(second.page,'goals',[{id:'g',title:'Second edit'}])
  await sync(first.page);await sync(second.page)
  assert.equal(JSON.parse(docs.get('goals').body)[0].title,'First edit')
  assert.equal(versions.some(entry=>entry.name==='goals'&&entry.source==='conflict'&&entry.body.includes('Second edit')),true)
  assert.equal(await second.page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('conflict.')&&key.endsWith('.goals'))),true)

  await first.context.close();await second.context.close()
  console.log('Two browser profiles: personal offline deletion, reconnect and concurrent edit history OK')
 }finally{await browser?.close();server.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
