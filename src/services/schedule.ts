import type {Task} from './personal'

export type Appointment=Omit<Task,'day'> & {date:string,sourceDate?:string,sourceId?:string,cancelled?:boolean}

export function scheduled(weekly:Task[],appointments:Appointment[],date:string):Task[]{
 const weekday=new Date(date+'T12:00:00').getDay()
 const moved=new Set(appointments.filter(a=>a.sourceDate===date).map(a=>a.sourceId))
 const recurring=weekly.filter(task=>task.day===weekday&&!moved.has(task.id))
 const once=appointments.filter(a=>a.date===date&&!a.cancelled).map(a=>({...a,day:weekday}))
 return [...recurring,...once].sort((a,b)=>a.time.localeCompare(b.time))
}

export function moveTask(rows:Appointment[],task:Task,sourceDate:string,date:string,time:string){
 const current=rows.find(a=>a.id===task.id)
 const item:Appointment=current?{...current,date,time}:{
   id:crypto.randomUUID(),sourceId:task.id,sourceDate,date,time,title:task.title,minutes:task.minutes
 }
 return [...rows.filter(a=>a.id!==task.id),item]
}
