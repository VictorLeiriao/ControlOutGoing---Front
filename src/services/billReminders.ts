import {calendar,remaining,planFor,loadLedger, type Plan,type Bill,type Adjustment,type Ledger} from './planning'
import {prefix,saveDocument,upload} from './diarySync'
import {session} from './expenseQueue'
export type BillReminder={id:string,date:string,title:string,cents:number}
export function projectBills(today:string,plans:Plan[],bills:Bill[],ledger:Ledger,read:<T>(name:string)=>T[]):BillReminder[]{
 const end=new Date(today+'T12:00:00');end.setDate(end.getDate()+32)
 const until=end.toLocaleDateString('sv-SE')
 const months=new Set<string>()
 for(let d=new Date(today+'T12:00:00');d<=end;d.setDate(d.getDate()+1))months.add(d.toLocaleDateString('sv-SE').slice(0,7))
 return [...months].flatMap(month=>{
  const changes=read<Adjustment>('financeReconciliation.'+month+'-01'),paid=read<string>('financePaid.'+month+'-01')
  return calendar(month,planFor(plans,month),bills,ledger,changes).filter(r=>r.kind==='expense'&&r.date>=today&&r.date<=until).map(r=>({id:r.id,date:r.date,title:r.title,cents:remaining(r,paid,changes)})).filter(r=>r.cents>0)
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
}
export async function refreshBillReminders(){
 const root=prefix(),owner=session()?.owner
 if(!owner)return
 const read=<T,>(name:string):T[]=>JSON.parse(localStorage.getItem(root+name)||'[]')
 const settings=read<{bills?:boolean}>('notices')[0]
 if(!settings?.bills&&!localStorage.getItem(root+'billReminders'))return
 const ledger=await loadLedger()
 if(prefix()!==root)return
 const rows=projectBills(new Date().toLocaleDateString('sv-SE'),read<Plan>('financePlan'),read<Bill>('financeBills'),ledger,read)
 saveDocument(root+'billReminders',JSON.stringify(rows))
 await upload(root+'billReminders')
}
