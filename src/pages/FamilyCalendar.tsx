import {useEffect,useState} from 'react'
import type {Row} from './Family'

type Member={userId:number,name:string}
const iso=(year:number,month:number,day:number)=>`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`

export default function FamilyCalendar({rows,members,selected,onSelect}:{rows:Row[],members:Member[],selected:string,onSelect:(date:string)=>void}){
 const selectedMonth=selected.slice(0,7)
 const [month,setMonth]=useState(selectedMonth)
 useEffect(()=>setMonth(selectedMonth),[selectedMonth])
 const [year,number]=month.split('-').map(Number),first=new Date(year,number-1,1),days=new Date(year,number,0).getDate(),offset=(first.getDay()+6)%7
 const move=(step:number)=>{const day=new Date(year,number-1+step,1);setMonth(iso(day.getFullYear(),day.getMonth(),1).slice(0,7))}
 return <section className="rounded-2xl border bg-white p-4 space-y-3" aria-label="Calendário familiar">
  <div className="flex justify-between items-center"><button className="btn btn-secondary p-2" onClick={()=>move(-1)} aria-label="Mês anterior">‹</button><h2 className="font-semibold capitalize">{first.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</h2><button className="btn btn-secondary p-2" onClick={()=>move(1)} aria-label="Próximo mês">›</button></div>
  <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-600">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(day=><span key={day}>{day}</span>)}</div>
  <div className="grid grid-cols-7 gap-1">{Array.from({length:offset},(_,i)=><span key={'empty'+i}/>)}{Array.from({length:days},(_,i)=>{const date=iso(year,number-1,i+1),events=rows.filter(row=>row.date===date&&!row.done);return <button key={date} onClick={()=>onSelect(date)} aria-label={`${i+1} de ${first.toLocaleDateString('pt-BR',{month:'long'})}, ${events.length} compromisso(s)`} className={'min-h-16 rounded-lg border p-1 text-left text-xs overflow-hidden '+(selected===date?'border-teal-700 bg-teal-50':'bg-slate-50')}><strong>{i+1}</strong>{events.slice(0,2).map(event=><span className="block truncate text-teal-900" key={event.id}>{event.time} {event.title}{event.assignedTo?' · '+(members.find(m=>m.userId===event.assignedTo)?.name||''):''}</span>)}{events.length>2&&<span>+{events.length-2}</span>}</button>})}</div>
  <p className="text-xs text-slate-600">Selecione um dia para ver ou adicionar compromissos. Cada compromisso pode ter responsável e aviso antes do horário.</p>
 </section>
}
