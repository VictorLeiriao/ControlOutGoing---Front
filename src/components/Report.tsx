import {useEffect,useState} from 'react'
import {day,offset,pretty,read,summary,ledger,agenda,intake} from '../services/pocket'
import {prefix,keys,upload} from '../services/diarySync'
import {money} from '../services/personal'
import {Habit,completed,scheduled} from '../services/habits'
import api from '../services/ApiService'

function stats(first:string,last:string){
 const dates=Array.from({length:7},(_,i)=>offset(first,i)).filter(d=>d<=last)
 const habits=read<Habit>('habits')
 const targets=dates.flatMap(d=>habits.filter(h=>scheduled(h,d)).map(h=>completed(h,d)))
 const tasks=dates.flatMap(agenda)
 return {tasks:tasks.filter(t=>t.done).length,total:tasks.length,done:targets.filter(Boolean).length,planned:targets.length,
 workouts:dates.filter(d=>read('workout.'+d).length).length,meals:dates.filter(d=>intake(d).logged).length}
}
export function insights(start:string,end:string){
 const current=stats(start,end),prev=stats(offset(start,-7),offset(end,-7))
 const ratio=(s:typeof current)=>s.planned?Math.round(100*s.done/s.planned)+'%':'sem hábitos previstos'
 const advice=[]
 if(current.done<current.planned)advice.push('Reserve um horário para os hábitos que ficaram pendentes.')
 if(current.tasks<current.total)advice.push('Revise as atividades em atraso antes de preencher a próxima semana.')
 if(current.meals<prev.meals)advice.push('Houve menos dias com refeições registradas. Confira se faltou algum lançamento.')
 if(current.workouts<prev.workouts)advice.push('Você registrou menos dias de treino. Confira os dias de descanso previstos.')
 return ['Comparação com os mesmos dias da semana anterior','Hábitos · '+current.done+'/'+current.planned+' ('+ratio(current)+') · antes '+ratio(prev),'Atividades concluídas · '+current.tasks+'/'+current.total+' · antes '+prev.tasks+'/'+prev.total,'Dias de treino · '+current.workouts+' · antes '+prev.workouts,'Dias com refeições · '+current.meals+' · antes '+prev.meals,...advice]
}
async function compare(start:string,end:string){
 const [a,b]=await Promise.all([ledger(start,end),ledger(offset(start,-7),offset(end,-7))])
 return 'Gastos · '+money(a.expense)+' · antes '+money(b.expense)+'\nSaldo · '+money(a.balance)+' · antes '+money(b.balance)+(a.expense>b.expense?'\nRevise os maiores gastos da semana.':'')
}
function FinancialReview({start,end}:{start:string,end:string}){
 const [lines,show]=useState<string[]>([])
 useEffect(()=>{
  let active=true
  const previousStart=offset(start,-7),previousEnd=offset(end,-7)
  const months=[...new Set([start, end, previousStart, previousEnd].map(d=>d.slice(0,7)))].map(m=>m+'-01')
  Promise.all([Promise.all(months.map(m=>api.getExpenses(m).catch(()=>({value:[]})))),api.getExpenseCategories()]).then(([batches,categories])=>{
   const all=batches.flatMap(b=>b.value).filter((row,i,list)=>list.findIndex(other=>other.id===row.id)===i)
   const sums=(from:string,to:string)=>{const map=new Map<number,number>();for(const row of all)if(row.date.slice(0,10)>=from&&row.date.slice(0,10)<=to)map.set(row.idCategory,(map.get(row.idCategory)||0)+row.value);return map}
   const current=sums(start,end),before=sums(previousStart,previousEnd)
   const changes=[...current].map(([id,value])=>({id,value,delta:value-(before.get(id)||0)})).filter(r=>r.delta>0).sort((a,b)=>b.delta-a.delta)
   const result=changes.slice(0,2).map(r=>`${categories.value.find(c=>c.id===r.id)?.name||'Categoria '+r.id}: ${r.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} nesta semana, ${r.delta.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} acima da anterior.`)
   const recurring=all.filter(r=>r.isRecurring&&r.date.slice(0,7)===end.slice(0,7))
   if(recurring.length)result.push(`${recurring.length} lançamento(s) recorrente(s) neste mês. Confira se ainda são necessários.`)
   if(active)show(result.length?result:['Sem aumento de gastos por categoria nos períodos comparados.'])
  }).catch(()=>{if(active)show(['Análise por categoria indisponível. Tente novamente com conexão.'])})
  return()=>{active=false}
 },[start,end])
 return <div className="rounded-xl bg-slate-50 p-3"><h3 className="font-semibold">Revisão financeira</h3>{lines.map(line=><p className="mt-1" key={line}>{line}</p>)}</div>
}
export function AutoReport(){
 useEffect(()=>{
  let busy=false
  async function check(){
   if(document.hidden||busy)return
   const root=prefix()
   const now=new Date()
   const end=offset(day(),-now.getDay()-(now.getDay()===0&&now.getHours()<20?7:0))
   const start=offset(end,-6),key=root+'weekly.'+end
   if(!localStorage.getItem(root+'sync')||localStorage.getItem(key)||!keys().some(k=>k.slice(-10)>=start&&k.slice(-10)<=end&&/\.\d{4}-/.test(k)))return
   busy=true
   try{
    const finance=await compare(start,end)
    if(prefix()!==root||localStorage.getItem(key))return
    const text=['Semana até '+pretty(end),finance,...insights(start,end),...summary(end,start).map(r=>r.join(' · '))].join('\n')
    localStorage.setItem('dirty.'+key,'yes')
    localStorage.setItem(key,JSON.stringify([text]))
    if(localStorage.getItem(root+'sync'))void upload(key).catch(()=>{})
    window.dispatchEvent(new Event('personal-refresh'))
   }finally{busy=false}
  }
  const tick=()=>void check().catch(()=>{})
  tick()
  const timer=setInterval(tick,60000)
  document.addEventListener('visibilitychange',tick)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
 },[])
 return null
}
export default function Report({start,end}:{start:string,end:string}){
 const [finance,set]=useState('')
 const [,refresh]=useState(0)
 useEffect(()=>{
  const update=()=>refresh(n=>n+1)
  window.addEventListener('personal-refresh',update)
  let active=true
  set('')
  compare(start,end).then(s=>{if(active)set(s)}).catch(()=>{})
  return ()=>{active=false;window.removeEventListener('personal-refresh',update)}
 },[start,end])
 const reports=keys().filter(k=>k.startsWith(prefix()+'weekly.')).sort().reverse()
 const text=['Meu dia · '+pretty(start)+' a '+pretty(end),finance,...insights(start,end),...summary(end,start).map(x=>x.join(' · '))].join('\n')
 return <section className="card p-4 space-y-3 text-sm">
 {insights(start,end).map((line,i)=><p key={i} className={!i?'font-semibold':''}>{line}</p>)}
 <p className="whitespace-pre-line">{finance}</p>
 <FinancialReview start={start} end={end}/>
 <button className="btn btn-secondary p-3" onClick={async()=>{
  try{if(navigator.share)await navigator.share({text})
  else{await navigator.clipboard.writeText(text);alert('Copiado. Cole na conversa desejada do Telegram.')}}
  catch(e){if((e as Error).name!=='AbortError')alert('Compartilhamento indisponível.')}
 }}>Compartilhar relatório · Telegram</button>
 <p>O resumo inclui dados pessoais e financeiros. Escolha o destinatário ao compartilhar.</p>
 <h3 className="font-semibold">Histórico</h3><p>Salvo no domingo a partir das 20h ou na próxima abertura com registros e conexão.</p>
 {reports.map(k=><details key={k}><summary className="cursor-pointer">{pretty(k.slice(-10))}</summary><p className="whitespace-pre-line">{read<string>(k.slice(prefix().length))[0]}</p></details>)}
 </section>
}
