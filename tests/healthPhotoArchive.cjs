const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/services/healthPhotoArchive.ts'],bundle:true,write:false,format:'iife',globalName:'PhotoArchiveTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4418'},windowsHide:true})
const token=owner=>'a.'+Buffer.from(JSON.stringify({sub:String(owner),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.z'
;(async()=>{let browser;try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({serviceWorkers:'block'})
 const payload={revision:'11111111-1111-4111-8111-111111111111',salt:Buffer.alloc(16,1).toString('base64'),iv:Buffer.alloc(12,2).toString('base64'),ciphertext:Buffer.alloc(32,3).toString('base64')}
 const records=new Map([['2026-12-01',payload]])
 await page.route('**/archive-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
 await page.route('**/api/v1/health-photos**',route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/api/v1/health-photos')return route.fulfill({contentType:'application/json',body:JSON.stringify({photos:[...records].map(([date,row])=>({date,revision:row.revision,deleted:false}))})})
  const date=path.split('/').at(-1)
  if(route.request().method()==='GET')return route.fulfill({contentType:'application/json',body:JSON.stringify(records.get(date))})
  if(records.has(date))return route.fulfill({status:409,body:'{}'})
  const data=route.request().postDataJSON()
  if(data.expected!=='00000000-0000-0000-0000-000000000000')return route.fulfill({status:400,body:'{}'})
  records.set(date,data)
  return route.fulfill({contentType:'application/json',body:JSON.stringify({revision:data.revision})})
 })
 await page.goto('http://127.0.0.1:4418/archive-test')
 await page.evaluate(value=>localStorage.setItem('authToken',value),token(7))
 await page.addScriptTag({content:bundle})
 const password='senha longa de teste 123'
 const bytes=await page.evaluate(async password=>[...new Uint8Array(await (await PhotoArchiveTest.exportHealthPhotos(password)).arrayBuffer())],password)
 assert.equal(Buffer.from(bytes).includes(payload.ciphertext),false)
 const badPassword=await page.evaluate(async bytes=>{try{await PhotoArchiveTest.readHealthPhotos(new File([new Uint8Array(bytes)],'f.mfotos'),'senha errada longa 123');return false}catch{return true}},bytes)
 assert.equal(badPassword,true)
 const tampered=[...bytes];tampered[tampered.length-1]^=1
 const badTamper=await page.evaluate(async({bytes,password})=>{try{await PhotoArchiveTest.readHealthPhotos(new File([new Uint8Array(bytes)],'f.mfotos'),password);return false}catch{return true}},{bytes:tampered,password})
 assert.equal(badTamper,true)
 records.clear()
 const result=await page.evaluate(async({bytes,password})=>{
  const archive=await PhotoArchiveTest.readHealthPhotos(new File([new Uint8Array(bytes)],'f.mfotos'),password)
  const before=await PhotoArchiveTest.planHealthPhotos(archive)
  const restored=await PhotoArchiveTest.restoreHealthPhotos(archive)
  const after=await PhotoArchiveTest.planHealthPhotos(archive)
  return {before,restored,after}
 },{bytes,password})
 assert.equal(result.before.newDates.length,1)
 assert.equal(result.restored.added,1)
 assert.deepEqual(result.after.conflicts,['2026-12-01'])
 const otherAccount=await page.evaluate(async({bytes,password,token})=>{localStorage.setItem('authToken',token);try{await PhotoArchiveTest.readHealthPhotos(new File([new Uint8Array(bytes)],'f.mfotos'),password);return false}catch{return true}},{bytes,password,token:token(8)})
 assert.equal(otherAccount,true)
 console.log('Health photo archive OK')
}finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
