import {useState} from 'react'
import {Task,useRows} from '../services/personal'
import {day,offset,pretty,read} from '../services/pocket'
import {Appointment,moveTask,scheduled} from '../services/schedule'

export default function DayPlan(){
 const today=day(),tomorrow=offset(today,1)
 const [rows,save]=useRows<Appointment>('appointments')
 const [pick,setPick]=useState(tomorrow)
 const [time,setTime]=useState('09:00')
 const [title,setTitle]=useState('')
 const [message,status]=useState('')
 const weekly=read<Task>('agenda')
 const done=read<string>('done.'+today)
 const pending=scheduled(weekly,rows,today).filter(t=>!done.includes(t.id))
 const upcoming=scheduled(weekly,rows,pick)
 function commit(next:Appointment[],feedback:string){
  if(JSON.stringify(read('appointments'))!==JSON.stringify(rows))return alert('Agenda alterada em outra aba. Atualize a página.')
  if(save(next)){
    window.dispatchEvent(new CustomEvent('quick-entry',{detail:'appointments'}))
    status(feedback)
    return true
  }
 }
 function move(items:Task[],delay=false){
  let next=rows
  for(const task of items){
   const at=new Date(Math.max(Date.now(),new Date(today+'T'+task.time).getTime())+15*60000)
   const dest=delay?day(at):tomorrow
   const clock=delay?at.toTimeString().slice(0,5):task.time
   next=moveTask(next,task,today,dest,clock)
  }
  if(commit(next,delay?'Atividade adiada em 15 minutos.':'Pendências transferidas para amanhã.'))setPick(tomorrow)
 }
 return <details className="rounded-2xl bg-white border p-4">
  <summary className="font-semibold cursor-pointer">Reagendar e planejar amanhã</summary>
  <p className="text-sm text-slate-600 mt-2">As mudanças valem só para a data escolhida. Adiar considera o horário marcado ou, se já passou, o horário atual.</p>
  {pending.map(t=><div className="border-b py-2" key={t.id}>
    <p className="break-words">{t.time} · {t.title}</p>
    <button className="py-3 text-teal-800 mr-4" onClick={()=>move([t],true)}>+15 min</button>
    <button className="py-3 text-teal-800" onClick={()=>move([t])}>Amanhã</button>
  </div>)}
  {pending.length>1&&<button className="btn btn-secondary p-3 mt-2" onClick={()=>confirm('Transferir todas as atividades pendentes para amanhã?')&&move(pending)}>Transferir todas</button>}
  <p role="status" className="text-sm text-teal-800 my-2">{message}</p>
  <form className="space-y-2" onSubmit={e=>{
    e.preventDefault()
    if(!title.trim()||pick<today)return
    if(upcoming.some(t=>t.time===time)&&!confirm('Outro compromisso começa nesse horário. Criar mesmo assim?'))return
    if(commit([...rows,{id:crypto.randomUUID(),title:title.trim(),date:pick,time,minutes:10}],'Compromisso salvo para '+pretty(pick)+'.'))setTitle('')
  }}>
   <strong>Compromisso pontual</strong>
   <div className="flex gap-2">
    <input aria-label="Data do compromisso" className="border rounded-xl p-2 flex-1 min-w-0" type="date" min={today} required value={pick} onChange={e=>setPick(e.target.value||tomorrow)}/>
    <input aria-label="Horário do compromisso" className="border rounded-xl p-2 min-w-0" type="time" required value={time} onChange={e=>setTime(e.target.value)}/>
   </div>
   <input className="border rounded-xl p-3 w-full" placeholder="Título do compromisso" maxLength={100} required value={title} onChange={e=>setTitle(e.target.value)}/>
   <button className="btn btn-primary p-3">Adicionar à agenda</button>
  </form>
  <h3 className="font-semibold mt-4">Agenda de {pretty(pick)}</h3>
  {upcoming.length===0&&<p>Dia livre.</p>}
  {upcoming.map(t=>{
    const item=rows.find(r=>r.id===t.id)
    return <div className="py-2 border-b break-words" key={t.id}>{t.time} · {t.title}
      {item&&!(pick===today&&done.includes(t.id))&&<button className="p-2 text-rose-700" onClick={()=>{
        if(confirm(item.sourceId?'Restaurar a atividade no dia original?':'Excluir este compromisso?'))commit(rows.filter(r=>r.id!==t.id),'Agenda atualizada.')
      }}>{item.sourceId?'Restaurar':'Excluir'}</button>}
    </div>
  })}
 </details>
}
