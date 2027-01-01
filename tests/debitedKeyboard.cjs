const assert = require('node:assert/strict')
const http = require('node:http')
const {buildSync} = require('esbuild')
const {chromium} = require('playwright-core')

const app = buildSync({stdin:{contents:`
  import React from 'react'
  import {createRoot} from 'react-dom/client'
  import Debited from './src/pages/Debited'
  import api from './src/services/ApiService'
  api.getDebited = async () => ({value:[{id:7,name:'Cartão',value:1000}]})
  createRoot(document.getElementById('root')).render(<Debited/>)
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
    page.on('dialog',dialog => dialog.accept())
    await page.goto('http://127.0.0.1:' + server.address().port)
    const edit = page.getByRole('button',{name:'Editar Cartão'})
    await edit.waitFor()
    await edit.focus()
    await page.keyboard.press('Enter')
    const form = page.getByRole('form',{name:'Editar conta debitada'})
    const name = form.getByRole('textbox',{name:'Nome'})
    await name.waitFor()
    assert.equal(await name.inputValue(),'Cartão')
    assert.equal(await name.evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Tab')
    assert.equal(await form.getByRole('spinbutton',{name:'Valor'}).evaluate(el => document.activeElement === el),true)
    console.log('Debited form: edit action moves keyboard focus to named form OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
