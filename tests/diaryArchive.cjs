const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/services/diaryArchive.ts'],bundle:true,write:false,format:'iife',globalName:'DiaryArchiveTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4417'},windowsHide:true})
const token=owner=>'a.'+Buffer.from(JSON.stringify({sub:String(owner),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.z'
;(async()=>{let browser;try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({serviceWorkers:'block'})
 const docs=new Map([['goals',{name:'goals',body:'[{"id":"goal","title":"Casa"}]',revision:1}]])
 await page.route('**/archive-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
 await page.route('**/api/v1/personal',async route=>{
  if(route.request().method()==='GET')return route.fulfill({contentType:'application/json',body:JSON.stringify({documents:[...docs.values()]})})
  const data=route.request().postDataJSON()
  if(docs.has(data.name)||data.revision!==0)return route.fulfill({status:409,body:'{}'})
  docs.set(data.name,{name:data.name,body:data.body,revision:1})
  return route.fulfill({contentType:'application/json',body:'{"revision":1}'})
 })
 await page.goto('http://127.0.0.1:4417/archive-test')
 await page.evaluate(value=>localStorage.setItem('authToken',value),token(7))
 await page.addScriptTag({content:bundle})
 const password='senha longa de teste 123'
 const encrypted=await page.evaluate(async password=>[...new Uint8Array(await (await DiaryArchiveTest.exportSyncedDiary(password)).arrayBuffer())],password)
 assert.equal(Buffer.from(encrypted).includes('Casa'),false)
 const badPassword=await page.evaluate(async encrypted=>{
  try{await DiaryArchiveTest.readSyncedDiary(new File([new Uint8Array(encrypted)],'diario.mdiario'),'senha errada longa 123');return false}catch{return true}
 },encrypted)
 assert.equal(badPassword,true)
 const tampered=[...encrypted];tampered[tampered.length-1]^=1
 const rejectsTamper=await page.evaluate(async({tampered,password})=>{
  try{await DiaryArchiveTest.readSyncedDiary(new File([new Uint8Array(tampered)],'diario.mdiario'),password);return false}catch{return true}
 },{tampered,password})
 assert.equal(rejectsTamper,true)
 docs.clear()
 const result=await page.evaluate(async({encrypted,password})=>{
  const file=new File([new Uint8Array(encrypted)],'diario.mdiario')
  const archive=await DiaryArchiveTest.readSyncedDiary(file,password)
  const before=await DiaryArchiveTest.planSyncedDiary(archive)
  const first=await DiaryArchiveTest.restoreSyncedDiary(archive)
  const second=await DiaryArchiveTest.restoreSyncedDiary(archive)
  return {before,first,second}
 },{encrypted,password})
 assert.equal(result.before.newCount,1)
 assert.equal(result.first.added,1)
 assert.equal(result.second.added,0)
 docs.set('goals',{name:'goals',body:'[{"id":"different"}]',revision:1})
 const conflict=await page.evaluate(async({encrypted,password})=>{
  const archive=await DiaryArchiveTest.readSyncedDiary(new File([new Uint8Array(encrypted)],'diario.mdiario'),password)
  const plan=await DiaryArchiveTest.planSyncedDiary(archive)
  let blocked=false
  try{await DiaryArchiveTest.restoreSyncedDiary(archive)}catch{blocked=true}
  return {count:plan.conflicts.length,blocked}
 },{encrypted,password})
 assert.deepEqual(conflict,{count:1,blocked:true})
 const isolation=await page.evaluate(async({encrypted,password,other})=>{
  localStorage.setItem('authToken',other)
  try{await DiaryArchiveTest.readSyncedDiary(new File([new Uint8Array(encrypted)],'diario.mdiario'),password);return false}catch{return true}
 },{encrypted,password,other:token(8)})
 assert.equal(isolation,true)
 console.log('Synced personal diary archive OK: encryption, wrong password, tampering, restore, idempotence, conflict and account isolation.')
}finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
