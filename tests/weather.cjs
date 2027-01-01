const {chromium}=require('playwright-core'),{spawn}=require('node:child_process'),{once}=require('node:events'),{buildSync}=require('esbuild'),assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/services/weather.ts'],bundle:true,write:false,format:'iife',globalName:'WeatherTest',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4413'},windowsHide:true})
;(async()=>{let browser;try{
 await once(server.stdout,'data');browser=await chromium.launch({channel:'chrome'});const context=await browser.newContext({permissions:['geolocation'],geolocation:{latitude:-23.5505,longitude:-46.6333},serviceWorkers:'block'}),page=await context.newPage()
 let hasName=true
 await page.route('**/weather-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
 await page.route(/\/api\/v1\/weather\/place\?/,route=>hasName?route.fulfill({json:{place:'Campo Limpo, São Paulo'}}):route.fulfill({status:503,body:''}))
 await page.route('**/api.bigdatacloud.net/**',route=>route.fulfill({status:503,body:''}))
 await page.route('**/api.open-meteo.com/**',route=>route.fulfill({json:{current:{temperature_2m:29,time:'2026-12-29T12:00'},daily:{time:['2026-12-29'],temperature_2m_min:[22],temperature_2m_max:[31],precipitation_probability_max:[20],weather_code:[1]}}}))
 await page.goto('http://127.0.0.1:4413/weather-test');await page.addScriptTag({content:bundle})
 const named=await page.evaluate(()=>WeatherTest.forecast());assert.equal(named.place,'Campo Limpo, São Paulo');assert.equal(named.current,29)
 hasName=false;const unresolved=await page.evaluate(()=>WeatherTest.forecast());assert.equal(unresolved.place,'Localização atual');assert.ok(!unresolved.place.includes('-23'))
 console.log('Weather service OK: named place and fallback without coordinates.')
 }finally{await browser?.close();server.kill()}})().catch(error=>{console.error(error);process.exitCode=1})
