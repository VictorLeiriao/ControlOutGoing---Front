const assert = require('node:assert/strict')
const http = require('node:http')
const {buildSync} = require('esbuild')
const {chromium} = require('playwright-core')

const app = buildSync({stdin:{contents:`
  import React from 'react'
  import {createRoot} from 'react-dom/client'
  import ExpenseCategories from './src/pages/ExpenseCategories'
  import api from './src/services/ApiService'
  let items = [{id:2,name:'Casa'}]
  api.getExpenseCategories = async () => ({value:items})
  api.updateExpenseCategory = async data => { items = items.map(item => item.id === data.id ? data : item); return {value:data} }
  createRoot(document.getElementById('root')).render(<ExpenseCategories/>)
`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},jsx:'automatic'}).outputFiles[0].contents
const server = http.createServer((request,response) => {
  if (request.url === '/app.js') { response.setHeader('Content-Type','text/javascript'); response.end(app); return }
  response.setHeader('Content-Type','text/html'); response.end('<div id="root"></div><script src="/app.js"></script>')
})
;(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
  let browser
  try {
    browser = await chromium.launch({channel:'chrome'})
    const page = await browser.newPage()
    await page.goto('http://127.0.0.1:' + server.address().port)
    const edit = page.getByRole('button',{name:'Editar categoria Casa'})
    await edit.waitFor(); await edit.focus(); await page.keyboard.press('Enter')
    const input = page.getByRole('textbox',{name:'Novo nome da categoria Casa'})
    await input.waitFor()
    assert.equal(await input.evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Escape')
    await input.waitFor({state:'detached'})
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Editar categoria Casa')
    await page.keyboard.press('Enter')
    const again = page.getByRole('textbox',{name:'Novo nome da categoria Casa'})
    await again.fill('Moradia')
    await page.keyboard.press('Enter')
    await page.getByRole('button',{name:'Editar categoria Moradia'}).waitFor()
    console.log('Expense categories: inline edit focus, Escape cancel, focus return and Enter save OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
