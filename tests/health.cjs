const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:`
 import {createRoot} from 'react-dom/client'
 import {MemoryRouter} from 'react-router-dom'
 import Health from './src/pages/Health'
 import Nutrition from './src/pages/Nutrition'
 import Habits from './src/components/Habits'
 import {habitStats} from './src/services/habits'
 window.habitStats=habitStats
 const Page=location.pathname==='/health'?Health:location.pathname==='/food'?Nutrition:Habits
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
 await p.goto(url+'/health')
 await p.getByLabel('Sono (h)',{exact:true}).fill('7.5')
 await p.getByText('Salvar diário').click()
 await p.getByText(/Último registro · 7.5 h/).waitFor()
 const secret=p.getByPlaceholder(/Senha da foto/)
 await secret.fill('Teste-local-999')
 await p.locator('input[type=file]').setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aCkAAAAASUVORK5CYII=','base64')})
 await p.getByText('Salvar foto').click()
 await p.getByText(/Foto salva/).waitFor()
 await p.reload()
 await secret.fill('Teste-local-999')
 await p.getByText('Abrir',{exact:true}).click()
 await p.getByAltText('Evolução corporal').waitFor()
 await p.getByText('Excluir',{exact:true}).click()
 await p.getByText('Salvar foto').waitFor()
 await p.goto(url+'/food')
 await p.getByText(/Repetir refeição/).click()
 await p.getByText('Criar receita por porção').click()
 await p.getByPlaceholder('Nome da receita').fill('Brunch')
 await p.getByPlaceholder('Buscar ingrediente ou prato').fill('arroz')
 await p.getByText(/^\+ Arroz/).first().click()
 await p.getByText('Salvar receita').click()
 await p.getByText('Planejar almoço').click()
 await p.getByText('Lançar consumo').click()
 await p.getByText(/Registrado em/).waitFor()
 await p.getByText(/Registros · 1/).waitFor()
 await p.goto(url+'/habits')
 await p.getByText('+ Novo hábito').click()
 await p.getByPlaceholder('Nome do hábito').fill('Leitura')
 await p.getByText('Salvar hábito').click()
 await p.getByLabel('Leitura').check()
 await p.getByText(/Sequência 1 · Recorde 1/).click()
 await p.getByText(/100%/).waitFor()
 await p.getByText('Editar').click()
 await p.getByPlaceholder('Nome do hábito').fill('Livro')
 await p.getByText('Salvar hábito').click()
 assert.ok(await p.getByLabel('Livro').isChecked())
 const streak=await p.evaluate(()=>{
  for(const d of ['04','06'])localStorage.setItem('personal.v1.1.habitLog.2027-01-'+d,'["a"]')
  const h={id:'a',title:'Leitura',source:'Manual',weekdays:[1,3,5],target:1,start:'2027-01-04'}
  const r=window.habitStats(h,'2027-01-08','2027-01')
  return [r.streak,r.best,r.count,r.total,window.habitStats(h,'2027-01-09','2027-01').streak]
 })
 assert.deepEqual(streak,[2,2,2,3,0])
 console.log('Health journal, photo storage, recipes, plan, logging, habit editing, streak and rest days OK')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
