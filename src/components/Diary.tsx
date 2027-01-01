import {Link} from 'react-router-dom'
import {useState} from 'react'
import {useRows} from '../services/personal'
import {prefix} from '../services/diarySync'
import api from '../services/ApiService'
import {barcodeKey,findBarcode} from '../services/productLibrary'
import {dishes} from '../services/dishes'
import {openFoodFacts,total} from '../services/nutrients'

export type Food={
 name:string,v:(number|null)[],barcode?:string,source?:string,sourceUrl?:string,estimated?:boolean,
 ingredients?:{name:string,grams:number}[],custom?:number[]
}
export type Entry=Food & {grams:number,meal?:string}
export const water=(grams:number):Entry=>({name:'Água bebida',grams,v:[0,0,0,0,0,null,null,null,100,0,0,0,0,0,null,null,0]})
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
  const options:Food[]=name==='agua'?[water(grams)]:!name?[]:dishes(name)
  return {name,grams,options,liquid:/l$/i.test(m[2])}
 })
}

type Plan={targetKg:string,targetWaist:string,strengthDays:string,weight:string}
type Workout={name:string,minutes:number,strength?:boolean,detail?:string}
export function History({date,rows,plan}:{date:string,rows:Entry[],plan?:Plan}){
 const [range,set]=useState(7)
 const [log,save]=useRows<number>('weight.'+date)
 const [kg,weight]=useState('')
 const [waist,measure]=useState('')
 const [strength,check]=useState(false)
 const [detail,note]=useState('')
 const [work,train]=useRows<Workout>('workout.'+date)
 const [name,setName]=useState('')
 const [minutes,duration]=useState('30')
 const [settings,store]=useRows<{start:number,end:number,interval:number,goal:number}>('hydration')
 const [w,change]=useState(settings[0]||{start:8,end:20,interval:120,goal:0})
 const records=Array.from({length:Math.max(range,30)},(_,i)=>{
  const d=new Date(date+'T12:00:00')
  d.setDate(d.getDate()-i)
  const day=d.toLocaleDateString('sv-SE')
  const read=(key:string)=>JSON.parse(localStorage.getItem(prefix()+key+'.'+day)||'[]')
  const items:Entry[]=i?read('nutrition'):rows
  const nutrient=(n:number)=>{
   const value=total(items,n)
   return value.value==null?'—':Math.round(value.value)+(value.missing?'*':'')
  }
  const sessions:Workout[]=i?read('workout'):work
  return {day,lifts:sessions.filter(r=>r.strength),waist:i?read('weight')[1]:log[1],kcal:nutrient(0),protein:nutrient(1),water:items.filter(r=>r.name==='Água bebida').reduce((s,r)=>s+r.grams,0),kg:i?read('weight')[0]:log[0],minutes:(i?read('workout'):work).reduce((s:number,r:{minutes:number})=>s+r.minutes,0),has:items.length>0}
 })
 const days=records.slice(0,range)
 const recent=records.filter(r=>r.waist)
 const latest=records.find(r=>r.kg)?.kg||Number(plan?.weight)
 const difference=Number(plan?.targetKg)-latest
 const count=records.slice(0,7).filter(r=>r.lifts.length).length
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
 {plan&&<section className={card}>
 <h2 className="font-semibold text-lg">Progresso físico</h2>
 <p>Peso · <b>{latest} kg</b> → meta de {plan.targetKg} kg</p>
 <p className="text-sm">{records.some(r=>r.kg)?'Última pesagem em 30 dias':'Peso do perfil'} · {Math.abs(difference)<0.05?'Manter o peso':Math.abs(difference).toLocaleString('pt-BR',{maximumFractionDigits:1})+' kg '+(difference>0?'abaixo':'acima')+' da meta'}</p>
 <p>Cintura · <b>{recent.length?recent[0].waist+' cm':'Sem medida em 30 dias'}</b>{plan.targetWaist&&' → meta de '+plan.targetWaist+' cm'}</p>
 {recent.length>1&&<p className="text-sm">Desde {recent[recent.length-1].day} · {(recent[0].waist-recent[recent.length-1].waist).toLocaleString('pt-BR',{signDisplay:'exceptZero',maximumFractionDigits:1})} cm</p>}
 <form className="flex gap-2" onSubmit={e=>{e.preventDefault();if(save([log[0],+waist]))measure('')}}>
 <input className={input} type="number" required min="30" max="300" step="0.1" inputMode="decimal" aria-label="Cintura do dia" placeholder={log[1]?log[1]+' cm':'Cintura (cm)'} value={waist} onChange={e=>measure(e.target.value)}/>
 <button className={btn}>Salvar cintura</button></form>
 <p>Força nos últimos 7 dias · <b>{count} de {plan.strengthDays} dias</b></p>
 <progress className="w-full accent-teal-600" value={count} max={+plan.strengthDays}/>
 <p className="text-sm">{count>=+plan.strengthDays?'Meta semanal atingida!':'Marque Treino de força em Peso e treinos para contabilizar o dia.'}</p>
 </section>}
 <details id="peso" className={card}><summary className="font-semibold">Peso e treinos · {date}</summary>
 <Link to={'/treinos?dia='+date} className="block text-primary-700 font-semibold">Registrar exercícios, séries e cargas →</Link>
 <form className="flex gap-2" onSubmit={e=>{e.preventDefault();save(log[1]?[+kg,log[1]]:[+kg]);weight('')}}>
 <input className={input} aria-label="Peso do dia" placeholder={log[0]?log[0]+' kg':'Peso (kg)'} required type="number" min="25" max="500" step="0.1" value={kg} onChange={e=>weight(e.target.value)}/>
 <button className={btn}>Salvar peso</button></form>
 <form className="space-y-2" onSubmit={e=>{e.preventDefault();if(name.trim()&&train([...work,{name,minutes:+minutes,strength,detail:strength?detail:''}])){setName('');note('')}}}>
 <input className={input} placeholder="Treino ou exercício" required value={name} onChange={e=>setName(e.target.value)}/>
 <label>Minutos<input className={input} type="number" min="1" max="1440" required value={minutes} onChange={e=>duration(e.target.value)}/></label>
 <label className="block py-2"><input type="checkbox" checked={strength} onChange={e=>check(e.target.checked)}/> Treino de força</label>
 {strength&&<input className={input} placeholder="Ex. 3 séries de 8 com 20 kg" aria-label="Carga e repetições" maxLength={120} value={detail} onChange={e=>note(e.target.value)}/>}
 <button className={btn}>Adicionar treino</button></form>
 {work.map((r,i)=><p key={i}>{r.name} · {r.minutes} min {r.strength&&"· Força "+(r.detail||"")} <button className="text-red-700" onClick={()=>{if(confirm('Remover o treino e as séries deste registro?'))train(work.filter((_,j)=>j!==i))}}>Remover</button></p>)}</details>
 <details className={card}><summary className="font-semibold">Histórico e evolução</summary>
 <select aria-label="Período" className={input} value={range} onChange={e=>set(+e.target.value)}>
 <option value="1">Dia selecionado</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select>
 {points.length>0&&<><p>Peso · {min} a {max} kg</p><svg viewBox="0 0 300 95" role="img" aria-label="Peso do mais antigo ao mais recente">
 <polyline points={coords.map(c=>c.join(',')).join(' ')} stroke="teal" strokeWidth="2" fill="none"/>
 {coords.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="teal"/>)}</svg></>}
 {days.filter(d=>d.has||d.kg||d.waist||d.minutes).map(d=><div className="text-sm border-t pt-2" key={d.day}><b>{d.day}</b> {d.kg&&d.kg+' kg'} · {d.minutes} min
 {d.waist&&<p>Cintura · {d.waist} cm</p>}
 {d.lifts.map((r,i)=><p key={i}>Força · {r.name} {r.detail}</p>)}
 {d.has&&<p>{d.kcal} kcal · {d.protein} g proteína · {d.water} ml bebidos</p>}</div>)}
 <p className="text-xs">Somente dias registrados. Nutrientes ausentes não entram na soma.</p></details>
 </>
}

export function Scanner({pick,query,foods=[]}:{pick:(f:Food)=>void,query:(q:string)=>void,foods?:Food[]}){
 const [code,set]=useState('')
 const [msg,status]=useState('')
 const [names,show]=useState<string[]>([])
 async function lookup(value:string){
  if(!barcodeKey(value)){status('Confira o código de 8, 12, 13 ou 14 dígitos.');return}
  const saved=findBarcode(foods,value)
  if(saved.length>1){status('Há mais de um produto salvo com esse código. Corrija em Produtos salvos.');return}
  if(saved.length===1){pick(saved[0]);status('Produto encontrado nos seus favoritos.');return}
  status('Consultando…')
  try{
   const res=await fetch('https://world.openfoodfacts.org/api/v2/product/'+value+'.json?fields=product_name,nutriments,nutrition_data_per',{signal:AbortSignal.timeout(7000),referrerPolicy:'no-referrer'})
   const {product:p}=await res.json();const n=p?.nutriments
   if(p?.product_name&&Number.isFinite(n?.['energy-kcal_100g'])){pick({name:p.product_name+' · Open Food Facts',barcode:value,source:'Open Food Facts',sourceUrl:'https://world.openfoodfacts.org/product/'+value,v:openFoodFacts(n)});status('Encontrado no Open Food Facts. Confira o rótulo por 100 g.');return}
   }catch{/* Continue with the next food source. */}
  try{
   const res=await fetch('https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query='+encodeURIComponent(value)+'&pageSize=1',{signal:AbortSignal.timeout(7000),referrerPolicy:'no-referrer'});const data=await res.json();const f=data.foods?.[0]
    if(f?.description){const ns=(f.foodNutrients||[]).reduce((a:Record<number,number>,n:{nutrientId:number,value:number})=>(a[n.nutrientId]=n.value,a),{} as Record<number,number>);const v=[ns[1008]??null,ns[1003]??null,ns[1005]??null,ns[1004]??null,ns[1079]??null,ns[1087]??null,ns[1089]??null,null,null,ns[2000]??null,null,null,ns[1258]??null,ns[1257]??null,ns[1092]??null,null,ns[1162]??null] as (number|null)[];pick({name:f.description+' · USDA',barcode:value,source:'USDA FoodData Central',sourceUrl:'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients',v});status('Encontrado no USDA. Confira o rótulo por 100 g.');return}
   }catch{/* Continue with the local barcode reader. */}
  try{
    const ai=await api.authenticatedRequest<{found:boolean,name?:string,energyKcal?:number,proteinG?:number,carbohydrateG?:number,fatG?:number,fiberG?:number,sodiumMg?:number,sugarsG?:number,source?:string}>('/personal/barcode',{method:'POST',body:JSON.stringify({code:value}),signal:AbortSignal.timeout(30000)})
   if(ai.found&&ai.name){const v=[ai.energyKcal??null,ai.proteinG??null,ai.carbohydrateG??null,ai.fatG??null,ai.fiberG??null,null,ai.sodiumMg??null,null,null,ai.sugarsG??null,null,null,null,null,null,null,null] as (number|null)[];pick({name:ai.name+' · revisão necessária',barcode:value,source:ai.source,v});status('A IA local encontrou uma sugestão. Confira todos os valores no rótulo antes de salvar.');return}
   }catch{/* Let the user search or enter the label manually. */}
  status('Não encontrei esse código nas fontes disponíveis nem na IA local. Pesquise pelo nome ou cadastre pela tabela.')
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
    let value=''
    try{const {BrowserMultiFormatReader}=await import('@zxing/browser');value=new BrowserMultiFormatReader().decodeFromCanvas(canvas).getText()}catch{
     const result=await api.authenticatedRequest<{code:string|null}>('/receipt/barcode-image',{method:'POST',body:JSON.stringify({image:canvas.toDataURL('image/jpeg',0.72).split(',')[1]}),signal:AbortSignal.timeout(35000)})
     value=result.code||''
    }
    if(!value)throw Error('Código ilegível')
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
 <p className="text-xs">Primeiro buscamos nos produtos salvos, inclusive offline. Se não encontrar, o código é enviado ao Open Food Facts (ODbL). A foto do prato vai para a sua API local, se configurada. Não envie fotos pessoais.</p>
 {[true,false].map(b=><label className="block" key={String(b)}>{b?'Fotografar código':'Fotografar prato'}<input className="block w-full" type="file" accept="image/*" capture="environment" onChange={e=>{const f=e.target.files?.[0];if(f)void photo(f,b);e.target.value=''}}/></label>)}
 <p role="status">{msg}</p>{names.map((n,i)=><button className="p-2 text-teal-800" key={i} onClick={()=>query(n)}>{n}</button>)}</details>
}
