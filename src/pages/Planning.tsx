import RecurringReview from '../components/RecurringReview'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {CalendarDays,ChevronRight,Wallet} from 'lucide-react'
import api from '../services/ApiService'
import {day,offset,pretty,read} from '../services/pocket'
import {money,useRows} from '../services/personal'
import {Catalog,pending,session} from '../services/expenseQueue'
import {Adjustment,Entry,methods,remaining,Bill,Card,Ledger,Plan,calendar,cents,invoice,lastDay,loadLedger,monthRows,part,planFor,plusMonth,totals} from '../services/planning'
import StatementImport from '../components/StatementImport'
import CashProjection from '../components/CashProjection'

const panel='bg-white border rounded-2xl p-4 space-y-3'
const btn='btn btn-primary px-4 py-3'
const sub='text-sm text-slate-600'
const label=(month:string)=>month.split('-').reverse().join('/')
const changesFor=(month:string)=>read<Adjustment>('financeReconciliation.'+month+'-01')
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
function useLedger(){
 const [ledger,set]=useState<Ledger>()
 const [failure,fail]=useState(false)
 const [waiting,count]=useState(0)
 const [revision,retry]=useState(0)
 useEffect(()=>{
  let active=true
  const owner=session()?.owner
  const refresh=()=>retry(n=>n+1)
  const queue=()=>{if(owner)void pending(owner).then(p=>{if(active)count(p.length)}).catch(()=>{})}
  queue()
  let timer:number|undefined
  const batch=()=>{clearTimeout(timer);timer=window.setTimeout(refresh,400)}
  const events=['refresh-ledger','expenses-synced','online']
  events.forEach(e=>window.addEventListener(e,batch))
  window.addEventListener('expenses-changed',queue)
  loadLedger().then(data=>{if(active&&session()?.owner===owner){set(data);fail(false)}}).catch(()=>{if(active){fail(true);set(undefined)}})
  return ()=>{active=false;clearTimeout(timer);events.forEach(e=>window.removeEventListener(e,batch));window.removeEventListener('expenses-changed',queue)}
 },[revision])
 return {ledger,waiting,status:failure?<button className="p-2 underline" onClick={()=>retry(n=>n+1)}>Sem histórico completo · Tentar novamente</button>:<p>Calculando…</p>}
}
function daily(ledger:Ledger,plan:Plan,bills:Bill[],date:string){
 const m=date.slice(0,7)
 const net=totals(calendar(m,plan,bills,ledger,changesFor(m))).net+plan.balance-plan.reserve
 const available=Math.max(0,Math.floor(net/(lastDay(m)-Number(date.slice(-2))+1)))
 const spent=sum(monthRows(ledger.expenses,m).filter(e=>e.date===date).map(e=>cents(e.value)))
 return {available,spent,net}
}
export function FinanceToday(){
 const {ledger,status,waiting}=useLedger()
 const today=day(),month=today.slice(0,7),end=offset(today,6)
 const plans=read<Plan>('financePlan'),bills=read<Bill>('financeBills')
 const plan=planFor(plans,month)
 if(!ledger)return <section className={panel}><Link to="/planejamento">Planejamento financeiro →</Link>{status}</section>
 const {available,spent,net}=daily(ledger,plan,bills,today)
 const due=[...new Set([month,end.slice(0,7)])].flatMap(m=>{
  const paid=read<string>('financePaid.'+m+'-01')
  const adj=changesFor(m)
  return calendar(m,planFor(plans,m),bills,ledger,adj).map(r=>({...r,cents:remaining(r,paid,adj)})).filter(r=>r.kind==='expense'&&r.date>=today&&r.date<=end&&r.cents>0)
 })
 return <section className={panel}>
  <Link to="/planejamento" className="flex items-center gap-2 font-semibold text-teal-900"><Wallet size={19}/>Planejamento financeiro<ChevronRight className="ml-auto" size={18}/></Link>
  <div className="grid grid-cols-2 gap-2">
   <div className="bg-slate-50 rounded-xl p-3 text-sm">Gastos de hoje<strong className="block text-lg">{money(spent)}</strong></div>
   <div className="bg-teal-50 rounded-xl p-3 text-sm">Por dia até o fim do mês<strong className="block text-lg">{money(available)}</strong></div>
  </div>
  <p className="text-sm">{due.length} contas sem baixa em 7 dias · {money(sum(due.map(r=>r.cents)))}</p>
  {due.slice(0,3).map(r=><p className="text-sm" key={r.date+r.id}>{pretty(r.date)} · {r.title} · {money(r.cents)}</p>)}
  <p className={sub}>{net<0?'Déficit previsto de '+money(-net)+'. ':''}Estimativa da sobra mensal por dia, incluindo rendas previstas, pela última consulta. {waiting>0&&waiting+' pendências fora do cálculo.'}</p>
 </section>
}

export default function Planning(){
 const [tab,setTab]=useState<'contas'|'baixas'|'cartoes'|'analise'>(()=>{const saved=sessionStorage.getItem('planning.tab');return saved==='baixas'||saved==='cartoes'||saved==='analise'?saved:'contas'})
 const requested=new URLSearchParams(location.search).get('mes')||''
 const [month,select]=useState(/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(requested)?requested:day().slice(0,7))
 const {ledger,waiting,status}=useLedger()
 const [catalog,load]=useState<Catalog>({categories:[],accounts:[]})
 const [incomeTypes,types]=useState<Catalog['categories']>([])
 useEffect(()=>{
  let active=true
  Promise.all([api.getExpenseCategories(),api.getDebited()]).then(([c,a])=>{if(active)load({categories:c.value,accounts:a.value})}).catch(()=>{})
  api.getIncomeTypes().then(r=>{if(active)types(r.value)}).catch(()=>{})
  return ()=>{active=false}
 },[])
 return <div className="max-w-3xl mx-auto space-y-4 pb-24">
  <div className="flex flex-wrap items-center gap-3 justify-between">
   <h1 className="font-bold text-2xl">Planejamento</h1>
   <input className="border p-2 rounded-xl bg-white" type="month" aria-label="Mês do plano" min="1900-01" max="2099-12" value={month} onChange={e=>{if(e.target.validity.valid&&e.target.value)select(e.target.value)}}/>
  </div>
  <p className={sub}>Última consulta dos lançamentos · {waiting} pendências fora das projeções. Os valores futuros dependem das entradas e saídas cadastradas.</p>
  <nav aria-label="Tarefas financeiras" className="grid grid-cols-4 gap-1 rounded-xl bg-white p-1 text-xs sm:text-sm">{([['contas','Próximas contas'],['baixas','Dar baixa'],['cartoes','Cartões'],['analise','Analisar']] as const).map(([key,title])=><button key={key} aria-pressed={tab===key} className={'rounded-lg px-1 py-3 '+(tab===key?'bg-teal-800 text-white':'text-slate-700')} onClick={()=>{setTab(key);sessionStorage.setItem('planning.tab',key)}}>{title}</button>)}</nav>
  {ledger?<Month key={month} {...{ledger,month,catalog,incomeTypes}} tab={tab}/>:status}
 </div>
}
type Props={ledger:Ledger,month:string,catalog:Catalog,incomeTypes:Catalog['categories'],tab:'contas'|'baixas'|'cartoes'|'analise'}
function Month({ledger,month,catalog,incomeTypes,tab}:Props){
 const [plans,save]=useRows<Plan>('financePlan')
 const [bills,store]=useRows<Bill>('financeBills')
 const [paid,pay]=useRows<string>('financePaid.'+month+'-01')
 const plan=planFor(plans,month)
 const update=(next:Partial<Plan>)=>save([...plans.filter(p=>p.month!==month),{...plan,...next}])
 const [changes,write]=useRows<Adjustment>('financeReconciliation.'+month+'-01')
 const rows=calendar(month,plan,bills,ledger,changes)
 function apply(next:Adjustment[]){
  if(JSON.stringify(next).length>198000){alert('Limite mensal de ajustes atingido. Nenhum vínculo aplicado.');return false}
  if(JSON.stringify(changesFor(month))!==JSON.stringify(changes)||JSON.stringify(read('financePaid.'+month+'-01'))!==JSON.stringify(paid)){
   alert('Há mudanças em outra tela. Atualize antes de continuar.');return false
  }
  const ids=new Set([...changes,...next].filter(a=>a.kind==='payment'||a.kind==='link').map(a=>a.target))
  const retained=paid.filter(id=>!ids.has(id))
  for(const row of calendar(month,plan,bills,ledger,next)){
   if(ids.has(row.id)&&remaining(row,[],next)===0)retained.push(row.id)
  }
  if(!write(next))return false
  if(JSON.stringify(retained)!==JSON.stringify(paid)&&!pay(retained)){
   write(changes);return false
  }
  return true
 }
 const groups=new Map<string,Entry[]>()
 for(const row of rows){
  const method=row.method?methods[row.method]:row.kind==='income'?'Rendas':row.kind==='investment'?'Aportes':row.id.startsWith('bill:')?'Previsões':methods.legacy
  const key=method+' · '+pretty(row.date)
  groups.set(key,[...groups.get(key)||[],row])
 }
 function linkedTo(row:Entry){
  return changes.some(a=>a.target===row.id&&(a.kind==='payment'||a.kind==='link'))
 }
 function settle(group:Entry[],done:boolean){
  const available=group.filter(r=>!linkedTo(r)&&r.cents>0)
  const clear=new Set(available.flatMap(r=>[r.id,...(r.items||[]).map(i=>'item:'+i.id)]))
  const next=paid.filter(v=>!clear.has(v))
  if(done)next.push(...available.map(r=>r.id))
  pay(next)
 }
 const {income,expense,investment,net}=totals(rows)
 const previous=plusMonth(month,-1)
 const prior=totals(calendar(previous,planFor(plans,previous),bills,ledger,changesFor(previous)))
 const purchases=monthRows(ledger.expenses,month)
 const balance=plan.balance+net-plan.reserve
 const outstanding=totals(rows.map(r=>({...r,cents:remaining(r,paid,changes)})))
 return <>
  <div className={tab==='analise'?'':'hidden'}><section className="bg-gradient-to-br from-slate-900 to-teal-900 text-white rounded-2xl p-5 space-y-3">
   <p>Saldo livre projetado · {label(month)}</p>
   <h2 className="text-3xl font-semibold">{money(balance)}</h2>
   <div className="grid grid-cols-2 gap-3 text-sm">
    {[['Entradas',income],['Contas e faturas',expense],['Aportes',investment],['Reserva extra',plan.reserve]].map(([name,v])=><p key={name}>{name}<strong className="block">{money(Number(v))}</strong></p>)}
   </div>
   <p className="text-sm">Variação das despesas sobre {label(previous)} · {money(expense-prior.expense)}</p>
   {month===day().slice(0,7)&&<p>Por dia até o fim do mês · {money(daily(ledger,plan,bills,day()).available)}</p>}
  </section>
  <details className={panel}>
   <summary className="font-semibold cursor-pointer">Saldo inicial e reserva</summary>
   <form className="space-y-3" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    update({balance:cents(Number(f.get('balance'))),reserve:cents(Number(f.get('reserve')))})
   }}>
    <label className="block">Saldo no início do mês (R$)<input name="balance" type="number" step=".01" required className="input" defaultValue={plan.balance/100}/></label>
    <label className="block">Reserva mensal adicional (R$)<input name="reserve" type="number" step=".01" min="0" required className="input" defaultValue={plan.reserve/100}/></label>
    <p className={sub}>A reserva é separada dos aportes lançados. Saldo inicial vale só neste mês. Reserva, cartões e orçamentos seguem até o próximo plano salvo.</p>
    <button className={btn}>Salvar plano</button>
   </form>
  </details>
  </div>{tab==='contas'&&<section className={panel}><h2 className="font-semibold">Próximas contas e entradas</h2><p className={sub}>Selecione Dar baixa para marcar pagamentos e conferir cada fatura.</p>{rows.filter(r=>remaining(r,paid,changes)>0).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,12).map(r=><div key={r.id} className="flex justify-between gap-3 border-t py-3 text-sm"><span>{pretty(r.date)} · {r.title}</span><b>{money(remaining(r,paid,changes))}</b></div>)}{!rows.some(r=>remaining(r,paid,changes)>0)&&<p>Sem valores pendentes neste mês.</p>}</section>}<div className={tab==='baixas'?'space-y-4':'hidden'}><section className={panel}>
   <h2 className="font-semibold flex gap-2 items-center"><CalendarDays size={18}/>Calendário financeiro</h2>
   <p className={sub}>Sem baixa · {money(outstanding.income)} a receber · {money(outstanding.expense+outstanding.investment)} a pagar ou aportar</p>
   <p className={sub}>Marque o que já foi pago ou recebido. A baixa organiza o calendário e não cria outro lançamento. O saldo projetado já considera o mês inteiro.</p>
   {!rows.length&&<p>Sem vencimentos neste mês.</p>}
   {[...groups].map(([label,group])=>{
    const collectible=group.filter(r=>r.cents>0&&!linkedTo(r))
    const complete=collectible.every(r=>remaining(r,paid,changes)===0)
    const amount=sum(group.map(r=>remaining(r,paid,changes)))
    return <section className="border rounded-xl p-3 space-y-2" key={label}>
     <div className="flex items-center justify-between flex-wrap gap-2">
      <div><h3 className="font-semibold">{label}</h3>
      <p className={sub}>Total {money(sum(group.map(r=>r.cents)))} · Em aberto {money(amount)}</p></div>
      {collectible.length>0&&<button className="btn btn-secondary p-2 text-sm" onClick={()=>{if(confirm((complete?'Reabrir':'Dar baixa em')+' todos os itens disponíveis de '+label+'?'))settle(group,!complete)}}>{complete?'Reabrir grupo':'Baixar grupo'}</button>}
     </div>
     {group.map(r=>{
    const bill=bills.find(b=>'bill:'+b.id===r.id)
    const due=remaining(r,paid,changes)
    const done=!due
    const linked=linkedTo(r)
    const matches=bill?rows.filter(other=>!other.id.startsWith('bill:')&&r.kind===other.kind&&r.cents===other.cents&&!changes.some(c=>c.kind==='replace'&&c.memo===other.id)):[]
    const source=r.kind==='income'&&r.id.startsWith('income:')?incomeTypes.find(t=>t.id===ledger.incomes.find(i=>'income:'+i.id===r.id)?.idIncome)?.name:undefined
    return <div key={r.id} className="border-t pt-3 space-y-1">
     <label className="flex gap-2 items-center text-sm">
      <input className="accent-teal-700 w-5 h-5 shrink-0" type="checkbox" checked={done} disabled={linked||!r.cents} onChange={()=>settle([r],!done)}/>
      <span className="min-w-0 flex-1 break-words"><b>{r.date.slice(-2)}</b> · {source||r.title}
       <small className={'block '+(!done&&r.date<day()?'text-amber-800':'text-slate-600')}>{done?(r.kind==='income'?'Recebida':'Pago'):r.date<day()?'Data passada, sem baixa':'Pendente'}{bill?' · Previsão':''}{linked?(done?' · Baixa registrada':' · Faltam '+money(due)):''}</small>
      </span>
      <b className={r.kind==='income'?'text-teal-800':'text-slate-800'}>{r.kind==='income'?'+':'−'} {money(r.cents)}</b>
     </label>
     {r.items&&<div className="ml-4 text-sm">
      {r.items.map(item=><label key={item.id} className="flex items-center gap-2 py-2">
       <input type="checkbox" disabled={linked} checked={done||paid.includes('item:'+item.id)} onChange={e=>{
        const selected=new Set(paid)
        if(done){selected.delete(r.id);r.items?.forEach(t=>selected.add('item:'+t.id))}
        if(e.target.checked)selected.add('item:'+item.id)
        else selected.delete('item:'+item.id)
        if(remaining(r,[...selected],changes)===0)settle([r],true)
        else pay([...selected])
       }}/>
       <span className="flex-1 break-words">{pretty(item.date)} · {item.title}</span>{money(item.cents)}
      </label>)}
     </div>}
     {r.details&&<details className="text-sm ml-7"><summary>Ver fatura</summary>{r.details.map((line,i)=><p className="py-1" key={i}>{line}</p>)}</details>}
     {matches.length>0&&!linked&&<label className="block text-sm">Substituir previsão neste mês por
      <select className="input" value="" onChange={e=>{
       const match=matches.find(m=>m.id===e.target.value)
       if(match&&confirm('Manter somente o lançamento real no calendário deste mês? A previsão dos outros meses fica intacta.'))apply([...changes,{id:crypto.randomUUID(),kind:'replace',target:r.id,memo:match.id,date:match.date,cents:r.cents}])
      }}><option value="">Escolha o lançamento do mesmo valor</option>{matches.map(m=><option key={m.id} value={m.id}>{pretty(m.date)} · {m.title} · {m.id}</option>)}</select>
     </label>}
     {bill&&!linked&&<button className="text-sm p-2 text-rose-700" onClick={()=>{if(confirm(bill.monthly?'Excluir toda a previsão mensal?':'Excluir previsão?'))store(bills.filter(b=>b.id!==bill.id))}}>Excluir previsão</button>}
    </div>
   })}
   </section>
   })}
   <details><summary className="text-teal-800 font-semibold cursor-pointer py-2">+ Prever conta ou renda</summary>
    <form className="space-y-2" onSubmit={e=>{
     e.preventDefault()
     const f=new FormData(e.currentTarget)
     const title=String(f.get('title')).trim()
     if(title&&store([...bills,{id:crypto.randomUUID(),title,date:String(f.get('date')),kind:f.get('kind')==='income'?'income':'expense',monthly:f.has('monthly'),cents:cents(Number(f.get('value')))}]))e.currentTarget.reset()
    }}>
     <p className={sub}>Use só para valores ainda não lançados. Ao registrar o valor real, vincule-o à previsão acima para evitar contagem dupla.</p>
     <select className="input" aria-label="Tipo de previsão" name="kind"><option value="expense">A pagar</option><option value="income">A receber</option></select>
     <input className="input" name="title" placeholder="Nome da conta" required maxLength={100}/>
     <input className="input" type="date" aria-label="Vencimento" name="date" min={month+'-01'} max={month+'-'+lastDay(month)} required/>
     <input className="input" type="number" name="value" min=".01" step=".01" required placeholder="Valor previsto (R$)"/>
     <label className="flex items-center gap-2"><input name="monthly" type="checkbox"/>Repetir mensalmente</label>
     <button className={btn}>Adicionar previsão</button>
    </form>
   </details>
  </section>
  </div><div className={tab==='analise'?'space-y-4':'hidden'}><section className={panel}>
   <h2 className="font-semibold">Orçamento por categoria</h2>
   <p className={sub}>Compras pela data de lançamento, inclusive cartões. O calendário usa o vencimento da fatura.</p>
   {plan.budgets.map(b=>{
    const used=sum(purchases.filter(t=>t.idCategory===b.id).map(t=>cents(t.value)))
    return <div key={b.id}>
     <div className="flex justify-between items-center"><b>{catalog.categories.find(c=>c.id===b.id)?.name||'Categoria '+b.id}</b>
      <button className="text-rose-700 p-2 text-sm" onClick={()=>update({budgets:plan.budgets.filter(x=>x.id!==b.id)})}>Remover limite</button></div>
     <progress className={'w-full h-2 '+(used>b.limit?'accent-red-700':'accent-teal-700')} value={used} max={b.limit}/>
     <p className={sub}>{money(used)} de {money(b.limit)} · {used>b.limit?'Excedido em ':'Restam '}{money(Math.abs(b.limit-used))}</p>
    </div>
   })}
   <form className="space-y-2" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget),id=Number(f.get('cat'))
    if(update({budgets:[...plan.budgets.filter(b=>b.id!==id),{id,limit:cents(Number(f.get('limit')))}]}))e.currentTarget.reset()
   }}>
    <select className="input" name="cat" aria-label="Categoria do orçamento" required><option value="">Categoria</option>{catalog.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <input className="input" name="limit" type="number" required min=".01" step=".01" placeholder="Limite mensal (R$)"/>
    <button className={btn}>Salvar limite</button>
   </form>
  </section>
  </div><div className={tab==='cartoes'?'space-y-4':'hidden'}><Cards {...{catalog,plan,ledger,update,paid,plans,changes,apply,rows}}/>
  {changes.length>0&&<details className={panel}>
   <summary className="font-semibold cursor-pointer">Conciliações e ajustes ({changes.length})</summary>
   {changes.map(a=><div key={a.id} className="border-t text-sm py-2 break-words">
    <strong>{{link:'Extrato',payment:'Pagamento',credit:'Estorno',fee:'Encargo',replace:'Previsão substituída'}[a.kind]} · {money(a.cents)}</strong>
    <p>{pretty(a.date)} · {a.memo} → {rows.find(r=>r.id===a.target)?.title||a.target}</p>
    <button className="p-2 text-rose-700" onClick={()=>{if(confirm('Desfazer este vínculo ou ajuste? Os lançamentos originais serão mantidos.'))apply(changes.filter(v=>v.id!==a.id))}}>Desfazer</button>
   </div>)}
  </details>}
  </div><div className={tab==='analise'?'space-y-4':'hidden'}><CashProjection ledger={ledger}/><Forecast {...{ledger,plans,month,bills}}/>
  <RecurringReview {...{ledger,month,bills,plan,rows,paid,changes}} save={reviews=>update({reviews})}/>
  </div><div className={tab==='baixas'?'space-y-4':'hidden'}><details className={panel}><summary className="font-semibold cursor-pointer">Conciliar e importar extrato OFX ou CSV</summary>
   <StatementImport {...{month,ledger,catalog,incomeTypes,changes,paid,apply}} cards={plan.cards} calendarRows={rows}/>
  </details>
 </div></>
}


function Cards({catalog,plan,ledger,update,paid,plans,changes,apply,rows}:{changes:Adjustment[],plans:Plan[],rows:Entry[],apply:(next:Adjustment[])=>boolean,catalog:Catalog,plan:Plan,ledger:Ledger,update:(next:Partial<Plan>)=>boolean,paid:string[]}){
 const [id,select]=useState(0)
 const selected=plan.cards.find(c=>c.id===id)
 const past=new Map<string,number>()
 if(plan.cards.length)for(let i=1;i<=12;i++){
  const m=plusMonth(plan.month,-i)
  const p=planFor(plans,m)
  if(!p.cards.length)continue
  const adjustments=changesFor(m)
  const done=read<string>('financePaid.'+m+'-01')
  for(const r of calendar(m,p,[],ledger,adjustments)){
   if(r.id.startsWith('card:'))past.set(r.id,(past.get(r.id)||0)+remaining(r,done,adjustments))
  }
 }
 return <section className={panel}>
  <h2 className="font-semibold">Cartões de crédito</h2>
  <p className={sub}>Vincule uma conta exclusiva para cada cartão. O dia de fechamento ainda entra na fatura. Se o vencimento for igual ou anterior ao fechamento, vence no mês seguinte. Dias inexistentes passam para o último dia do mês.</p>
  {plan.cards.map(c=>{
   const cycle=plusMonth(plan.month,c.due<=c.close?-1:0)
   const due=invoice(cycle+'-01',c)
   const target='card:'+c.id
   const row=rows.find(r=>r.id===target)
   const total=row?.cents||0
   const open=row?remaining(row,paid,changes):0
   const arrears=past.get(target)||0
   const future=sum(ledger.expenses.filter(t=>t.idDebited===c.id&&(t.paymentMethod==='card'&&t.dueDate?t.dueDate.slice(0,10):invoice(t.date,c).due)>due.due&&(!t.paymentMethod||t.paymentMethod==='card')&&plusMonth(t.date.slice(0,7),1-(t.installmentNumber||1))<=plan.month).map(t=>cents(t.value)))
   const used=open+future+arrears
   const history=changes.filter(a=>a.target===target)
   const paidAmount=sum(history.filter(a=>a.kind==='payment'||a.kind==='link').map(a=>a.cents))
   const manual=(paid.includes(target)||row?.items?.some(t=>paid.includes('item:'+t.id)))&&paidAmount===0
   return <div key={c.id} className="rounded-xl bg-slate-900 text-white p-4 space-y-2">
    <div className="flex justify-between gap-2"><strong>{c.name}</strong><span>{money(total)}</span></div>
    <p className="text-sm">Fecha {pretty(due.closing)} · Vence {pretty(due.due)}</p>
    <progress className="w-full h-2 accent-teal-400" max={c.limit} value={used}/>
    <p className="text-xs">Limite {money(c.limit)} · A pagar {money(open)} · Anteriores em aberto {money(arrears)} · Compras e parcelas seguintes {money(future)} · Margem estimada {money(c.limit-used)}</p>
    <p className="text-sm">{open?(due.due<day()?'Em atraso':due.closing<day()?'Fechada':'Aberta'):(total?'Quitada':'Sem saldo')} · Pago {money(manual?total:paidAmount)}</p>
    {paidAmount>total&&<p>Pagamento acima da fatura em {money(paidAmount-total)}. Confira o histórico.</p>}
    {row?.details&&<details className="text-sm"><summary>Compras e ajustes</summary>{row.details.map((line,i)=><p className="break-words py-1" key={i}>{line}</p>)}</details>}
    <details className="bg-white text-slate-900 p-3 rounded-xl text-sm">
     <summary className="font-semibold">Pagamento parcial, juros ou estorno</summary>
     {manual?<p>Desmarque a baixa manual no calendário para detalhar pagamentos.</p>:<form className="space-y-2 pt-3" onSubmit={e=>{
      e.preventDefault()
      const f=new FormData(e.currentTarget),kind=f.get('kind') as 'payment'|'fee'|'credit'
      const amount=cents(Number(f.get('amount')))
      if(kind==='payment'&&amount>open||kind==='credit'&&amount>open)return alert('O valor ultrapassa o saldo em aberto.')
      const memo=String(f.get('memo')).trim()||{payment:'Pagamento',fee:'Juros ou tarifa',credit:'Estorno'}[kind]
      if(apply([...changes,{id:crypto.randomUUID(),target,date:String(f.get('date')),kind,cents:amount,memo}]))e.currentTarget.reset()
     }}>
      <p>Ajustes desta fatura afetam o planejamento. Pagamentos reduzem a pendência sem criar outro gasto. Informe os encargos cobrados pelo banco.</p>
      <select className="input" name="kind" aria-label="Tipo de ajuste"><option value="payment">Pagamento</option><option value="fee">Juros ou tarifa</option><option value="credit">Estorno</option></select>
      <input className="input" aria-label="Data do ajuste" type="date" name="date" required defaultValue={day()}/>
      <input className="input" type="number" name="amount" placeholder="Valor do ajuste (R$)" required min=".01" max="999999999" step=".01"/>
      <input className="input" name="memo" placeholder="Observação" maxLength={80}/>
      <button className={btn}>Registrar ajuste</button>
     </form>}
    </details>
    <div className="flex gap-4"><button className="py-2" onClick={()=>select(c.id)}>Editar cartão</button>
     <button className="text-rose-200 py-2" onClick={()=>{if(confirm('Desvincular cartão? As compras voltam à data do lançamento.')&&update({cards:plan.cards.filter(x=>x.id!==c.id)}))select(0)}}>Desvincular</button>
    </div>
   </div>
  })}
  <p className={sub}>A margem estimada considera a fatura, compras e parcelas seguintes já lançadas e as últimas 12 faturas sem baixa desde o cadastro do cartão. Confira os encargos no banco. Não há cálculo automático de juros.</p>
  <form key={id} className="space-y-2" onSubmit={e=>{
   e.preventDefault()
   const f=new FormData(e.currentTarget)
   const account=catalog.accounts.find(a=>a.id===id)
   if(!account)return
   const card:Card={id,name:account.name,close:Number(f.get('close')),due:Number(f.get('due')),limit:cents(Number(f.get('limit')))}
   if(update({cards:[...plan.cards.filter(c=>c.id!==id),card]}))select(0)
  }}>
   <select className="input" aria-label="Conta do cartão" value={id||''} onChange={e=>select(+e.target.value)} required>
    <option value="">Conta do cartão</option>
    {catalog.accounts.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}
   </select>
   <div className="grid grid-cols-2 gap-2">
    <label>Dia de fechamento<input className="input" type="number" defaultValue={selected?.close} name="close" required min="1" max="31"/></label>
    <label>Dia de vencimento<input className="input" type="number" defaultValue={selected?.due} name="due" required min="1" max="31"/></label>
   </div>
   <input className="input" type="number" name="limit" defaultValue={selected&&selected.limit/100} min=".01" step=".01" required placeholder="Limite de crédito (R$)"/>
   <button className={btn}>Salvar cartão</button>
   <Link to="/debited" className="text-teal-800 block">Cadastrar conta →</Link>
  </form>
 </section>
}
function Forecast({plans,ledger,bills,month}:{plans:Plan[],ledger:Ledger,bills:Bill[],month:string}){
 const [amount,set]=useState('')
 const [count,choose]=useState('1')
 const [period,horizon]=useState(3)
 const [start,begin]=useState(0)
 const n=Number(count),value=cents(Number(amount))
 const valid=Number.isInteger(n)&&n>=1&&n<=60&&value>=n
 const length=valid?Math.max(period,n+start):period
 const forecast=Array.from({length},(_,i)=>{
  const m=plusMonth(month,i)
  const p=planFor(plans,m)
  const flow=totals(calendar(m,p,bills,ledger,changesFor(m)))
  return {m,flow,net:flow.net-p.reserve,part:valid&&i>=start?part(value,n,i-start):0}
 })
 const opening=planFor(plans,month).balance
 let normal=opening,simulated=opening
 return <section className={panel}>
  <h2 className="font-semibold">Projeção e simulador de compra</h2>
  <p className={sub}>O saldo inicial do mês escolhido é acumulado com rendas, contas, aportes e reservas. A compra simulada não cria lançamentos e usa o valor total informado, sem adicionar juros.</p>
  <div className="flex gap-2">{[3,6,12].map(i=><button key={i} aria-pressed={period===i} className={'rounded-xl px-3 py-2 text-sm '+(period===i?'bg-teal-800 text-white':'bg-slate-100')} onClick={()=>horizon(i)}>{i} meses</button>)}</div>
  <div className="grid grid-cols-2 gap-2">
   <label>Total (R$)<input className="input" type="number" step=".01" min="0" placeholder="0,00" value={amount} onChange={e=>set(e.target.value)}/></label>
   <label>Parcelas<input className="input" type="number" min="1" max="60" value={count} onChange={e=>choose(e.target.value)}/></label>
  </div>
  <label className="block">Primeira parcela<select className="input" value={start} onChange={e=>begin(+e.target.value)}>
   {Array.from({length:12},(_,i)=><option key={i} value={i}>{label(plusMonth(month,i))}</option>)}
  </select></label>
  {amount&&!valid&&<p>Use entre 1 e 60 parcelas de pelo menos um centavo.</p>}
  <div className="max-h-96 overflow-auto">
   {forecast.map(f=>{
    normal+=f.net;simulated+=f.net-f.part
    return <div key={f.m} className="border-t py-3 space-y-1 text-sm">
     <div className="flex justify-between"><b>{label(f.m)}</b><span>Saldo livre {money(normal)}</span></div>
     <p className={sub}>Entradas {money(f.flow.income)} · Contas {money(f.flow.expense)} · Aportes {money(f.flow.investment)}</p>
     {valid&&<p className={simulated<0?'text-rose-700':'text-teal-800'}>Parcela {money(f.part)} {f.flow.income>0?'('+Math.round(100*f.part/f.flow.income)+'% da renda)':''} · Com a compra {money(simulated)}</p>}
    </div>
   })}
  </div>
 </section>
}

