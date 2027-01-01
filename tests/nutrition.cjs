const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`
 import {createRoot} from 'react-dom/client'
 import {MemoryRouter} from 'react-router-dom'
 import Nutrition from './src/pages/Nutrition'
 import {targets,base,recomp,total,openFoodFacts,usdaNutrients} from './src/services/nutrients'
 window.nutrients={targets,base,recomp,total,openFoodFacts,usdaNutrients}
 const Page=Nutrition
 createRoot(document.getElementById('root')).render(<MemoryRouter><Page/></MemoryRouter>)`,resolveDir:process.cwd(),loader:'tsx'},
 bundle:true,write:false,external:['../services/documentReader'],define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},jsx:'automatic'})
 const server=http.createServer((req,res)=>{
   if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(app.outputFiles[0].contents)}
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.end('<div id="root"></div><script src="/app.js"></script>')
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:390,height:830}})
 p.setDefaultTimeout(4000)
 p.on('pageerror',e=>console.error(e.message))
 p.on('dialog',dialog=>dialog.accept())
 await p.addInitScript(()=>localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:1,exp:2100000000}))+'.test'))

 const profile={age:'28',weight:'72',height:'180',sex:'M',level:'2',goal:'Recomposição corporal',strengthDays:'3',energy:'2000',targetKg:'72'}
 await p.addInitScript(profile=>localStorage.setItem('personal.v1.1.nutrition.profile',JSON.stringify([profile])),profile)
 await p.goto(url+'/nutricao')
 const checks=await p.evaluate(profile=>{
  const {targets,total,openFoodFacts,usdaNutrients}=window.nutrients
  const refs=targets(profile).values
  const other=targets({...profile,sex:'F',age:'33',energy:'2400'}).values
  const off=openFoodFacts({'sugars_100g':10,'added-sugars_100g':4,'sodium_100g':0.1,'vitamin-c_100g':0.012})
  const usda=usdaNutrients([{nutrientId:2000,value:8},{nutrientId:1258,value:3}])
  return {refs,other,off,usda,legacy:total([{v:[100],grams:200}],11),partial:total([{v:[100],grams:200},{v:off,grams:150}],9)}
 },profile)
 assert.equal(checks.refs[9],null)
 assert.equal(checks.refs[11],50)
 assert.equal(checks.refs[1],115.2)
 assert.equal(checks.other[11],60)
 assert.equal(checks.other[15],320)
 assert.equal(checks.off[7],100)
 assert.equal(checks.off[16],12)
 assert.equal(checks.off[11],null)
 assert.equal(checks.usda[9],8)
 assert.equal(checks.usda[12],3)
 assert.deepEqual(checks.legacy,{value:null,missing:1})
 assert.deepEqual(checks.partial,{value:15,missing:1})
 await p.getByText(/^Perfil e metas/).click()
 await p.getByLabel('Objetivo').selectOption('Perder peso')
 assert.equal(await p.getByLabel('Energia (kcal)',{exact:true}).filter({visible:true}).inputValue(),'')
 await p.getByLabel('Energia (kcal)',{exact:true}).filter({visible:true}).fill('1800')
 await p.getByLabel('Objetivo').selectOption('Recomposição corporal')
 assert.equal(await p.getByLabel('Energia (kcal)',{exact:true}).filter({visible:true}).inputValue(),'2000')
 await p.getByText('Salvar perfil').click()
 for(const [query,food] of [['parmegiana de frango',/^Parmegiana de frango ·/],['nhoque com carne moida',/^Nhoque com carne moída ·/]]){
  await p.getByPlaceholder('Ex. arroz cozido').fill(query)
  await p.getByRole('button',{name:food}).first().click()
  await p.getByText('Registrar',{exact:true}).click()
  await p.getByText('Remover',{exact:true}).last().click()
 }
 await p.getByPlaceholder('Ex. arroz cozido').fill('arroz integral cozido')
 await p.getByText(/Arroz, integral, cozido/).first().click()
 await p.getByText('Completar pelo rótulo').click()
 await p.getByLabel('Açúcares totais (g)',{exact:true}).filter({visible:true}).first().fill('12')
 await p.getByLabel('Açúcares adicionados (g)',{exact:true}).filter({visible:true}).first().fill('8')
 await p.getByLabel('Açúcares livres (g)',{exact:true}).filter({visible:true}).first().fill('8')
 await p.getByLabel(/Porção comestível/).fill('150')
 await p.getByText('Registrar',{exact:true}).click()
 const date=await p.evaluate(()=>new Date().toLocaleDateString('sv-SE'))
 const [logged]=await p.evaluate(d=>JSON.parse(localStorage.getItem('personal.v1.1.nutrition.'+d)),date)
 assert.deepEqual(logged.v.slice(9,12),[12,8,8])
 assert.equal(logged.grams,150)
 await p.reload()
 await p.getByText('12 / < 50',{exact:true}).first().waitFor()
 await p.getByText(/com ajustes manuais/).first().waitFor()
 console.log('Chrome: Sugar, micronutrients, energy limits, missing and partial values, editable label, provenance and portion OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})


