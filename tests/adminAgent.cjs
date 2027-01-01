const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4428'},windowsHide:true})
;(async()=>{let browser;try{
 await once(server.stdout,'data')
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage({serviceWorkers:'block'})
 let sent=''
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/api/v1/admin-agent/me')return route.fulfill({json:{admin:true,contextUpdatedAt:new Date().toISOString(),threads:21}})
  if(path==='/api/v1/admin-agent/requests'){
   if(route.request().method()==='POST'){sent=JSON.parse(route.request().postData()).text;return route.fulfill({status:202,json:{id:'1',state:'queued'}})}
   return route.fulfill({json:sent?[{id:'1',body:sent,state:'queued',createdUtc:new Date().toISOString()}]:[]})
  }
  return route.fulfill({json:{value:[],documents:[],members:[]}})
 })
 await page.addInitScript(()=>localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:4,exp:Date.now()/1000+3600}))+'.test'))
 await page.goto('http://127.0.0.1:4428/agente-admin')
 await page.getByRole('heading',{name:'Agente do projeto'}).waitFor()
 await page.getByText('21 conversas indexadas').waitFor()
 await page.getByLabel('Mensagem para o agente').fill('Como está a tarefa do clima?')
 await page.getByRole('button',{name:'Enviar pedido'}).click()
 await page.getByText('Como está a tarefa do clima?').waitFor()
 assert.equal(sent,'Como está a tarefa do clima?')
 console.log('Admin chat OK')
}finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
