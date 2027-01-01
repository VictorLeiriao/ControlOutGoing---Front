const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const http=require('http')
;(async()=>{
 const app=await build({stdin:{contents:"import * as h from './src/services/healthPhotos';window.h=h",resolveDir:process.cwd(),loader:'ts'},
 bundle:true,write:false,define:{'import.meta.env':'{}','process.env.NODE_ENV':'\"production\"'}})
 const photos=new Map(),archive=new Map()
 const server=http.createServer(async(req,res)=>{
  if(req.url==='/app.js'){res.setHeader('Content-Type','text/javascript');return res.end(app.outputFiles[0].contents)}
  if(req.url==='/')return res.end('<script src="/app.js"></script>')
  const [,, , ,date,variant,id]=req.url.split('/')
  const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
  if(!date)return json({photos:[...photos].map(([date,p])=>({date,revision:p.revision,deleted:!p.ciphertext})),
   archive:[...archive].map(([revision])=>({revision,date:'2026-12-27',archivedAt:'2026-12-27T12:34:56Z'}))})
  if(req.method==='GET')return json(variant?archive.get(id):photos.get(date))
  let body=''
  for await(const part of req)body+=part
  assert.ok(!body.includes('PrivatePhoto')&&!body.includes('data:image'))
  const dto=JSON.parse(body)
  const before=photos.get(date)
  if(variant)archive.set(dto.revision,dto)
  else{
   if(dto.expected!==(before?.revision||'00000000-0000-0000-0000-000000000000')){res.writeHead(409);res.end();return}
   if(before?.ciphertext)archive.set(before.revision,before)
   photos.set(date,dto)
  }
  json({revision:dto.revision})
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port
 const b=await chromium.launch({channel:'chrome'})
 try{
  const one=await b.newPage(),two=await b.newPage(),three=await b.newPage()
  for(const p of [one,two,three]){
   await p.addInitScript(()=>{
    localStorage.setItem('authToken','test.'+btoa(JSON.stringify({sub:1,exp:2100000000}))+'.test')
    window.date='2026-12-27'
    window.pass='PrivatePhoto-test'
    window.add=n=>h.savePhoto(new File([n],'test.png',{type:'image/png'}),date,'1',pass)
    window.sync=()=>h.syncPhotoBackup('1')
    window.read=()=>h.photo(date,'1',pass)
   })
   await p.goto(url)
  }
  await one.evaluate(()=>add('one'))
  await two.evaluate(()=>add('two'))
  await one.context().setOffline(true)
  await assert.rejects(one.evaluate(()=>sync()))
  await one.context().setOffline(false)
  assert.equal(await one.evaluate(()=>sync()),0)
  assert.equal(await two.evaluate(()=>sync()),1)
  await two.evaluate(async()=>h.syncPhotos('1',{keep:'remote',conflict:(await h.syncPhotos('1')).conflicts[0]}))
  assert.equal(await two.evaluate(()=>read()),'data:image/png;base64,b25l')
  const recovered=await three.evaluate(async()=>{
   const {archive}=await h.syncPhotos('1')
   return h.archivedPhoto('1',archive[0],pass)
  })
  assert.equal(recovered,'data:image/png;base64,dHdv')
  assert.equal(await three.evaluate(()=>read()),'data:image/png;base64,b25l')
  await assert.rejects(three.evaluate(()=>h.photo(date,'1','wrong-password')))
  await assert.rejects(three.evaluate(()=>h.syncPhotoBackup('2')))
  await one.evaluate(async()=>{await h.removePhoto(date,'1');await sync()})
  assert.equal((await two.evaluate(async()=>{await sync();return h.photoDates('1')})).length,0)
  assert.equal(archive.size,2)
  console.log('Photo backups OK: offline retry, conflict, restore, archive, wrong password, other account, deletion.')
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
