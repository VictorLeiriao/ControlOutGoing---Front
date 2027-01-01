const assert = require('node:assert/strict')
const http = require('node:http')
const {buildSync} = require('esbuild')
const {chromium} = require('playwright-core')

const app = buildSync({stdin:{contents:`
  import React from 'react'
  import {createRoot} from 'react-dom/client'
  import IncomeTypes from './src/pages/IncomeTypes'
  import api from './src/services/ApiService'
  api.getIncomeTypes = async () => ({value:[{id:9,name:'Salário',description:'Renda fixa'}]})
  createRoot(document.getElementById('root')).render(<IncomeTypes/>)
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
    const edit = page.getByRole('button',{name:'Editar Salário'})
    await edit.waitFor()
    await edit.focus()
    await page.keyboard.press('Enter')
    const form = page.getByRole('form',{name:'Editar tipo de renda'})
    const name = form.getByRole('textbox',{name:'Nome'})
    await name.waitFor()
    assert.equal(await name.inputValue(),'Salário')
    assert.equal(await name.evaluate(el => document.activeElement === el),true)
    await page.keyboard.press('Tab')
    const description = form.getByRole('textbox',{name:'Descrição'})
    assert.equal(await description.evaluate(el => document.activeElement === el),true)
    await form.getByRole('button',{name:'Cancelar'}).click()
    assert.equal(await page.getByRole('form',{name:'Cadastrar tipo de renda'}).count(),1)
    console.log('Income types: edit moves focus to form, Tab reaches description, cancel restores create mode OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
