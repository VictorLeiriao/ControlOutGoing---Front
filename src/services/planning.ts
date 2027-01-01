import api, { Expense, UserIncome, Investment } from './ApiService'

export type Card = {id:number,name:string,close:number,due:number,limit:number}
export type Plan = {reviews?:Record<string,string>,month:string,balance:number,reserve:number,budgets:{id:number,limit:number}[],cards:Card[]}
export type Bill = {id:string,title:string,date:string,cents:number,kind:'expense'|'income',monthly:boolean}
export type Ledger = {expenses:Expense[],incomes:UserIncome[],investments:Investment[]}
export type Adjustment={
 id:string,kind:'payment'|'fee'|'credit'|'link'|'replace',target:string,
 cents:number,date:string,memo:string,ref?:string
}
export type Entry = Omit<Bill,'monthly'|'kind'> & {kind:Bill['kind']|'investment',details?:string[],method?:string,items?:{id:string,title:string,cents:number,date:string}[]}
export const cents = (value:number)=>Math.round(value*100)
export const plusMonth=(month:string,n:number)=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5,7)-1+n,1)).toISOString().slice(0,7)
export const lastDay=(month:string)=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5,7),0)).getUTCDate()
const at=(month:string,d:number)=>month+'-'+String(Math.min(lastDay(month),d)).padStart(2,'0')
export function monthRows<T extends {date:string,isRecurring?:boolean,startDate?:string,monthly?:boolean}>(rows:T[],month:string){
 return rows.flatMap(row=>{
  const date=(row.startDate||row.date).slice(0,10)
  if(month===date.slice(0,7))return [{...row,date}]
  if(month>date.slice(0,7)&&(row.isRecurring||row.monthly))return [{...row,date:at(month,+date.slice(8))}]
  return []
 })
}
export function planFor(plans:Plan[],month:string):Plan{
 const previous=plans.filter(p=>p.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0]
 return {month,reviews:previous?.reviews,balance:previous?.month===month?previous.balance:0,reserve:previous?.reserve||0,budgets:previous?.budgets||[],cards:previous?.cards||[]}
}
export async function loadLedger():Promise<Ledger>{
 const [expenses,incomes,investments]=await Promise.all([api.getExpenses(),api.getUserIncomes(),api.getInvestments()])
 return {expenses:expenses.value,incomes:incomes.value,investments:investments.value}
}
export function invoice(date:string,card:Card){
 const purchase=date.slice(0,7)
 const closing=plusMonth(purchase,date.slice(0,10)>at(purchase,card.close)?1:0)
 const due=plusMonth(closing,card.due<=card.close?1:0)
 return {closing:at(closing,card.close),due:at(due,card.due)}
}
export const methods:Record<string,string>={card:'Cartão de crédito',boleto:'Boleto',pix:'Pix',other:'Outros',legacy:'Sem forma definida'}
export function dueOn(e:{dueDate?:string|null,date:string,startDate?:string,isRecurring?:boolean}){
 const date=e.dueDate?.slice(0,10)
 if(!date)return e.date.slice(0,10)
 if(!e.isRecurring||!e.startDate)return date
 const m=e.date.slice(0,7),start=e.startDate.slice(0,7)
 const n=(+m.slice(0,4)-(+start.slice(0,4)))*12+(+m.slice(-2)-(+start.slice(-2)))
 return at(plusMonth(date.slice(0,7),n),+date.slice(-2))
}
export function calendar(month:string,plan:Plan,bills:Bill[],ledger:Ledger,adjustments:Adjustment[]=[]):Entry[]{
 const lines:Entry[]=monthRows(bills,month).map(b=>({...b,id:'bill:'+b.id}))
 for(const t of monthRows(ledger.incomes,month))lines.push({id:'income:'+t.id,title:'Renda',date:t.date,cents:cents(t.value),kind:'income'})
 for(const t of monthRows(ledger.investments,month))lines.push({id:'investment:'+t.id,title:t.description||'Aporte',date:t.date,cents:cents(t.value),kind:'investment'})
 const invoices=new Map<number,Entry>()
 const addPurchase=(card:Card,t:Ledger['expenses'][number],due:string,closing:string)=>{
  const current=invoices.get(card.id)||{id:'card:'+card.id,title:'Fatura · '+card.name,date:due,cents:0,kind:'expense' as const,method:'card',items:[],details:['Fechamento '+closing.split('-').reverse().join('/')]}
  current.cents+=cents(t.value)
  current.items!.push({id:'expense:'+t.id,title:t.description,date:t.date,cents:cents(t.value)})
  current.details!.push(t.date.slice(8,10)+'/'+t.date.slice(5,7)+' · '+t.description+' · '+t.value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))
  invoices.set(card.id,current)
 }
 for(const e of ledger.expenses){
  if(!e.dueDate||!e.paymentMethod)continue
  const first=e.dueDate.slice(0,10),start=first.slice(0,7)
  if(start!==month&&(!e.isRecurring||start>month))continue
  const n=(+month.slice(0,4)-(+start.slice(0,4)))*12+(+month.slice(-2)-(+start.slice(-2)))
  const base=(e.startDate||e.date).slice(0,10)
  const date=at(plusMonth(base.slice(0,7),n),+base.slice(-2))
  const due=at(month,+first.slice(-2))
  const card=e.paymentMethod==='card'&&plan.cards.find(c=>c.id===e.idDebited)
  if(card&&due===at(month,card.due)){
   addPurchase(card,{...e,date},due,at(plusMonth(month,card.due<=card.close?-1:0),card.close))
  }else lines.push({id:'expense:'+e.id,title:e.description,method:e.paymentMethod,date:due,cents:cents(e.value),kind:'expense'})
 }
 for(const offset of (plan.cards.length?[-2,-1,0]:[0])){
  for(const t of monthRows(ledger.expenses,plusMonth(month,offset))){
   if(t.paymentMethod&&t.dueDate)continue
   const card=plan.cards.find(c=>c.id===t.idDebited)
   if(!card){
    if(offset===0)lines.push({id:'expense:'+t.id,title:t.description,date:t.date,cents:cents(t.value),kind:'expense'})
    continue
   }
   const {due,closing}=invoice(t.date,card)
   if(!due.startsWith(month))continue
   addPurchase(card,t,due,closing)
  }
 }
 for(const card of plan.cards){
  const target='card:'+card.id
  const changes=adjustments.filter(a=>a.target===target)
  if(!changes.length)continue
  const cycle=plusMonth(month,card.due<=card.close?-1:0)
  const {due}=invoice(cycle+'-01',card)
  const row=invoices.get(card.id)||{id:target,title:'Fatura · '+card.name,date:due,cents:0,kind:'expense' as const,method:'card',details:[] as string[]}
  for(const item of changes){
   if(item.kind==='fee'||item.kind==='credit'){
    const value=item.cents*(item.kind==='credit'?-1:1)
    row.cents+=value
    row.details!.push(item.memo+' · '+(value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))
   }
  }
  // A credit exceeding purchases is not cash income. Keep excess visible in the invoice.
  row.cents=Math.max(0,row.cents)
  invoices.set(card.id,row)
 }
 const all=lines.concat([...invoices.values()])
 const replaced=new Set(adjustments.filter(a=>a.kind==='replace'&&all.some(t=>t.id===a.memo&&t.cents===a.cents)&&lines.some(t=>t.id===a.target&&t.cents===a.cents)).map(a=>a.target))
 return all.filter(r=>!replaced.has(r.id)).sort((a,b)=>a.date.localeCompare(b.date))
}
export function totals(rows:Entry[]){
 const sum=(kind:Entry['kind'])=>rows.filter(r=>r.kind===kind).reduce((s,r)=>s+r.cents,0)
 const income=sum('income'),expense=sum('expense'),investment=sum('investment')
 return {income,expense,investment,net:income-expense-investment}
}
export type ProjectionPoint={days:number,end:string,realized:number,forecast:number,scenario:number,balance:number}
// A scenario changes only the displayed forecast; it never creates ledger entries.
export function projectCashFlow(start:string,opening:number,plans:Plan[],bills:Bill[],ledger:Ledger,adjustments:(month:string)=>Adjustment[],monthlyIncomeDelta=0,monthlyExpenseDelta=0):ProjectionPoint[]{
 const today=new Date(start+'T12:00:00Z')
 const horizon=[30,90,365]
 return horizon.map(days=>{
  const endDate=new Date(today);endDate.setUTCDate(endDate.getUTCDate()+days)
  const end=endDate.toISOString().slice(0,10)
  let month=start.slice(0,7),realized=0,forecast=0,scenario=0
  while(month<=end.slice(0,7)){
   const rows=calendar(month,planFor(plans,month),bills,ledger,adjustments(month))
   for(const row of rows){
    if(row.date<start.slice(0,7)+'-01'||row.date>end)continue
    const signed=row.kind==='income'?row.cents:-row.cents
    if(row.date<=start)realized+=signed
    else forecast+=signed
   }
   const monthStart=month+'-01'
   const monthEnd=month+'-'+String(lastDay(month)).padStart(2,'0')
   const tomorrow=new Date(today);tomorrow.setUTCDate(tomorrow.getUTCDate()+1)
   const future=tomorrow.toISOString().slice(0,10)
   const first=monthStart<future?future:monthStart
   const last=monthEnd>end?end:monthEnd
   const fraction=first>last?0:(Date.parse(last+'T12:00:00Z')-Date.parse(first+'T12:00:00Z')+86400000)/(86400000*lastDay(month))
   scenario+=Math.round((monthlyIncomeDelta-monthlyExpenseDelta)*fraction)
   month=plusMonth(month,1)
  }
  return {days,end,realized,forecast,scenario,balance:opening+realized+forecast+scenario}
 })
}
export const part=(total:number,count:number,i:number)=>i>=count?0:Math.floor(total/count)+(i<total%count?1:0)
export function subscriptions(ledger:Ledger,month:string){
 const byName=new Map<string,Set<string>>()
 const result=new Map<string,Expense>()
 for(const offset of [-2,-1,0]){
  const m=plusMonth(month,offset)
  for(const e of monthRows(ledger.expenses,m)){
   if((e.installmentCount||1)>1)continue
   const key=e.description.toLowerCase().trim()+'|'+e.idDebited
   const months=byName.get(key)||new Set<string>()
   months.add(m)
   byName.set(key,months)
   if(e.isRecurring||months.size===3)result.set(key,e)
  }
 }
 return [...result.values()]
}


export function remaining(row:Entry,paid:string[],changes:Adjustment[]){
 const list=changes.filter(a=>a.target===row.id&&(a.kind==='payment'||a.kind==='link'))
 if(!list.length)return paid.includes(row.id)?0:Math.max(0,row.cents-(row.items||[]).filter(t=>paid.includes('item:'+t.id)).reduce((s,t)=>s+t.cents,0))
 return Math.max(0,row.cents-list.reduce((v,a)=>v+a.cents,0))
}

export function bankCandidates(month:string,ledger:Ledger,rows:Entry[],paid:string[],changes:Adjustment[],account:number,cards:Card[]){
 const purchases=monthRows(ledger.expenses,month)
 const separate=cards.some(c=>c.id===account)
 const lines=rows.filter(r=>{
  if(r.id.startsWith('expense:'))return ledger.expenses.some(e=>e.idDebited===account&&'expense:'+e.id===r.id)
  return !separate
 }).map(r=>({...r,cents:remaining(r,paid,changes)||r.cents,settled:remaining(r,paid,changes)===0}))
 if(separate)for(const e of purchases.filter(e=>e.idDebited===account)){
  lines.push({id:'purchase:'+e.id,title:e.description,kind:'expense',cents:cents(e.value),date:e.date,settled:false})
 }
 return lines
}
