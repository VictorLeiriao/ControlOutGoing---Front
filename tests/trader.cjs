const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`
 import {createRoot} from 'react-dom/client'
 import {MemoryRouter} from 'react-router-dom'
 import Trader from './src/pages/Trader'
 createRoot(document.getElementById('root')).render(<MemoryRouter><Trader/></MemoryRouter>)`,resolveDir:process.cwd(),loader:'tsx'},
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
 let critical=true
 const now=new Date().toISOString()
 await p.route('**/api/**',async r=>{
   if(r.request().url().includes('/trader/'))return r.fulfill({json:{symbol:'TEST3',source:'Teste',price:95,change:-5,previous:100,mean:100,high:110,low:90,distance:-5,at:now,series:Array(20).fill(100)}})
   return r.fulfill({json:{status:'ok',issuer:'Empresa de teste',code:'123',severity:critical?'critical':'none',updatedAt:now,items:critical?[{severity:'critical',title:'Teste crítico',reason:'Conferir',url:'https://example.com/',date:now.slice(0,10)}]:[]}})
 })
 await p.goto(url)
 await p.getByLabel('Código B3',{exact:true}).fill('TEST3.SA')
 await p.getByText('Acompanhar ativo',{exact:true}).click()
 await p.getByText('Revisão prioritária',{exact:true}).waitFor()
 await p.getByText(/Variação diária atingiu/).waitFor()
 assert.equal(await p.getByText('Ler documento na CVM').count(),0)
 assert.equal(await p.getByText('Avaliar aporte').count(),0)
 critical=false
 await p.getByLabel('Atualizar TEST3').click()
 await p.getByText('Avaliar aporte',{exact:true}).waitFor()
 await p.getByText('Editar',{exact:true}).click()
 await p.getByLabel(/Teto de estudo/).fill('93')
 await p.getByText('Salvar alterações').click()
 await p.getByText(/Aguardar · acima do teto/).waitFor()
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
 p.once('dialog',d=>d.accept())
 await p.getByText('Remover',{exact:true}).click()
 await p.getByText(/Ativo removido/).waitFor()
 console.log('Trader watchlist, critical priority, source check, target, mobile and remove OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
