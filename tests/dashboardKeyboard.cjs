const assert = require('node:assert/strict')
const http = require('node:http')
const {buildSync} = require('esbuild')
const {chromium} = require('playwright-core')

const app = buildSync({stdin:{contents:`
  import React from 'react'
  import {createRoot} from 'react-dom/client'
  import Dashboard from './src/pages/Dashboard'
  import api from './src/services/ApiService'
  api.getExpenseCategories = async () => ({value:[]})
  api.getDebited = async () => ({value:[]})
  api.getExpenses = async () => ({value:[]})
  api.getUserIncomes = async () => ({value:[]})
  api.getInvestmentsPerType = async () => ({value:[]})
  createRoot(document.getElementById('root')).render(<Dashboard/>)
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
    const chart = page.getByRole('tab',{name:'Gráfico de Gastos'})
    const debited = page.getByRole('tab',{name:'Gastos por Débito'})
    const investments = page.getByRole('tab',{name:'Investimentos'})
    await chart.focus()
    assert.equal(await chart.getAttribute('aria-selected'),'true')
    await page.keyboard.press('ArrowRight')
    assert.equal(await debited.getAttribute('aria-selected'),'true')
    assert.equal(await debited.evaluate(el => document.activeElement === el),true)
    assert.equal(await page.getByRole('tabpanel',{name:'Gastos por Débito'}).count(),1)
    await page.keyboard.press('End')
    assert.equal(await investments.getAttribute('aria-selected'),'true')
    await page.keyboard.press('ArrowRight')
    assert.equal(await chart.getAttribute('aria-selected'),'true')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await investments.getAttribute('aria-selected'),'true')
    await page.keyboard.press('Home')
    assert.equal(await chart.getAttribute('aria-selected'),'true')
    console.log('Dashboard tabs: named panels, arrow keys, Home/End and focus OK')
  } finally { await browser?.close(); server.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
