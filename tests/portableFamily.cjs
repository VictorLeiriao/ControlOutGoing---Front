const {chromium}=require('playwright-core'),{spawn}=require('node:child_process'),{once}=require('node:events'),{buildSync}=require('esbuild'),assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/services/portableQueue.ts'],bundle:true,write:false,format:'iife',globalName:'PortableFamilyTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4416'},windowsHide:true})
;(async()=>{let browser;try{
 await once(server.stdout,'data');browser=await chromium.launch({channel:'chrome'});const page=await browser.newPage({serviceWorkers:'block'})
 await page.route('**/portable-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
 await page.goto('http://127.0.0.1:4416/portable-test');await page.evaluate(()=>{const token='a.'+btoa(JSON.stringify({sub:'7',exp:Math.floor(Date.now()/1000)+3600})).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')+'.z';localStorage.setItem('authToken',token)});await page.addScriptTag({content:bundle})
 const result=await page.evaluate(async()=>{
  const owner='7',space='11111111-1111-4111-8111-111111111111',name='shopping'
  const key=`family.queue.${owner}.${space}.${name}`
  localStorage.setItem(key,JSON.stringify({base:[{id:'one',title:'Antes'}],rows:[{id:'one',title:'Depois'}]}))
  const blob=await PortableFamilyTest.exportQueue([],'senha longa de teste 123')
  localStorage.removeItem(key)
  const imported=await PortableFamilyTest.importQueue(new File([blob],'pendencias.finance'),'senha longa de teste 123')
  const restored=PortableFamilyTest.recoverFamily(imported.family,imported.owner)
  const kept=PortableFamilyTest.recoverFamily(imported.family,imported.owner)
  return {restored,kept,family:imported.family,queue:JSON.parse(localStorage.getItem(key))}
 })
 assert.equal(result.restored,1);assert.equal(result.kept,0);assert.equal(result.family.length,1)
 assert.equal(result.queue.base[0].title,'Antes');assert.equal(result.queue.rows[0].title,'Depois')
 console.log('Portable family queue OK: encrypted export and import preserve base and edits without replacing existing queue.')
 }finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
