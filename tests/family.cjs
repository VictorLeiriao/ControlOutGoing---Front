const {chromium}=require('playwright-core'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict')
const server=spawn(process.execPath,['private-pwa.mjs'],{env:{...process.env,FINANCE_WEB_PORT:'4412'},windowsHide:true})
;(async()=>{let browser;try{
 await once(server.stdout,'data');browser=await chromium.launch({channel:'chrome'});const page=await browser.newPage({serviceWorkers:'block'})
 const spaces=[],documents=[],members=[{userId:1,name:'Ana',role:'owner'}],files=[]
 await page.route('**/api/v1/**',route=>{const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let result={}
 if(path==='/api/v1/family'&&method==='GET')result=spaces
 if(path==='/api/v1/family'&&method==='POST'){result={id:'11111111-1111-1111-1111-111111111111',name:JSON.parse(req.postData()).name,role:'owner'};spaces.push(result)}
 if(path==='/api/v1/family/11111111-1111-1111-1111-111111111111'&&method==='GET')result={members,documents}
 if(path.endsWith('/documents')&&method==='PUT'){const row=JSON.parse(req.postData());const index=documents.findIndex(d=>d.name===row.name);const next={name:row.name,body:row.body,revision:(documents[index]?.revision||0)+1};if(index<0)documents.push(next);else documents[index]=next;result={revision:next.revision}}
 if(path.endsWith('/invite'))result={code:'ABCDEFGHIJKLMNOPQRSTUVWX'}
 if(path.includes('/files/')&&method==='GET')result=files
 if(path.includes('/files/')&&method==='POST'){assert.ok(req.postDataBuffer().length>0);result={id:'22222222-2222-2222-2222-222222222222',fileName:'seguro.pdf'};files.push(result)}
 route.fulfill({json:result})})
 await page.addInitScript(()=>localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:1,exp:Date.now()/1000+3600}))+'.test'))
 await page.goto('http://127.0.0.1:4412/familia');await page.getByPlaceholder('Nome da família').fill('Nossa casa');await page.getByRole('button',{name:'Criar',exact:true}).click();await page.getByText('Pessoas e permissões').waitFor()
 await page.getByPlaceholder('Compromisso ou tarefa').fill('Consulta');await page.getByRole('button',{name:'Adicionar',exact:true}).click();await page.getByText(/Consulta/).first().waitFor();assert.equal(JSON.parse(documents[0].body)[0].title,'Consulta')
 await page.getByRole('button',{name:'Tarefas',exact:true}).click();await page.getByPlaceholder('Compromisso ou tarefa').fill('Arrumar a cozinha');await page.getByRole('button',{name:'Adicionar',exact:true}).click();assert.equal(JSON.parse(documents.find(d=>d.name==='tasks').body)[0].title,'Arrumar a cozinha')
 await page.getByRole('button',{name:'Refeições',exact:true}).click();await page.getByRole('textbox',{name:'Nome da refeição'}).fill('Jantar de domingo');await page.getByRole('textbox',{name:'Ingredientes, um por linha'}).fill('2 ovos\n500 g de frango');await page.getByRole('button',{name:'Adicionar',exact:true}).click();await page.waitForFunction(()=>document.body.textContent.includes('Jantar de domingo'))
 await page.getByRole('button',{name:'Compras',exact:true}).click();await page.getByText(/Refeição: Jantar de domingo/).first().waitFor();const shopping=JSON.parse(documents.find(d=>d.name==='shopping').body);assert.equal(shopping.length,2);assert.equal(shopping[0].quantity,'2');assert.equal(shopping[0].title,'ovos')
 await page.getByRole('button',{name:'Documentos',exact:true}).click();await page.getByRole('textbox',{name:'Nome do documento'}).fill('Seguro da casa');await page.getByRole('button',{name:'Adicionar',exact:true}).click();await page.getByText('Seguro da casa').waitFor();await page.getByRole('button',{name:'Arquivos da casa'}).click();await page.getByLabel('Enviar PDF ou foto, até 5 MB').setInputFiles({name:'seguro.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n')});await page.getByText('seguro.pdf').waitFor();assert.equal(files.length,1)
 await page.getByRole('button',{name:'Calendário',exact:true}).click();await page.getByRole('button',{name:'Próximo mês'}).click();await page.getByRole('button',{name:'Mês anterior'}).click();assert.ok(await page.getByRole('region',{name:'Calendário familiar'}).isVisible())
 console.log('Family browser OK: calendar, meals, linked shopping, house documents and file upload.')
 }finally{await browser?.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1})
