import {useEffect,useState} from 'react'
import {Asset,money,useRows} from '../services/personal'
import {prefix} from '../services/diarySync'
import api from '../services/ApiService'

type Document={name:string,revision:number,body:string}
export function useAssets(){
 const [rows,save]=useRows<Asset>('assets')
 const [loaded,update]=useState<Asset[]|null>(null)
 useEffect(()=>{
  const refresh=()=>update(null)
  window.addEventListener('personal-refresh',refresh)
  return ()=>window.removeEventListener('personal-refresh',refresh)
 },[])
 const key=prefix()+'assets'
 useEffect(()=>{
  let active=true
  const before=localStorage.getItem(key)
  if(localStorage.getItem('dirty.'+key))return
  api.authenticatedRequest<{documents:Document[]}>('/personal').then(result=>{
   const doc=result.documents?.find(d=>d.name==='assets')
   if(!active||!doc||key!==prefix()+'assets'||localStorage.getItem(key)!==before||localStorage.getItem('dirty.'+key))return
   const revision=Number(localStorage.getItem('rev.'+key)||0)
   if((before&&!revision&&JSON.parse(before).length)||doc.revision<=revision)return
   const fresh=JSON.parse(doc.body)
   if(!Array.isArray(fresh)||!fresh.every(r=>typeof r.bank==='string'&&typeof r.title==='string'&&Number.isSafeInteger(r.cents)&&/^\d{4}-\d\d$/.test(r.month)))return
   localStorage.setItem(key,doc.body)
   localStorage.setItem('rev.'+key,String(doc.revision))
   update(fresh)
  }).catch(()=>{})
  return ()=>{active=false}
 },[key])
 return [loaded??rows,(next:Asset[])=>{if(!save(next))return false;update(null);return true}] as const
}
const label=(m:string)=>m.split('-').reverse().join('/')
const change=(start:number,end:number)=>{
 const diff=end-start
 return (diff>0?'+':'')+money(diff)+(start>0?' · '+(diff/start).toLocaleString('pt-BR',{style:'percent',signDisplay:'exceptZero',maximumFractionDigits:2}):'')
}
export default function Portfolio({rows,open}:{rows:Asset[],open:(month:string)=>void}){
 const months=[...new Set(rows.map(r=>r.month))].sort()
 const years=[...new Set(months.map(m=>m.slice(0,4)))]
 const [mode,choose]=useState('months')
 const [a,from]=useState('')
 const [b,to]=useState('')
 if(!months.length)return <p className="text-sm">Cadastre saldos em dois meses para comparar seu patrimônio.</p>
 const sum=(m:string,bank?:string)=>rows.filter(r=>r.month===m&&(!bank||r.bank===bank)).reduce((s,r)=>s+r.cents,0)
 const inYear=(y:string)=>months.filter(m=>m.startsWith(y+'-'))
 const last=(values:string[])=>values[values.length-1]
 const annual=mode==='years'
 const options=annual?years:months
 const start=options.includes(a)?a:annual?years[0]:inYear(last(years))[0]
 const end=options.includes(b)?b:last(options)
 const first=annual?last(inYear(start)):start
 const final=annual?last(inYear(end)):end
 const banks=[...new Set(rows.filter(r=>r.month===first||r.month===final).map(r=>r.bank))]
 const peak=Math.max(...months.map(m=>sum(m)),1)
 return <section className="bg-white rounded-2xl p-4 space-y-4 border">
 <h2 className="font-semibold text-lg">Evolução patrimonial</h2>
 {years.slice().reverse().map(y=>{
 const dates=inYear(y), f=dates[0], l=last(dates)
 return <details key={y} open={y===last(years)}>
 <summary className="cursor-pointer font-semibold">{y} · {dates.length===12?'Ano completo':'Parcial · '+dates.length+' de 12 meses'}</summary>
 <div className="grid grid-cols-2 gap-2 my-2">{[f,l].map((m,i)=><button className="text-left rounded-xl bg-slate-50 p-2" key={i} onClick={()=>open(m)}>
 <span className="text-xs">{i?'Último':'Primeiro'} · {label(m)}</span><b className="block text-sm">{money(sum(m))}</b></button>)}</div>
 <p className="font-semibold text-teal-800">{f===l?'Aguardando outro mês':change(sum(f),sum(l))}</p>
 <div className="mt-2">{dates.map(m=><button key={m} onClick={()=>open(m)} className="flex w-full gap-2 items-center py-2 text-sm">
 {label(m)}<span className="flex-1 rounded bg-slate-100"><span className="block bg-teal-600 h-2 rounded" style={{width:100*sum(m)/peak+'%'}}/></span>{money(sum(m))}</button>)}</div>
 </details>})}
 <div className="flex gap-2 flex-wrap">
 {months.length>1&&<button className="btn btn-secondary p-3" onClick={()=>{choose('months');from(months[months.length-2]);to(last(months))}}>Últimos dois saldos</button>}
 {years.length>1&&<button className="btn btn-secondary p-3" onClick={()=>{choose('years');from(years[years.length-2]);to(last(years))}}>Últimos dois anos</button>}
 </div>
 <p className="text-xs text-slate-600">Toque em um mês para ver os ativos. A variação inclui aportes e retiradas. Meses sem registros ficam fora da comparação.</p>
 <h3 className="border-t pt-4 font-semibold">Comparar períodos</h3>
 <div className="flex gap-2">{['months','years'].map((m,i)=><button key={m} className={'btn p-3 '+(mode===m?'btn-primary':'btn-secondary')} onClick={()=>{choose(m);from('');to('')}}>{i?'Entre anos':'Entre meses'}</button>)}</div>
 {annual&&<p className="text-sm">Usamos o último saldo disponível de cada ano. {years.length===1&&'Falta cadastrar outro ano.'}</p>}
 <div className="grid grid-cols-2 gap-3">{[start,end].map((v,i)=><label key={i}>{i?'Até':'De'}<select className="w-full border rounded-lg p-3" value={v} onChange={e=>(i?to:from)(e.target.value)}>{options.map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>)}</div>
 {first===final?<p>Escolha dois períodos diferentes.</p>:<>
 <p>{label(first)} → {label(final)}<strong className="block text-lg">{change(sum(first),sum(final))}</strong></p>
 {banks.map(bank=><div key={bank} className="border-t pt-2 text-sm">
 <b>{bank}</b><p>{money(sum(first,bank))} → {money(sum(final,bank))}</p>{change(sum(first,bank),sum(final,bank))}</div>)}
 <p className="text-xs">Se o banco aparece em apenas um dos meses, o comparativo considera zero no outro.</p>
 </>}
 </section>
}
