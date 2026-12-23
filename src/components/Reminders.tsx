import { useEffect, useState } from 'react'
import { session } from '../services/expenseQueue'
import type { Task } from '../services/personal'

const key=()=> 'personal.v1.'+session()?.owner+'.alerts'
async function notify(body:string,tag:string){
 const worker=await navigator.serviceWorker.getRegistration()
 if(!worker?.active) throw Error()
 await worker.showNotification('Cronograma',{body,tag,icon:'/icon-192.png'})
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
 for(const task of read('agenda') as Task[]){
 const start=new Date(now.getTime()+task.minutes*60000)
 if(start.getDay()!==task.day||start.toTimeString().slice(0,5)!==task.time)continue
 const date=start.toLocaleDateString('sv-SE')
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
