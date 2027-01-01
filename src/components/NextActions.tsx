import {Link} from 'react-router-dom'
import {useLocation} from 'react-router-dom'
import {useEffect} from 'react'
import {useRows} from '../services/personal'
import type {Task} from '../services/personal'
import {scheduled,Appointment} from '../services/schedule'
import {day,offset} from '../services/pocket'
import type {Focus} from '../services/focus'
import {enabled,Modules} from '../services/modules'

type Bill={id:string,date:string,title:string,cents:number}
const tomorrow=()=>offset(day(),1)

export default function NextActions({modules}:{modules:Modules}){
 const location=useLocation()
 useEffect(()=>{if(location.hash==='#proximas-acoes')document.getElementById('proximas-acoes')?.scrollIntoView({behavior:'smooth',block:'start'})},[location.hash])
 const today=day()
 const [agenda]=useRows<Task>('agenda')
 const [appointments]=useRows<Appointment>('appointments')
 const [done,saveDone]=useRows<string>('done.'+today)
 const [focus,saveFocus]=useRows<Focus>('focus')
 const [bills]=useRows<Bill>('billReminders')
 const schedule=enabled(modules,'agenda')?scheduled(agenda,appointments,today).filter(item=>!done.includes(item.id)).slice(0,3):[]
 const work=enabled(modules,'focus')?focus.filter(item=>!item.doneAt&&item.due<=tomorrow()).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,3):[]
 const due=enabled(modules,'finance')?bills.filter(item=>item.cents>0&&item.date>=today&&item.date<=offset(today,3)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,2):[]
 const count=schedule.length+work.length+due.length
 return <section id="proximas-acoes" className="rounded-2xl border bg-white p-4 space-y-3" aria-label="Próximas ações">
  <div className="flex justify-between gap-2 items-center"><h2 className="font-semibold text-lg">Próximas ações</h2><Link className="text-sm text-teal-800 underline" to="/entrada">Ver tudo →</Link></div>
  {!count&&<p className="text-sm text-slate-600">Nada urgente nos próximos dias.</p>}
  {schedule.map(item=><div key={'a'+item.id} className="flex items-center gap-2 border-t pt-2 text-sm"><span className="flex-1">Agenda · {item.time} · {item.title}</span><button className="text-teal-800" onClick={()=>saveDone([...done,item.id])}>Concluir</button><Link className="text-teal-800" to={'/agenda?dia='+today}>Abrir</Link></div>)}
  {work.map(item=><div key={'f'+item.id} className="flex items-center gap-2 border-t pt-2 text-sm"><span className="flex-1">{item.area} · {item.title} · {item.due}</span><button className="text-teal-800" onClick={()=>saveFocus(focus.map(row=>row.id===item.id?{...row,doneAt:today}:row))}>Concluir</button><button className="text-teal-800" onClick={()=>saveFocus(focus.map(row=>row.id===item.id?{...row,due:tomorrow()}:row))}>Amanhã</button></div>)}
  {due.map(item=><div key={'b'+item.id} className="flex items-center gap-2 border-t pt-2 text-sm"><span className="flex-1">Conta · {item.title} · {item.date}</span><Link className="text-teal-800" to="/planejamento">Conferir</Link></div>)}
  <div className="flex flex-wrap gap-3 border-t pt-2 text-sm">{enabled(modules,'health')&&<><Link className="text-teal-800 underline" to="/treinos">Treino de hoje</Link><Link className="text-teal-800 underline" to="/nutricao">Refeições</Link></>}{enabled(modules,'finance')&&<Link className="text-teal-800 underline" to="/planejamento">Contas</Link>}{enabled(modules,'family')&&<Link className="text-teal-800 underline" to="/familia">Família</Link>}</div>
 </section>
}
