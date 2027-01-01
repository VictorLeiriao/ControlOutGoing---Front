import {useState} from 'react'
import {day,offset,norm} from '../services/pocket'
import {useRows} from '../services/personal'
import {Habit,habitStats,scheduled,weekdays} from '../services/habits'

const labels=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
const unit={Manual:'',Treino:'',Água:'ml',Proteína:'g',Agenda:'atividades'}
const field='w-full border p-3 rounded-xl'
export default function Habits(){
 const today=day()
 const [rows,save]=useRows<Habit>('habits')
 const [log,mark]=useRows<string>('habitLog.'+today)
 const [draft,set]=useState<Habit>()
 const [month,change]=useState(today.slice(0,7))
 const days=Array.from({length:7},(_,i)=>offset(today,i-6))
 const first=month+'-01'
 const calendar=Array.from({length:31},(_,i)=>offset(first,i)).filter(d=>d.startsWith(month))
 function commit(h:Habit){
  if(!h.title.trim()||rows.some(r=>r.id!==h.id&&norm(r.title)===norm(h.title)))return alert('Escolha um nome único.')
  if(!h.weekdays?.length)return alert('Escolha ao menos um dia da semana.')
  const old=rows.find(r=>r.id===h.id)
  const next={...h,title:h.title.trim(),id:h.id||crypto.randomUUID()}
  if(old&&old.start<today&&!old.history?.some(item=>item.until===today)){
   next.history=[...old.history??[],{source:old.source,target:old.target,weekdays:old.weekdays,until:today}]
  }
  if(save(old?rows.map(r=>r.id===h.id?next:r):[...rows,next]))set(undefined)
 }
 return <section className="bg-white p-4 rounded-2xl border space-y-3">
  <div className="flex items-center justify-between"><h2 className="font-semibold text-lg">Hábitos diários</h2>
  <button className="text-teal-800 font-medium p-2" onClick={()=>set(draft?undefined:{id:'',title:'',source:'Manual',target:1,start:today,weekdays})}>{draft?'Cancelar':'+ Novo hábito'}</button></div>
  {draft&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();commit(draft)}}>
   <input className={field} value={draft.title} onChange={e=>set({...draft,title:e.target.value})} placeholder="Nome do hábito" required maxLength={80}/>
   <label className="block">Como concluir
    <select className={field} value={draft.source} onChange={e=>set({...draft,source:e.target.value as Habit['source'],target:1})}>
     {Object.keys(unit).map(s=><option key={s}>{s}</option>)}
    </select>
   </label>
   {unit[draft.source]&&<label className="block">Meta diária em {unit[draft.source]}<input className={field} type="number" min="1" max="100000" value={draft.target||''} onChange={e=>set({...draft,target:Number(e.target.value)})} required/></label>}
   <fieldset><legend className="text-sm mb-2">Dias ativos · os demais são descanso</legend>
    <div className="grid grid-cols-7 gap-1">{weekdays.map(w=>{
      const list=draft.weekdays??weekdays, active=list.includes(w)
      return <button key={w} type="button" aria-pressed={active} className={'py-3 rounded-lg text-xs '+(active?'bg-teal-700 text-white':'bg-slate-100')} onClick={()=>set({...draft,weekdays:active?list.filter(n=>n!==w):[...list,w]})}>{labels[w]}</button>
    })}</div></fieldset>
   <button className="btn btn-primary p-3">Salvar hábito</button>
   {draft.id&&<small className="block">As novas regras valem a partir de hoje.</small>}
  </form>}
  {!!rows.length&&<p className="text-xs text-slate-500">Últimos 7 dias · ✓ feito · ○ pendente · — descanso ou antes do início. Descansos mantêm a sequência.</p>}
  {rows.map(h=>{
    const stats=habitStats(h,today,month)
    const cell=(d:string)=>{
      const ok=stats.marked.has(d),active=scheduled(h,d)
      return <span key={d} className={'text-center rounded-lg py-2 text-xs '+(ok?'bg-teal-700 text-white':!active||d>today?'text-slate-400':'bg-slate-100')}>{d.slice(-2)} {!active?'—':ok?'✓':d<=today?'○':''}</span>
    }
    return <div className="border-t pt-3" key={h.id}>
    <div className="flex items-center gap-2">
     {h.source==='Manual'&&scheduled(h,today)&&<input type="checkbox" aria-label={h.title} className="w-5 h-5 accent-teal-700" checked={log.includes(h.id)}
      onChange={e=>mark(e.target.checked?[...log,h.id]:log.filter(id=>id!==h.id))}/>}
     <div className="flex-1 min-w-0 break-words"><strong>{h.title}</strong>
     <p className="text-xs">{scheduled(h,today)?h.source:'Descanso hoje'} {unit[h.source]&&h.target+' '+unit[h.source]}</p></div>
     <button className="p-2 text-sm text-teal-800" onClick={e=>{set(h);e.currentTarget.closest('section')?.scrollIntoView()}}>Editar</button>
     <button className="p-2 text-sm text-rose-700" onClick={()=>{if(confirm('Remover o hábito '+h.title+'?')&&save(rows.filter(x=>x.id!==h.id))&&draft?.id===h.id)set(undefined)}}>Remover</button>
    </div>
    <div className="grid grid-cols-7 gap-1 mt-2">{days.map(cell)}</div>
    <details className="text-sm mt-2"><summary className="cursor-pointer py-2 text-teal-800">Sequência {stats.streak} · Recorde {stats.best} · Calendário</summary>
     <label>Mês<input type="month" className={field} min="2000-01" max={today.slice(0,7)} value={month} onChange={e=>{if(e.target.validity.valid&&e.target.value)change(e.target.value)}}/></label>
     <p className="my-2">{stats.total?stats.count+' de '+stats.total+' dias ativos até hoje · '+Math.round(100*stats.count/stats.total)+'%':'Sem dias ativos nesse período'}</p>
     <div className="grid grid-cols-7 gap-1">
      {weekdays.map(w=><b className="text-center text-xs" key={w}>{labels[w]}</b>)}
      {Array.from({length:weekdays.indexOf(new Date(first+'T12:00:00').getDay())},(_,i)=><span key={i}/>)}
      {calendar.map(cell)}
     </div>
    </details>
   </div>
  })}
 </section>
}
