import {Link} from 'react-router-dom'
import {read,day,offset} from '../services/pocket'
import {scheduled,Appointment} from '../services/schedule'
import type {Task} from '../services/personal'
type Bill={id:string,date:string,title:string,cents:number}
type Watch={ticker:string,alerts:boolean}
export function pulse(date=day()){
 const yesterday=offset(date,-1)
 const doneToday=read<string>('done.'+date).length,doneYesterday=read<string>('done.'+yesterday).length
 const weightToday=read<number>('weight.'+date)[0],weightYesterday=read<number>('weight.'+yesterday)[0]
 const workoutsToday=read<unknown>('workout.'+date).length,workoutsYesterday=read<unknown>('workout.'+yesterday).length
 const lines=[`Atividades concluídas: ${doneToday} hoje, ${doneYesterday} ontem.`]
 if(Number.isFinite(weightToday)&&Number.isFinite(weightYesterday))lines.push(`Peso registrado: ${weightYesterday} → ${weightToday} kg.`)
 if(workoutsToday||workoutsYesterday)lines.push(`Treinos registrados: ${workoutsToday} hoje, ${workoutsYesterday} ontem.`)
 return lines
}
export function inbox(date=day()){
 const tasks=scheduled(read<Task>('agenda'),read<Appointment>('appointments'),date).filter(t=>!read<string>('done.'+date).includes(t.id)).map(t=>({key:'agenda-'+t.id,title:t.time+' · '+t.title,url:'/agenda?dia='+date,group:'Compromissos'}))
 const until=offset(date,7)
 const bills=read<Bill>('billReminders').filter(b=>b.cents>0&&b.date>=date&&b.date<=until).map(b=>({key:'bill-'+b.id+'-'+b.date,title:b.title+' · '+b.date.split('-').reverse().join('/'),url:'/planejamento',group:'Contas'}))
 const assets=read<Watch>('trader').filter(w=>w.alerts).map(w=>({key:'trader-'+w.ticker,title:w.ticker+' · acompanhamento ativo',url:'/trader',group:'Ativos'}))
 return [...tasks,...bills,...assets]
}
export function DailyPulse(){const lines=pulse();return <section className="rounded-2xl border bg-white p-4 space-y-2"><h2 className="font-semibold">O que mudou desde ontem</h2>{lines.map(line=><p className="text-sm" key={line}>{line}</p>)}<Link className="text-teal-800 text-sm underline" to="/entrada">Abrir caixa de entrada →</Link></section>}
export function WeeklyDecisions(){const dates=Array.from({length:7},(_,i)=>offset(day(),i-6));const trained=dates.filter(d=>read<unknown>('workout.'+d).length).length;const done=dates.reduce((n,d)=>n+read<string>('done.'+d).length,0);const bills=read<Bill>('billReminders').filter(b=>b.cents>0&&b.date>=day()&&b.date<=offset(day(),7)).length;return <section className="rounded-2xl border bg-white p-4 space-y-2"><h2 className="font-semibold">Revisão da semana</h2><p className="text-sm">{trained} dias com treino · {done} atividades concluídas · {bills} contas próximas.</p><Link to="/planejamento" className="text-teal-800 underline text-sm">Revisar contas →</Link></section>}
