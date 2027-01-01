import {Link} from 'react-router-dom'
import {money} from '../services/personal'
import {subscriptions,cents,methods,remaining,monthRows,type Ledger,type Bill,type Plan,type Entry,type Adjustment} from '../services/planning'
export default function RecurringReview({ledger,month,bills,plan,rows,paid,changes,save}:{ledger:Ledger,month:string,bills:Bill[],plan:Plan,rows:Entry[],paid:string[],changes:Adjustment[],save:(reviews:Record<string,string>)=>unknown}){
 const candidates=[...subscriptions(ledger,month).map(e=>({id:'expense:'+e.id,title:e.description,cents:cents(e.value),confirmed:!!e.isRecurring,method:e.paymentMethod?methods[e.paymentMethod]:'Sem forma definida',missing:!e.dueDate&&!(e.paymentMethod==='card'&&plan.cards.some(c=>c.id===e.idDebited))})),...monthRows(bills,month).filter(b=>b.monthly&&b.kind==='expense').map(b=>({id:'bill:'+b.id,title:b.title,cents:b.cents,confirmed:true,method:'Conta planejada',missing:false}))]
 const total=candidates.filter(c=>c.confirmed).reduce((s,c)=>s+c.cents,0)
 const prior=ledger.expenses.filter(e=>e.date?.slice(0,7)<month).sort((a,b)=>b.date.localeCompare(a.date))
 return <section className="bg-white border rounded-2xl p-4 space-y-3"><h2 className="font-semibold">Revisão de assinaturas e contas recorrentes</h2>
 <p className="text-sm">Compromissos cadastrados no mês · {money(total)}. Projeção de 12 meses · {money(total*12)}, mantendo os valores atuais.</p>
 <p className="text-sm text-slate-600">Repetições em três meses são sugestões para conferir. Uma intenção de cancelamento fica registrada nesta revisão. Confirme o cancelamento com o fornecedor e atualize os lançamentos futuros quando necessário. O histórico e as cobranças continuam preservados.</p>
 {candidates.map(c=>{
 const old=c.id.startsWith('expense:')?prior.find(e=>e.description.trim().toLocaleLowerCase()===c.title.trim().toLocaleLowerCase()):undefined
 const increase=old&&c.cents-cents(old.value)>0?c.cents-cents(old.value):0
 const row=rows.find(r=>r.id===c.id||r.items?.some(i=>i.id===c.id))
 const settled=row&&(remaining(row,paid,changes)===0||paid.includes('item:'+c.id))
 const partial=row&&remaining(row,paid,changes)>0&&remaining(row,paid,changes)<row.cents
 return <article className="border-t pt-3 space-y-2" key={c.id}>
 <div className="flex justify-between gap-2"><b>{c.title}</b><span>{money(c.cents)}</span></div>
 <p className="text-sm">{c.confirmed?'Recorrência cadastrada':'Possível assinatura'} · {c.method}</p>
 {increase>0&&<p className="text-sm text-amber-800">Preço acima do último lançamento anterior · +{money(increase)}. Confira se houve reajuste ou mudança de plano.</p>}
 <p className="text-sm">{c.missing?'Vencimento precisa ser informado':row?'Vencimento no mês · '+row.date.split('-').reverse().join('/'):'Sem cobrança prevista neste mês'}{row&&' · '+(settled?'Quitada':partial?'Pagamento parcial da conta ou fatura':'Pendente')}</p>
 <label className="block text-sm">Decisão para {c.title}<select className="input block w-full" value={plan.reviews?.[c.id]||'review'} onChange={e=>save({...plan.reviews,[c.id]:e.target.value})}><option value="review">Revisar</option><option value="keep">Manter</option><option value="cancel">Pretendo cancelar</option></select></label>
 </article>})}
 {!candidates.length&&<p>Nenhuma recorrência encontrada neste mês.</p>}
 <Link className="block text-teal-800" to="/expenses">Revisar lançamentos →</Link>
 </section>
}
