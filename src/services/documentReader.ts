import pdfUrl from 'pdfjs-dist/legacy/build/pdf.min.mjs?url'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import langUrl from '@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz?url'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export type Suggestion={description:string,date:string,value:string}
function brDate(raw:string){
 const [d,m,y]=raw.split('/')
 return y?(y.length===2?'20':'')+y+'-'+m+'-'+d:''
}
const amount=/(?:^|\s|R\$)\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d\d)\s*$/i
export function suggestions(text:string,receipt:boolean):Suggestion[]{
 const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
 const rows:Suggestion[]=[]
 for(const line of lines){
  if(receipt&&!/valor a pagar|total a pagar|valor total|^total\b/i.test(line))continue
  const match=line.match(amount)
  if(!match||/subtotal|troco|desconto|estorno|cr[eé]dito recebido|pagamento|saldo anterior/i.test(line))continue
  const left=line.slice(0,match.index).trim()
  const date=receipt?text.match(/\b\d\d\/\d\d\/\d{4}\b/):left.match(/^(\d\d\/\d\d(?:\/\d{2,4})?)\b/)
  if(!receipt&&!date)continue
  const description=receipt?lines[0]:left.slice(date?.[0].length).trim()
  rows.push({description:description.slice(0,100),date:brDate(date?.[0]||''),value:match[1].replace(/\./g,'')+'.'+match[2]})
 }
 return rows
}

export async function readDocument(file:File){
 if(file.size>15*1024*1024)throw Error('Escolha um arquivo de até 15 MB.')
 const receipt=!(/\.pdf$/i.test(file.name)||file.type==='application/pdf')
 let text=''
 if(receipt){
  if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Escolha JPEG, PNG, WebP ou PDF.')
  const {createWorker,OEM}=await import('tesseract.js')
  const model=new URL(langUrl,location.href)
  const language=model.pathname.split('/').pop()!.replace('.traineddata.gz','')
  const start=createWorker(language,OEM.LSTM_ONLY,{
    langPath:new URL('.',model).href,workerPath:workerUrl,corePath:coreUrl,workerBlobURL:false,cacheMethod:'none'
  })
  let timer=0
  const worker=await Promise.race([start,new Promise<never>((_,reject)=>{
    timer=window.setTimeout(()=>{
      void start.then(w=>w.terminate()).catch(()=>{})
      reject(Error('Modelo de leitura indisponível.'))
    },30000)
  })]).finally(()=>clearTimeout(timer))
  try{
   const image=await createImageBitmap(file)
   const scale=Math.min(1,2400/Math.max(image.width,image.height))
   const canvas=document.createElement('canvas')
   canvas.width=Math.round(image.width*scale)
   canvas.height=Math.round(image.height*scale)
   canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height)
   image.close()
   text=(await worker.recognize(canvas)).data.text
  }finally{await worker.terminate()}
 }else{
  const pdf:typeof import('pdfjs-dist')=await import(/* @vite-ignore */ pdfUrl)
  pdf.GlobalWorkerOptions.workerSrc=pdfWorkerUrl
  const job=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,disableFontFace:true,useSystemFonts:false})
  try{
   const doc=await job.promise
   if(doc.numPages>40)throw Error('Escolha um PDF de até 40 páginas.')
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i)
    const content=await page.getTextContent()
    const groups=new Map<number,{x:number,s:string}[]>()
    for(const item of content.items){
     if(!('str' in item)||!item.str.trim())continue
     const y=Math.round(item.transform[5]/3)
     if(!groups.has(y))groups.set(y,[])
     groups.get(y)!.push({x:item.transform[4],s:item.str})
    }
    for(const [,parts] of [...groups].sort((a,b)=>b[0]-a[0])){
      text+=parts.sort((a,b)=>a.x-b.x).map(p=>p.s).join(' ')+'\n'
    }
    page.cleanup()
    if(text.length>400000)throw Error('Documento extenso. Divida a fatura.')
   }
  }finally{await job.destroy()}
 }
 return {text,rows:suggestions(text,receipt)}
}
