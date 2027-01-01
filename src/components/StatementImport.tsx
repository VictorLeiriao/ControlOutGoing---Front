import {useState} from 'react'
import {BankRow,reconcile,statement} from '../services/statement'
import {Ledger,bankCandidates,methods,invoice,Adjustment,Card,Entry,cents} from '../services/planning'
import {Catalog,enqueue,pending,session} from '../services/expenseQueue'
import {money,useRows} from '../services/personal'
import {pretty,read} from '../services/pocket'

type Props={calendarRows:Entry[],paid:string[],changes:Adjustment[],cards:Card[],apply:(next:Adjustment[])=>boolean,month:string,ledger:Ledger,catalog:Catalog,incomeTypes:Catalog['categories']}
export default function StatementImport({month,ledger,catalog,incomeTypes,calendarRows,paid,changes,cards,apply}:Props){
 const [seen,save]=useRows<string>('financeImports.'+month+'-01')
 const [rows,set]=useState<BankRow[]>([])
 const [selected,select]=useState<string[]>([])
 const [account,choose]=useState('')
 const [category,classify]=useState('')
 const [income,bind]=useState('')
 const [method,changeMethod]=useState('')
 const [busy,wait]=useState(false)
 const [status,msg]=useState('')
 const owner=session()?.owner
 const [links,link]=useState<Record<string,string>>({})
 const card=cards.some(c=>c.id===+account)
 const candidates=bankCandidates(month,ledger,calendarRows,paid,changes,+account,cards)
 const reserved=changes.filter(a=>a.kind==='link').map(a=>a.target)
 const known=[...seen,...changes.flatMap(a=>a.ref?[a.ref]:[])]
 const review=account?reconcile(rows,candidates,known,reserved):[]
 const chosen=review.filter(d=>!d.blocked&&selected.includes(d.row.ref)&&(!card||d.row.cents<0)).map(d=>d.row)
 const decisions=review.flatMap(({row,options,exact})=>{
  const id=links[row.ref]??exact?.id
  const picked=options.find(e=>e.id===id&&!e.settled&&(!reserved.includes(e.id)||e.id.startsWith('card:')))
  return picked?[{row,picked}]:[]
 })
 const collisions=decisions.some(({picked})=>!picked.id.startsWith('card:')&&decisions.filter(x=>x.picked.id===picked.id).length>1)
 const exceeds=decisions.some(({picked})=>picked.id.startsWith('card:')&&decisions.filter(x=>x.picked.id===picked.id).reduce((sum,x)=>sum+Math.abs(x.row.cents),0)>picked.cents)
 function accept(){
  if(!decisions.length||collisions||exceeds||!confirm('Vincular '+decisions.length+' linhas existentes? A conciliação marca a baixa sem lançar o valor de novo. Compras do cartão não quitam a fatura.'))return
  const added=decisions.map(({row,picked}):Adjustment=>({id:crypto.randomUUID(),kind:'link',target:picked.id,cents:Math.abs(row.cents),ref:row.ref,date:row.date,memo:row.title.slice(0,90)}))
  if(apply([...changes,...added])){
   link({});msg(added.length+' linhas conciliadas. Nenhum lançamento criado.')
  }
 }
 const debit=chosen.some(r=>r.cents<0),credit=chosen.some(r=>r.cents>0)
 async function open(file:File){
  wait(true);set([]);select([]);link({});msg('')
  try{
   if(file.size>2_000_000)throw Error('Limite de 2 MB por arquivo.')
   const bytes=await file.arrayBuffer()
   const utf=new TextDecoder().decode(bytes)
   const all=statement(utf.includes('�')?new TextDecoder('windows-1252').decode(bytes):utf)
   const filtered=new Map(all.filter(r=>r.date.startsWith(month)).map(r=>[r.ref,r]))
   if(filtered.size>500)throw Error('Divida o extrato em lotes de até 500 registros.')
   set([...filtered.values()])
   msg(filtered.size+' linhas deste mês · '+(all.length-filtered.size)+' fora do mês ou repetidas no arquivo.')
  }catch(e){msg((e as Error).message)}
  finally{wait(false)}
 }
 async function submit(){
  if(!owner||!chosen.length||busy||!confirm('Adicionar '+chosen.length+' lançamentos à fila financeira? Confira os sinais, pagamentos de fatura e possíveis duplicatas.'))return
  wait(true)
  const done=[...seen]
  let count=0
  try{
   const queue=await pending(owner)
   if(JSON.stringify(read('financeImports.'+month+'-01'))!==JSON.stringify(seen)||JSON.stringify(read('financeReconciliation.'+month+'-01'))!==JSON.stringify(changes))throw Error('O histórico mudou. Reabra a importação.')
   if(JSON.stringify(done.concat(chosen.map(r=>r.ref))).length>199000)throw Error('Limite do histórico mensal atingido. Não foi possível importar.')

   for(const r of chosen){
    const amount=Math.abs(r.cents)/100
    if(queue.some(p=>p.data.date.slice(0,10)===r.date&&cents(p.data.value)===Math.abs(r.cents)&&
     (p.change?.kind||'expense')===(r.cents<0?'expense':'income')))throw Error('Há lançamentos semelhantes na fila. Confira a sincronização antes de continuar.')
    const common={date:r.date+'T00:00:00.000Z',value:amount,isRecurring:false}
    if(r.cents<0){
     const cat=catalog.categories.find(c=>c.id===+category)!
     const acc=catalog.accounts.find(c=>c.id===+account)!
     const source=cards.find(c=>c.id===acc.id)
     const paymentMethod=source?'card':method
     const dueDate=source?invoice(r.date,source).due:r.date
     await enqueue({owner,category:cat.name,account:acc.name,data:{...common,paymentMethod,dueDate,description:r.title,idDebited:acc.id,idCategory:cat.id,idSubCategory:null,installmentCount:1}})
    }else{
     const type=incomeTypes.find(t=>t.id===+income)!
     const data={...common,idIncome:type.id}
     await enqueue({owner,category:type.name,account:'',change:{kind:'income',action:'create',id:0,data},data})
    }
    count++;done.push(r.ref)
   }
   msg(count+' enviados à fila. Acompanhe a confirmação em Sincronização.')
  }catch(e){msg(count+' enviados à fila. '+(e as Error).message)}
  finally{
   if(count&&!save(done))msg('Dados enfileirados. Confira a fila antes de repetir, pois o histórico de importação não foi salvo.')
   select([]);wait(false)
  }
 }
 const picker=(label:string,options:Catalog['categories'],value:string,change:(v:string)=>void)=>
  <select className="input" aria-label={label} value={value} onChange={e=>change(e.target.value)}><option value="">{label}</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
 return <fieldset disabled={busy} className="space-y-3 text-sm">
  <p>Extrato OFX em reais ou CSV com Data, Descrição e Valor. Negativos são gastos e positivos são rendas. O arquivo é lido neste aparelho. Apenas o mês selecionado entra na revisão.</p>
  <input className="w-full" aria-label="Extrato" type="file" accept=".csv,.ofx" onChange={e=>{const f=e.target.files?.[0];if(f)void open(f);e.target.value=''}}/>
  <p role="status">{status}</p>
  {rows.length>0&&<>
   <label className="block">Origem do extrato
    {picker('Conta do extrato',catalog.accounts,account,v=>{choose(v);select([]);link({})})}</label>
   {account&&<>
   <p>Comparamos sinal, valor, data e descrição. Correspondências únicas já vêm marcadas. Revise as demais em até 3 dias. Rendas, aportes e previsões sem conta exigem atenção.</p>
   {card&&<p>Extrato do cartão · valores negativos são compras. Confira estornos e créditos em Cartões.</p>}
   <div className="rounded-xl bg-teal-50 text-teal-900 p-3 space-y-1">
    <b>{decisions.length} para conciliar · {review.filter(d=>!d.blocked&&(!card||d.row.cents<0)).length} sem correspondência</b>
    <p>As baixas não geram novos lançamentos. Verifique a conta e o saldo antes de confirmar.</p>
    {collisions&&<p role="alert">Duas linhas apontam para o mesmo lançamento. Escolha apenas uma.</p>}
    {exceeds&&<p role="alert">Os pagamentos selecionados ultrapassam o saldo em aberto da fatura.</p>}
    <button className="btn btn-primary p-3" disabled={collisions||exceeds||!decisions.length} onClick={accept}>Confirmar conciliação ({decisions.length})</button>
   </div>
   <p>Marque para importar apenas operações novas de uma mesma categoria. Linhas semelhantes ficam bloqueadas contra duplicação. Registre exceções à parte.</p>
   <div className="max-h-72 overflow-auto">{review.map(({row:r,options,exact,reason,blocked})=>{
    const skip=card&&r.cents>0
    return <div key={r.ref} className="py-3 border-b space-y-1">
     <label className="flex items-center gap-2">
      <input type="checkbox" aria-label={'Importar '+r.title} className="w-5 h-5 shrink-0" checked={!blocked&&!skip&&selected.includes(r.ref)} disabled={blocked||skip} onChange={e=>select(e.target.checked?[...selected,r.ref]:selected.filter(v=>v!==r.ref))}/>
      <span className="min-w-0 flex-1 break-words">{pretty(r.date)} · {r.title}</span>
      <strong>{money(r.cents)}</strong>
     </label>
     <span className={'block '+(exact?'text-teal-800':'text-amber-800')}>{skip?'Crédito no cartão · revisar':reason}</span>
     {options.length>0&&!skip&&<select aria-label={'Conciliar '+r.title} className="input max-w-full" value={links[r.ref]??exact?.id??''} onChange={e=>link({...links,[r.ref]:e.target.value})}>
      <option value="">Deixar sem vínculo</option>
      {options.map(o=><option key={o.id} disabled={o.settled||reserved.includes(o.id)&&!o.id.startsWith('card:')} value={o.id}>{pretty(o.date)} · {o.title} · {o.id} {o.settled?'· já baixado':reserved.includes(o.id)&&!o.id.startsWith('card:')?'· já vinculado':''}</option>)}
     </select>}
    </div>
   })}</div>
   {debit&&picker('Categoria',catalog.categories,category,classify)}
   {debit&&!card&&<label>Forma de pagamento · vencimento na data do extrato
    <select className="input" value={method} onChange={e=>changeMethod(e.target.value)}><option value="">Selecione</option>{Object.entries(methods).filter(([k])=>k!=='legacy'&&k!=='card').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
   {credit&&picker('Tipo de renda',incomeTypes,income,bind)}
   <button className="btn btn-primary p-3" disabled={!chosen.length||(debit&&(!account||!category||!card&&!method))||(credit&&!income)} onClick={submit}>Importar selecionados ({chosen.length})</button>
  </>}
  </>}
 </fieldset>
}

