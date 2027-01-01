const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`
 import {createRoot} from 'react-dom/client'
 import {MemoryRouter} from 'react-router-dom'
 import Planning from './src/pages/Planning'
 import Expenses from './src/pages/Expenses'
 import api from './src/services/ApiService'
 import {pending} from './src/services/expenseQueue'
 window.pending=()=>pending('1')
 const accounts=[{id:1,name:'Banco'},{id:3,name:'Cartão'}]
 api.getExpenses=async()=>({value:[
  {id:7,date:'2028-01-02',description:'Mercado',paymentMethod:'card',dueDate:'2028-02-05',value:32,idDebited:3},
  {id:8,date:'2028-02-01',description:'Pix',paymentMethod:'pix',dueDate:'2028-02-03',value:7,idDebited:1},
  {id:9,date:'2028-01-10',description:'Curso',paymentMethod:'boleto',dueDate:'2028-01-31',value:15,idDebited:1,isRecurring:true},
  {id:10,date:'2028-01-09',description:'Posto',paymentMethod:'card',dueDate:'2028-02-05',value:12,idDebited:3}]})
 api.getUserIncomes=api.getInvestments=async()=>({value:[]})
 api.getExpenseCategories=api.getIncomeTypes=api.getDebited=async()=>({value:accounts})
 localStorage.setItem('personal.v1.1.financePlan',JSON.stringify([{month:'2028-02',cards:[{name:'Cartão',id:3,due:5,close:24,limit:50000}],budgets:[],balance:0,reserve:0}]))
 const Page=location.pathname==='/expenses'?Expenses:Planning
 createRoot(document.getElementById('root')).render(<MemoryRouter><Page/></MemoryRouter>)`,resolveDir:process.cwd(),loader:'tsx'},
 bundle:true,write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},jsx:'automatic'})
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

 await p.goto(url+'/planejamento?mes=2028-02')
 const card=p.locator('section').filter({has:p.getByText('Cartão de crédito · 05/02/2028',{exact:true})}).last()
 await card.getByRole('checkbox',{name:/Mercado/}).check()
 await card.getByText(/Em aberto .*12,00/).waitFor()
 await card.getByText('Baixar grupo').click()
 await card.getByText('Reabrir grupo').click()
 await p.getByText(/Conciliar e importar/).click()
 await p.getByLabel('Extrato',{exact:true}).setInputFiles({name:'teste.csv',mimeType:'text/csv',buffer:Buffer.from('Data;Descrição;Valor;ID\n05/02/2028;PAGAMENTO FATURA;-44;f\n29/02/2028;Curso;-15;a')})
 await p.getByLabel('Conta do extrato').selectOption('1')
 await p.getByText('Confirmar conciliação (2)').click()
 await p.getByText(/2 linhas conciliadas/).waitFor()
 assert.deepEqual((await p.evaluate(()=>JSON.parse(localStorage.getItem('personal.v1.1.financePaid.2028-02-01')))).sort(),['card:3','expense:9'])
 assert.equal((await p.evaluate(()=>window.pending())).length,0)
 await p.goto(url+'/expenses')
 await p.getByPlaceholder('Descrição').fill('Internet')
 await p.getByPlaceholder('Valor (R$)').fill('87.30')
 await p.getByLabel('Data',{exact:true}).fill('2028-02-01')
 await p.locator('main form select, #root form select').first().selectOption('1')
 await p.locator('#root form select').nth(1).selectOption('1')
 await p.getByLabel('Forma de pagamento').selectOption('boleto')
 await p.getByLabel('Data limite de pagamento').fill('2028-02-09')
 await p.context().setOffline(true)
 await p.locator('form button[type=submit]').click()
 await p.getByText(/Gasto salvo neste aparelho/).waitFor()
 const [op]=await p.evaluate(()=>window.pending())
 assert.equal(op.data.paymentMethod,'boleto')
 assert.equal(op.data.dueDate,'2028-02-09')
 console.log('Chrome: payment groups, reconciliation without duplicate, offline method and date OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
