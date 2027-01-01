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
 const calls=[]
 await p.route('**/api/**',async route=>{
   if(route.request().url().endsWith('/assistant')){
    const req=route.request().postDataJSON()
    calls.push(req)
    if(req.question==='Como organizar meu dia?')return route.fulfill({status:503,json:{}})
    return route.fulfill({json:{reply:'Retorno '+calls.length}})
   }
   if(route.request().url().includes('/OutGoing'))return route.fulfill({json:{value:[{description:'Mercado',value:12.34,date:new Date().toLocaleDateString('sv-SE')}]}})
   return route.fulfill({json:{value:[]}})
 })
 await p.goto(url)
 await p.getByLabel('Abrir chat financeiro').click()
 await p.getByText('Ajuda',{exact:true}).click()
 await p.getByText(/Em Registros você pode/).waitFor()
 await p.getByLabel('Mensagem',{exact:true}).fill('Quanto gastei com mercado este mês?')
 await p.getByLabel('Enviar',{exact:true}).click()
 await p.getByText(/12,34 em 1/).waitFor()
 assert.equal(calls.length,0)
 await p.getByText('Conversa IA',{exact:true}).click()
 const ask=async text=>{
  await p.getByLabel('Pergunta à IA').fill(text)
  await p.getByText('Perguntar',{exact:true}).click()
 }
 await ask('Anotar algo importante')
 await p.getByText('Retorno 1',{exact:true}).waitFor()
 assert.equal(calls[0].summary,undefined)
 assert.equal(await p.getByText('Confirmar e salvar').count(),0)
 await ask('E agora?')
 await p.getByText('Retorno 2',{exact:true}).waitFor()
 assert.deepEqual(calls[1].history,[{question:'Anotar algo importante',reply:'Retorno 1'}])
 await p.getByLabel(/Incluir resumo/).check()
 await ask('Como organizar meu dia?')
 await p.getByText(/IA indisponível/).waitFor()
 assert.deepEqual(calls[2].history,[])
 assert.match(calls[2].summary,/Agenda/)
 assert.equal(JSON.stringify(calls).includes('privado'),false)
 assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('personal.v1.1.notes'))),[{text:'privado'}])
 await p.getByLabel('Fechar chat').click()
 await p.getByLabel('Abrir chat financeiro').click()
 await p.getByText('Conversa IA',{exact:true}).click()
 assert.equal(await p.getByText(/IA indisponível/).count(),0)
 console.log('Local conversation, opt-in, history, offline fallback, isolated read-only and expenses OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
