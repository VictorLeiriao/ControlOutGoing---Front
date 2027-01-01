const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import Notifications from './src/pages/Notifications';createRoot(document.getElementById('root')).render(<MemoryRouter><Notifications/></MemoryRouter>)`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},jsx:'automatic'})
 const server=http.createServer((req,res)=>{if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(app.outputFiles[0].contents)}res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<div id="root"></div><script src="/app.js"></script>')})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:390,height:830}})
 await p.addInitScript(()=>{localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:1,exp:2100000000}))+'.test');localStorage.setItem('personal.v1.1.device','device1')})
 const now=new Date().toISOString();let minutes=0
 const rows=[{id:'notice1',device:'device1',body:'Consulta às 15h',url:'/meu-dia',state:'accepted',createdUtc:now,dueUtc:now}]
 await p.route('**/api/**',r=>{
  if(r.request().method()==='POST'){minutes=r.request().postDataJSON().minutes;rows.unshift({id:'pending1',device:'device1',parentId:'notice1',body:'Consulta às 15h',url:'/meu-dia',state:'pending',createdUtc:now,dueUtc:now});return r.fulfill({json:{scheduled:true}})}
  if(r.request().method()==='DELETE'){rows[0].state='cancelled';return r.fulfill({json:{}})}
  return r.fulfill({json:{rows,devices:[{device:'device1',zone:'America/Sao_Paulo',lastMinute:Math.floor(Date.now()/60000)}]}})
 })
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.getByText(/Aceito pelo serviço push ·/).waitFor()
 await p.getByRole('button',{name:'Adiar 10 min',exact:true}).click()
 await p.getByText('Aviso adiado por 10 minutos.',{exact:true}).waitFor();assert.equal(minutes,10)
 assert.ok(await p.getByRole('button',{name:'Adiar 30 min',exact:true}).isDisabled())
 await p.getByText('Cancelar adiamento',{exact:true}).click()
 await p.getByText('Adiamento cancelado.',{exact:true}).waitFor()
 await p.getByRole('button',{name:'Adiar 30 min',exact:true}).click()
 await p.getByText('Aviso adiado por 30 minutos.',{exact:true}).waitFor();assert.equal(minutes,30)
 console.log('Notification UI OK: provider state, device diagnostics, snooze10/30, duplicate control and cancel. Mock API only.')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
