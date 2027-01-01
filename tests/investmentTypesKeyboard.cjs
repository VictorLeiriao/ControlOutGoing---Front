const assert = require('node:assert/strict')
const http = require('node:http')
const {buildSync} = require('esbuild')
const {chromium} = require('playwright-core')

const app = buildSync({stdin:{contents:`
  import React from 'react'
  import {createRoot} from 'react-dom/client'
  import InvestmentTypes from './src/pages/InvestmentTypes'
  import api from './src/services/ApiService'
  api.getInvestmentTypes = async () => ({value:[{id:3,description:'Reserva',value:5000}]})
  createRoot(document.getElementById('root')).render(<InvestmentTypes/>)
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
    const edit = page.getByRole('button',{name:'Editar Reserva'})
    await edit.waitFor(); await edit.focus(); await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog',{name:'Editar Tipo'})
    const description = dialog.getByRole('textbox',{name:'Descrição'})
    await description.waitFor()
    assert.equal(await description.inputValue(),'Reserva')
    assert.equal(await description.evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Shift+Tab')
    assert.equal(await dialog.getByRole('button',{name:'Salvar'}).evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Tab')
    assert.equal(await description.evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'detached'})
    assert.equal(await edit.evaluate(el => document.activeElement === el),true)
    console.log('Investment type dialog: initial focus, focus loop, Escape and focus return OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
