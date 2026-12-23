import {useState} from 'react'
import {useRows} from '../services/personal'
import {prefix} from '../services/diarySync'
import api from '../services/ApiService'
import table from '../services/taco.json'

export type Food={name:string,v:(number|null)[]}
export type Entry=Food & {grams:number,meal?:string}
export const water=(grams:number):Entry=>({name:'Água bebida',grams,v:[0,0,0,0,0,null,null,null,100]})
export const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
export const input='block min-w-0 w-full border rounded-lg p-3 bg-white'
export const btn='btn btn-primary p-3'
const card='bg-white rounded-2xl border p-4 space-y-3'
export function mealDraft(text:string){
 const matches=[...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/gi)]
 return matches.map((m,i)=>{
  const name=normalize(text.slice(m.index!+m[0].length,matches[i+1]?.index??text.length))
   .replace(/\b(de|da|do|e|tomei|bebi|comi|mais|um|uma)\b/g,' ').replace(/[^a-z ]/g,' ').trim()
  const grams=Number(m[1].replace(',','.'))*(/^(kg|l)$/i.test(m[2])?1000:1)
  const terms=name.split(/\s+/)
  const options:Food[]=name==='agua'?[water(grams)]:!name?[]:table.filter(f=>terms.every(t=>normalize(f.name).includes(t)))
  return {name,grams,options,liquid:/l$/i.test(m[2])}
 })
}

export function History({date,rows}:{date:string,rows:Entry[]}){
 const [range,set]=useState(7)
 const [log,save]=useRows<number>('weight.'+date)
 const [kg,weight]=useState('')
 const [work,train]=useRows<{name:string,minutes:number}>('workout.'+date)
 const [name,setName]=useState('')
 const [minutes,duration]=useState('30')
 const [settings,store]=useRows<{start:number,end:number,interval:number,goal:number}>('hydration')
 const [w,change]=useState(settings[0]||{start:8,end:20,interval:120,goal:0})
 const days=Array.from({length:range},(_,i)=>{
  const d=new Date(date+'T12:00:00')
  d.setDate(d.getDate()-i)
  const day=d.toLocaleDateString('sv-SE')
  const read=(key:string)=>JSON.parse(localStorage.getItem(prefix()+key+'.'+day)||'[]')
  const items:Entry[]=i?read('nutrition'):rows
  const total=(n:number)=>Math.round(items.reduce((sum,r)=>sum+(r.v[n]??0)*r.grams/100,0))
  return {day,kcal:total(0),protein:total(1),water:items.filter(r=>r.name==='Água bebida').reduce((s,r)=>s+r.grams,0),kg:i?read('weight')[0]:log[0],minutes:(i?read('workout'):work).reduce((s:number,r:{minutes:number})=>s+r.minutes,0),has:items.length>0}
 })
 const points=days.map((d,i)=>({x:range-1-i,y:d.kg})).filter(p=>p.y)
 const min=Math.min(...points.map(p=>p.y)),max=Math.max(...points.map(p=>p.y))
 const coords=points.map(p=>[8+284*p.x/Math.max(1,range-1),80-65*(p.y-min)/Math.max(1,max-min)])
 return <>
 <details className={card}><summary className="font-semibold">Lembretes de água {settings.length?'· configurados':''}</summary>
 <p className="text-sm">Ative o push e sincronize. Avisos param ao atingir o volume de água bebida informado abaixo.</p>
 <form className="grid grid-cols-2 gap-2" onSubmit={e=>{e.preventDefault();if(w.end>w.start)store([w]);else alert('O fim precisa ser depois do início.')}}>
 {(['start','end','interval','goal'] as const).map((k,i)=><label key={k}>{['Início (h)','Fim (h)','Intervalo (min)','Água bebida (ml)'][i]}
 <input className={input} type="number" required min={[0,1,30,1][i]} max={[23,24,720,20000][i]} value={w[k]} onChange={e=>change({...w,[k]:+e.target.value})}/></label>)}
 <button className={btn}>Salvar horários</button><button type="button" onClick={()=>store([])}>Desativar</button></form></details>
 <details className={card}><summary className="font-semibold">Peso e treinos · {date}</summary>
 <form className="flex gap-2" onSubmit={e=>{e.preventDefault();save([+kg]);weight('')}}>
 <input className={input} aria-label="Peso do dia" placeholder={log[0]?log[0]+' kg':'Peso (kg)'} required type="number" min="25" max="500" step="0.1" value={kg} onChange={e=>weight(e.target.value)}/>
 <button className={btn}>Salvar peso</button></form>
 <form className="space-y-2" onSubmit={e=>{e.preventDefault();if(name.trim()&&train([...work,{name,minutes:+minutes}]))setName('')}}>
 <input className={input} placeholder="Treino ou exercício" required value={name} onChange={e=>setName(e.target.value)}/>
 <label>Minutos<input className={input} type="number" min="1" max="1440" required value={minutes} onChange={e=>duration(e.target.value)}/></label>
 <button className={btn}>Adicionar treino</button></form>
 {work.map((r,i)=><p key={i}>{r.name} · {r.minutes} min <button className="text-red-700" onClick={()=>train(work.filter((_,j)=>j!==i))}>Remover</button></p>)}</details>
 <details className={card}><summary className="font-semibold">Histórico e evolução</summary>
 <select aria-label="Período" className={input} value={range} onChange={e=>set(+e.target.value)}>
 <option value="1">Dia selecionado</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select>
 {points.length>0&&<><p>Peso · {min} a {max} kg</p><svg viewBox="0 0 300 95" role="img" aria-label="Peso do mais antigo ao mais recente">
 <polyline points={coords.map(c=>c.join(',')).join(' ')} stroke="teal" strokeWidth="2" fill="none"/>
 {coords.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="teal"/>)}</svg></>}
 {days.filter(d=>d.has||d.kg||d.minutes).map(d=><div className="text-sm border-t pt-2" key={d.day}><b>{d.day}</b> {d.kg&&d.kg+' kg'} · {d.minutes} min
 {d.has&&<p>{d.kcal} kcal · {d.protein} g proteína · {d.water} ml bebidos</p>}</div>)}
 <p className="text-xs">Somente dias registrados. Nutrientes ausentes não entram na soma.</p></details>
 </>
}

export function Scanner({pick,query}:{pick:(f:Food)=>void,query:(q:string)=>void}){
 const [code,set]=useState('')
 const [msg,status]=useState('')
 const [names,show]=useState<string[]>([])
 async function lookup(value:string){
  if(!/^\d{8,14}$/.test(value)){status('Confira o código.');return}
  status('Consultando…')
  try{
   const res=await fetch('https://world.openfoodfacts.org/api/v2/product/'+value+'.json?fields=product_name,nutriments,nutrition_data_per',{signal:AbortSignal.timeout(10000),referrerPolicy:'no-referrer'})
   const {product:p}=await res.json()
   const n=p.nutriments
   if(!p.product_name||!Number.isFinite(n['energy-kcal_100g']))throw Error()
   pick({name:p.product_name+' · Open Food Facts',v:['energy-kcal','proteins','carbohydrates','fat','fiber','calcium','iron','sodium'].map((k,i)=>Number.isFinite(n[k+'_100g'])?n[k+'_100g']*(i>=5?1000:1):null).concat([null])})
   status('Confira o rótulo por 100 g. Para valores por 100 ml, use a quantidade em ml.')
  }catch{status('Produto indisponível. Pesquise pelo nome.')}
 }
 async function photo(file:File,barcode:boolean){
  status('Analisando…')
  show([])
  try{
   const img=await createImageBitmap(file)
   const canvas=document.createElement('canvas')
   const ratio=Math.min(1,(barcode?1800:768)/Math.max(img.width,img.height))
   canvas.width=img.width*ratio;canvas.height=img.height*ratio
   canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);img.close()
   if(barcode){
    const {BrowserMultiFormatReader}=await import('@zxing/browser')
    const value=new BrowserMultiFormatReader().decodeFromCanvas(canvas).getText()
    set(value);await lookup(value);return
   }
   const {foods}=await api.authenticatedRequest<{foods:string}>('/personal/photo',{method:'POST',body:JSON.stringify({image:canvas.toDataURL('image/jpeg',0.75).split(',')[1]}),signal:AbortSignal.timeout(48000)})
   if(!foods)throw Error()
   show(foods.split(',').map(s=>s.trim()).filter(Boolean));status('Sugestões da foto. Confira cada alimento e pese a porção.')
  }catch{status(barcode?'Código ilegível. Digite os números.':'Análise indisponível. Verifique o modelo visual local e a API.')}
 }
 return <details className={card}><summary>Escanear produto ou identificar prato</summary>
 <input className={input} inputMode="numeric" placeholder="Código de barras" value={code} onChange={e=>set(e.target.value)}/>
 <button className={btn} onClick={()=>lookup(code)}>Consultar código</button>
 <p className="text-xs">O código é enviado ao Open Food Facts (ODbL). A foto do prato vai para a sua API local, se configurada. Não envie fotos pessoais.</p>
 {[true,false].map(b=><label className="block" key={String(b)}>{b?'Fotografar código':'Fotografar prato'}<input className="block w-full" type="file" accept="image/*" capture="environment" onChange={e=>{const f=e.target.files?.[0];if(f)void photo(f,b);e.target.value=''}}/></label>)}
 <p role="status">{msg}</p>{names.map((n,i)=><button className="p-2 text-teal-800" key={i} onClick={()=>query(n)}>{n}</button>)}</details>
}
