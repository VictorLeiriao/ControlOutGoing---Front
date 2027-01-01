import {scheduled,Appointment} from './schedule'
import { prefix,keys } from './diarySync'
import { money,Asset,Task } from './personal'
import type { Session } from '../pages/Training'
import type { Entry } from '../components/Diary'
import api from './ApiService'

export const day=(d=new Date())=>d.toLocaleDateString('sv-SE')
export const offset=(date:string,n:number)=>{
 const d=new Date(date+'T12:00:00')
 d.setDate(d.getDate()+n)
 return day(d)
}
export const pretty=(d:string)=>d.split('-').reverse().join('/')
export const read=<T,>(k:string):T[]=>JSON.parse(localStorage.getItem(prefix()+k)||'[]')
export const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim()
export function assets(date=day()){
 const rows=read<Asset>('assets').filter(a=>a.month<=date.slice(0,7))
 const month=rows.map(a=>a.month).sort().pop()
 return {month,total:rows.filter(r=>r.month===month).reduce((n,r)=>n+r.cents,0)}
}
export const sessions=(end=day())=>{
 const root=prefix()+'workout.'
 return keys().filter(k=>k.startsWith(root)&&k.slice(root.length)<=end).sort().reverse().flatMap(k=>{
  const date=k.slice(root.length)
  return read<Session>('workout.'+date).map(s=>({...s,date})).reverse()
 })
}
export function agenda(date=day()){
 const done=read<string>('done.'+date)
 return scheduled(read<Task>('agenda'),read<Appointment>('appointments'),date).sort((a,b)=>a.time.localeCompare(b.time)).map(t=>({...t,done:done.includes(t.id)}))
}
export function intake(date=day()){
 const food=read<Entry>('nutrition.'+date)
 const total=(i:number)=>food.reduce((s,r)=>s+(r.v[i]??0)*r.grams/100,0)
 return {kcal:total(0),protein:total(1),ml:food.filter(e=>e.name==='Água bebida').reduce((s,r)=>s+r.grams,0),logged:food.some(e=>e.name!=='Água bebida')}
}
type Row={date:string,value:number}
async function empty(error:{status?:number}){
 if(error.status===404)return {value:[]}
 throw error
}
export async function ledger(start:string,end:string){
 const months=[...new Set([start.slice(0,7),end.slice(0,7)])]
 const sum=(list:Row[])=>list.filter(r=>r.date.slice(0,10)>=start&&r.date.slice(0,10)<=end).reduce((s,r)=>s+Math.round(r.value*100),0)
 const [bills,earnings,invest]=await Promise.all([
  Promise.all(months.map(m=>api.getExpenses(m+'-01').catch(empty))),
  Promise.all(months.map(m=>api.getUserIncomes(m+'-01').catch(empty))),
  api.getInvestments().catch(empty).catch(()=>null)
 ])
 const expense=sum(bills.flatMap(b=>b.value)),income=sum(earnings.flatMap(b=>b.value))
 return {expense,income,balance:income-expense,invest:invest?sum(invest.value):null}
}
export function summary(end=day(),start=offset(end,-6)){
 const dates=Array.from({length:7},(_,i)=>offset(start,i)).filter(d=>d<=end)
 const entries=dates.map(intake), meals=entries.filter(v=>v.logged)
 const water=entries.reduce((s,v)=>s+v.ml,0)
 const tasks=dates.flatMap(agenda)
 const all=sessions(end)
 const week=all.filter(w=>w.date>=start)
 const max=new Map<string,number>()
 const records=new Set<string>()
 let volume=0
 for(const w of all.slice().reverse())for(const l of w.lifts||[]){
  const key=norm(l.name),best=Math.max(...l.sets.map(s=>+s.kg))
  if(w.date>=start){
   if(max.has(key)&&best>max.get(key)!)records.add(l.name)
   volume+=l.sets.reduce((s,r)=>s+(+r.reps)*(+r.kg),0)
  }
  max.set(key,Math.max(best,max.get(key)||0))
 }
 const measures=dates.map(d=>read<number>('weight.'+d))
 const track=(i:number,unit:string)=>{
  const values=measures.map(v=>v[i]).filter(Boolean)
  return values.length?[values[0],...(values.length>1?[values[values.length-1]]:[])].join(' → ')+' '+unit:'sem registro'
 }
 const goal=read<{goal:number}>('hydration')[0]?.goal
 const now=assets(end),before=assets(offset(start,-1))
 return [
  ['Rotina',tasks.filter(t=>t.done).length+' de '+tasks.length+' atividades da agenda atual concluídas'],
  ['Treinos',week.length+' treinos · '+week.reduce((s,w)=>s+w.minutes,0)+' min · '+volume.toLocaleString('pt-BR')+' kg de volume'+(records.size?'\nRecordes · '+[...records].join(', '):'')],
  ['Alimentação',meals.length?Math.round(meals.reduce((s,v)=>s+v.kcal,0)/meals.length)+' kcal e '+Math.round(meals.reduce((s,v)=>s+v.protein,0)/meals.length)+' g de proteína por dia registrado ('+meals.length+' dias)':'Sem refeições registradas'],
  ['Hidratação',water+' ml registrados'+(goal?' · meta atual atingida em '+entries.filter(e=>e.ml>=goal).length+' dias':'')],
  ['Medidas','Peso · '+track(0,'kg')+'\nCintura · '+track(1,'cm')],
  ['Patrimônio',now.month?money(now.total)+' em '+pretty(now.month)+(before.month&&before.month!==now.month?' · variação entre saldos mensais '+money(now.total-before.total):' · sem dois saldos mensais distintos no período'):'Sem saldo registrado']
 ]
}
export type Goal={id:string,title:string,kind:string,target:number,amount:number,deposit:number,unit:string,birthDate?:string}
export function progress(g:Goal){
 if(g.kind==='Compra')return g.amount
 if(g.kind==='Patrimônio')return assets().month?assets().total/100:null
 if(g.kind==='Treinos')return new Set(sessions().filter(w=>w.date>=offset(day(),-6)).map(w=>w.date)).size
 if(g.kind==='Água')return intake().ml
 if(g.kind==='Proteína')return Math.round(intake().protein)
 return g.amount
}
