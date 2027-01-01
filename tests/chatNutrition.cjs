const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`
 import {createRoot} from 'react-dom/client'
 import FinanceChat from './src/components/FinanceChat'
 createRoot(document.getElementById('root')).render(<FinanceChat onChange={()=>{}}/>)`,resolveDir:process.cwd(),loader:'tsx'},
 bundle:true,external:["*?url"],write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},jsx:'automatic'})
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
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>console.error(e.message))
 await p.addInitScript(()=>{
  localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:1,exp:2100000000}))+'.test')
  localStorage.setItem('personal.v1.1.notes',JSON.stringify([{text:'privado'}]))
 })
 await p.goto(url)
 await p.getByLabel('Abrir chat financeiro').click()
 const ask=async text=>{
  await p.getByLabel('Mensagem',{exact:true}).fill(text)
  await p.getByRole('button',{name:'Enviar',exact:true}).click()
 }
 const foods=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('personal.v1.1.nutrition.'+new Date().toLocaleDateString('sv-SE'))||'[]'))
 await ask('Comi 200g de parmegiana de frango e 180 g de nhoque com carne moída')
 await p.getByLabel('Alimento 1').selectOption({index:1})
 await p.getByLabel('Alimento 2').selectOption({index:1})
 assert.equal((await foods()).length,0)
 await p.getByText('Confirmar registro',{exact:true}).click()
 await p.getByText('Registrado no diário de hoje.').waitFor()
 const items=await foods()
 assert.equal(items.length,2)
 assert.match(items[0].name,/parmegiana/i)
 assert.match(items[0].name,/frango/i)
 assert.equal(items[0].grams,200)
 assert.match(items[1].name,/nhoque/i)
 assert.match(items[1].name,/carne/i)
 assert.equal(items[1].grams,180)
 const log=p.getByRole('log')
 await ask('Quanto açúcar consumi hoje?')
 await log.getByText(/Açúcares totais/).last().waitFor()
 await ask('Quantos carboidratos tem em 200 g de parmegiana de frango?')
 await log.getByText(/Carboidratos · /).last().waitFor()
 await p.evaluate(()=>{
  localStorage.setItem('personal.v1.1.nutrition.'+new Date().toLocaleDateString('sv-SE'),JSON.stringify([
   {name:'A',grams:50,v:[0,0,0,0,0,0,0,0,0,10,2,null]},
   {name:'B',grams:100,v:[0,0,0,0,0,0,0,0,0,null,null,null]}
  ]))
 })
 await ask('Quanto açúcar consumi hoje?')
 await log.getByText(/Açúcares totais · 5 g \(parcial/).waitFor()
 await log.getByText(/Açúcares adicionados · 1 g \(parcial/).waitFor()
 await log.getByText(/Açúcares livres · sem dado/).last().waitFor()
 await ask('Quais nutrientes consumi ontem?')
 await log.getByText(/Nenhuma refeição registrada em/).waitFor()
 await ask('Comi nhoque com carne moída')
 await log.getByText(/Qual foi a porção/).waitFor()
 await ask('180 gramas')
 await p.getByLabel('Alimento 1').selectOption({index:1})
 await p.getByText(/nhoque.*180 g/i).last().waitFor()
 await p.getByRole('button',{name:'Cancelar',exact:true}).click()
 assert.equal((await foods()).length,2)
 console.log('Parmegiana, nhoque, review, portion query, sugars and unknown data OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
