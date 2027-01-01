const assert = require('node:assert/strict')
const http = require('node:http')
const {chromium} = require('playwright-core')
const {buildSync} = require('esbuild')

const code = buildSync({stdin:{contents:`
  import * as queue from './src/services/expenseQueue'
  Object.assign(window, {ExpenseQueueTest: queue})
`,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'iife',platform:'browser',define:{'import.meta.env':JSON.stringify({DEV:false,VITE_API_URL:''})}}).outputFiles[0].text
const requests = new Map()
let failNext = false
const server = http.createServer((request,response) => {
  const path = new URL(request.url,'http://127.0.0.1').pathname
  if (path === '/test') { response.setHeader('Content-Type','text/html'); response.end('<!doctype html><title>Expense devices</title>'); return }
  response.setHeader('Content-Type','application/json')
  const match = path.match(/^\/api\/v1\/OutGoing\/sync\/(\d+)\/([\da-f-]+)$/)
  if (match && request.method === 'POST') {
    let body = ''; request.on('data', chunk => body += chunk); request.on('end', () => {
      if (failNext) { failNext = false; response.writeHead(503); response.end('{}'); return }
      const [,owner,key] = match
      const previous = requests.get(key)
      if (previous && previous.owner !== owner) { response.writeHead(409); response.end('{}'); return }
      if (!previous) requests.set(key,{owner,body:JSON.parse(body),count:1})
      else previous.count++
      response.end(JSON.stringify({requestId:key}))
    }); return
  }
  response.writeHead(404); response.end('{}')
})
const jwt = id => 'test.' + Buffer.from(JSON.stringify({sub:String(id),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url') + '.test'
async function device(browser,id,url) {
  const context = await browser.newContext({serviceWorkers:'block'})
  const page = await context.newPage()
  await page.goto(url + '/test')
  await page.evaluate(token => localStorage.setItem('authToken',token),jwt(id))
  await page.reload(); await page.addScriptTag({content:code})
  return {context,page}
}
const on = (page,method,...args) => page.evaluate(([method,args]) => window.ExpenseQueueTest[method](...args),[method,args])
const row = {owner:'1',data:{value:42,date:'2028-02-01',description:'Internet'},category:'Casa',account:'Banco'}

;(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  let browser
  try {
    browser = await chromium.launch({channel:'chrome'})
    const url = 'http://127.0.0.1:' + server.address().port
    const first = await device(browser,1,url), second = await device(browser,1,url), other = await device(browser,2,url)
    await first.context.setOffline(true)
    await on(first.page,'enqueue',row)
    const [saved] = await on(first.page,'pending','1')
    assert.equal(saved.data.description,'Internet')
    assert.equal(requests.size,0)
    assert.equal((await on(second.page,'pending','1')).length,0)
    assert.equal((await on(other.page,'pending','2')).length,0)
    await assert.rejects(on(other.page,'restoreRows',[saved]),/Conta diferente/)
    assert.equal(await on(second.page,'restoreRows',[saved]),1)
    assert.equal(await on(second.page,'restoreRows',[saved]),0)
    failNext = true
    await assert.rejects(on(second.page,'flush'))
    assert.equal((await on(second.page,'pending','1')).length,1)
    assert.equal((await on(second.page,'receipts','1')).length,0)
    await on(second.page,'flush')
    assert.equal(requests.size,1)
    assert.equal(requests.get(saved.key).body.description,'Internet')
    assert.equal((await on(second.page,'pending','1')).length,0)
    assert.equal((await on(second.page,'receipts','1')).length,1)
    assert.equal(await on(second.page,'restoreRows',[saved]),0)
    assert.equal((await on(other.page,'receipts','2')).length,0)
    await first.context.setOffline(false)
    await on(first.page,'flush')
    assert.equal(requests.get(saved.key).count,2)
    assert.equal((await on(first.page,'pending','1')).length,0)
    assert.equal((await on(first.page,'receipts','1')).length,1)
    await first.context.close(); await second.context.close(); await other.context.close()
    console.log('Three browser profiles: offline expense, transfer, retry, idempotent receipt and account isolation OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
