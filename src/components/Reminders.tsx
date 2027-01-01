import { useEffect, useState } from 'react'
import { session } from '../services/expenseQueue'
import {defaults,silent,Settings} from '../pages/Preferences'
import {Appointment,scheduled} from '../services/schedule'
import type {BillReminder} from '../services/billReminders'
import type { Task } from '../services/personal'

const key=()=> 'personal.v1.'+session()?.owner+'.alerts'
async function notify(body:string,tag:string,url='/meu-dia'){
 const worker=await navigator.serviceWorker.getRegistration()
 if(!worker?.active) throw Error()
 await worker.showNotification('Cronograma',{body,tag,icon:'/icon-192.png',data:{url}})
}

export function AlertButton(){
 const [active,set]=useState(localStorage.getItem(key())==='yes')
 const [msg,status]=useState('')
 return <div className="rounded-xl bg-white p-4 space-y-2 text-sm">
 <button className="btn btn-secondary p-3" onClick={async()=>{
 if(active){localStorage.removeItem(key());set(false);status('');return}
 if(!('Notification' in window)||!('serviceWorker' in navigator)){
 status('Abra pela Tela de Início ou use o Calendário.');return}
 try{
 if(await Notification.requestPermission()!=='granted'){status('Permita notificações nos ajustes do aparelho.');return}
 await notify('Alerta de teste ativado.','test')
 localStorage.setItem(key(),'yes');set(true);status('Alerta de teste enviado.')
 }catch{status('Não foi possível enviar o teste. Use o Calendário.')}
 }}>{active?'Desativar alertas no app':'Ativar e testar alertas'}</button>
 <p>Estes alertas funcionam com o app aberto. O push tem prioridade. Se usar o Calendário junto, você pode receber dois avisos.</p>
 <p role="status">{msg}</p></div>
}

export default function Reminders(){
 useEffect(()=>{
 async function check(){
 const user=session()
 if(!user||localStorage.getItem('personal.v1.'+user.owner+'.device')||localStorage.getItem(key())!=='yes'||!('Notification' in window)||Notification.permission!=='granted')return
 const prefix='personal.v1.'+user.owner+'.'
 const read=(name:string)=>JSON.parse(localStorage.getItem(prefix+name)||'[]')
 const now=new Date()
 const settings:Settings={...defaults,...read('notices')[0]}
 if(silent(settings,now.toTimeString().slice(0,5)))return
 const time=now.toTimeString().slice(0,5)
 const delta=(+time.slice(0,2)*60 + +time.slice(3))-(+settings.am.slice(0,2)*60 + +settings.am.slice(3))
 if(settings.bills&&delta>=0&&delta<5){
  const date=now.toLocaleDateString('sv-SE'),end=new Date(now);end.setDate(end.getDate()+Math.max(0,Math.min(30,Number(settings.billDays)||0)))
  const until=end.toLocaleDateString('sv-SE')
  for(const bill of read('billReminders') as BillReminder[]){
   const id=prefix+'sent.bill.'+bill.id+'.'+bill.date
   if(bill.cents<=0||bill.date<date||bill.date>until||read('financePaid.'+bill.date.slice(0,7)+'-01').includes(bill.id)||localStorage.getItem(id)===date)continue
   await notify(bill.title+' · vence '+bill.date.split('-').reverse().join('/'),id,'/planejamento')
   localStorage.setItem(id,date)
  }
 }
 if(!settings.agenda)return
 const appointments=read('appointments') as Appointment[]
 const weekly=read('agenda') as Task[]
 const dates=[now,new Date(now.getTime()+86400000)].map(d=>d.toLocaleDateString('sv-SE'))
 for(const date of dates)for(const task of scheduled(weekly,appointments,date)){
 const start=new Date(date+'T'+task.time+':00')
 const due=start.getTime()-task.minutes*60000
 if(now.getTime()<due||now.getTime()>=due+5*60000||now.getTime()>start.getTime()+60000)continue
 const id=prefix+'sent.'+task.id
 const stamp=date+task.time
 if(read('done.'+date).includes(task.id)||localStorage.getItem(id)===stamp)continue
 await notify(task.time+' · '+task.title,id)
 localStorage.setItem(id,stamp)
 }
 }
 const tick=()=>void check().catch(()=>{})
 tick()
 const timer=setInterval(tick,10000)
 return ()=>clearInterval(timer)
 },[])
 return null
}
