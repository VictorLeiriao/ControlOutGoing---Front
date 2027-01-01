import {day,intake,read} from './pocket'

type Rule={source:'Manual'|'Treino'|'Água'|'Proteína'|'Agenda',target:number,weekdays?:number[]}
export type Habit=Rule & {id:string,title:string,start:string,history?:(Rule & {until:string})[]}
export const weekdays=[1,2,3,4,5,6,0]

function rule(h:Habit,date:string){
 return h.history?.find(item=>date<item.until)??h
}
export function scheduled(h:Habit,date=day()){
 return date>=h.start&&(rule(h,date).weekdays??weekdays).includes(new Date(date+'T12:00:00').getDay())
}
export function completed(h:Habit,date=day()){
 if(!scheduled(h,date))return false
 const {source,target}=rule(h,date)
 switch(source){
  case 'Treino':return read('workout.'+date).length>0
  case 'Água':return intake(date).ml>=target
  case 'Proteína':return intake(date).protein>=target
  case 'Agenda':return read('done.'+date).length>=target
  default:return read<string>('habitLog.'+date).includes(h.id)
 }
}

export function habitStats(h:Habit,today:string,month:string){
 let streak=0,best=0,total=0,count=0
 const cursor=new Date(h.start+'T12:00:00')
 const until=new Date(today+'T12:00:00')
 const marked=new Set<string>()
 while(cursor<=until){
  const d=[cursor.getFullYear(),String(cursor.getMonth()+1).padStart(2,'0'),String(cursor.getDate()).padStart(2,'0')].join('-')
  if(scheduled(h,d)){
   const ok=completed(h,d)
   if(ok){marked.add(d);best=Math.max(best,++streak)}
   else if(d!==today)streak=0
   if(d.startsWith(month)){total++;if(ok)count++}
  }
  cursor.setDate(cursor.getDate()+1)
 }
 return {streak,best,total,count,marked}
}
