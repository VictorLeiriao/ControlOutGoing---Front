const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/services/categoryArchive.ts'],bundle:true,write:false,format:'iife',globalName:'CategoryArchiveTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4419'},windowsHide:true})
const token=owner=>'a.'+Buffer.from(JSON.stringify({sub:String(owner),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.z'
;(async()=>{let browser;try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({serviceWorkers:'block'})
 const names=new Set(['Mercado','Moradia'])
 let switchOwnerOnPost=false
 await page.route('**/archive-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
 await page.route('**/api/v1/Category',async route=>{
  if(route.request().method()==='GET')return route.fulfill({contentType:'application/json',body:JSON.stringify({value:[...names].map((name,id)=>({id:id+1,name}))})})
  const {name}=route.request().postDataJSON()
  if(names.has(name))return route.fulfill({status:409,body:'{}'})
  names.add(name)
  if(switchOwnerOnPost){switchOwnerOnPost=false;await page.evaluate(value=>localStorage.setItem('authToken',value),token(8))}
  return route.fulfill({contentType:'application/json',body:'{}'})
 })
 await page.goto('http://127.0.0.1:4419/archive-test')
 await page.evaluate(value=>localStorage.setItem('authToken',value),token(7))
 await page.addScriptTag({content:bundle})
 const password='senha longa de teste 123'
 const bytes=await page.evaluate(async password=>[...new Uint8Array(await (await CategoryArchiveTest.exportCategories(password)).arrayBuffer())],password)
 assert.equal(Buffer.from(bytes).includes('Mercado'),false)
 const wrong=await page.evaluate(async bytes=>{try{await CategoryArchiveTest.readCategories(new File([new Uint8Array(bytes)],'c.mcategorias'),'senha errada longa 123');return false}catch{return true}},bytes)
 assert.equal(wrong,true)
 const tampered=[...bytes];tampered[tampered.length-1]^=1
 const rejectsTamper=await page.evaluate(async({bytes,password})=>{try{await CategoryArchiveTest.readCategories(new File([new Uint8Array(bytes)],'c.mcategorias'),password);return false}catch{return true}},{bytes:tampered,password})
 assert.equal(rejectsTamper,true)
 names.delete('Moradia')
 const result=await page.evaluate(async({bytes,password})=>{
  const archive=await CategoryArchiveTest.readCategories(new File([new Uint8Array(bytes)],'c.mcategorias'),password)
  const before=await CategoryArchiveTest.planCategories(archive)
  const restored=await CategoryArchiveTest.restoreCategories(archive)
  const after=await CategoryArchiveTest.planCategories(archive)
  return {before,restored,after}
 },{bytes,password})
 assert.deepEqual(result.before.newNames,['Moradia'])
 assert.equal(result.restored.added,1)
 assert.equal(result.after.newNames.length,0)
 names.delete('Moradia')
 switchOwnerOnPost=true
 const switched=await page.evaluate(async({bytes,password})=>{
  const archive=await CategoryArchiveTest.readCategories(new File([new Uint8Array(bytes)],'c.mcategorias'),password)
  try{await CategoryArchiveTest.restoreCategories(archive);return ''}catch(error){return error.message}
 },{bytes,password})
 assert.match(switched,/conta mudou durante a restauração/)
 const otherAccount=await page.evaluate(async({bytes,password,token})=>{localStorage.setItem('authToken',token);try{await CategoryArchiveTest.readCategories(new File([new Uint8Array(bytes)],'c.mcategorias'),password);return false}catch{return true}},{bytes,password,token:token(8)})
 assert.equal(otherAccount,true)
 console.log('Category archive OK')
}finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
