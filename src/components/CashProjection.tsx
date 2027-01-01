import {useMemo,useState} from 'react'
import {day,read} from '../services/pocket'
import {money} from '../services/personal'
import {Adjustment,Bill,Ledger,Plan,cents,planFor,projectCashFlow} from '../services/planning'

export default function CashProjection({ledger}: {ledger:Ledger}){
 const [income,setIncome]=useState(0)
 const [expense,setExpense]=useState(0)
 const today=day()
 const plans=read<Plan>('financePlan')
 const bills=read<Bill>('financeBills')
 const opening=planFor(plans,today.slice(0,7)).balance
 const points=useMemo(()=>projectCashFlow(today,opening,plans,bills,ledger,m=>read<Adjustment>('financeReconciliation.'+m+'-01'),cents(income),cents(expense)),[today,opening,plans,bills,ledger,income,expense])
 return <section className="bg-white border rounded-2xl p-4 space-y-4">
  <div><h2 className="font-semibold">Projeção de caixa</h2><p className="text-sm text-slate-600">A partir do saldo inicial deste mês. Realizado usa lançamentos até hoje; previsto usa datas futuras cadastradas. O cenário é apenas uma hipótese.</p></div>
  <div className="grid sm:grid-cols-2 gap-3">
   <label className="text-sm">Renda mensal adicional no cenário (R$)<input className="input" type="number" min="0" step="0.01" value={income} onChange={e=>setIncome(Math.max(0,Number(e.target.value)||0))}/></label>
   <label className="text-sm">Despesa mensal adicional no cenário (R$)<input className="input" type="number" min="0" step="0.01" value={expense} onChange={e=>setExpense(Math.max(0,Number(e.target.value)||0))}/></label>
  </div>
  <div className="grid gap-3 sm:grid-cols-3">{points.map(point=><div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1" key={point.days}>
   <h3 className="font-semibold">{point.days} dias · {point.end.split('-').reverse().join('/')}</h3>
   <p>Realizado: {money(point.realized)}</p><p>Previsto: {money(point.forecast)}</p><p>Hipótese: {money(point.scenario)}</p>
   <p className="border-t pt-2 font-bold">Saldo estimado: {money(point.balance)}</p>
  </div>)}</div>
  <p className="text-xs text-slate-600">A projeção soma valores nominais e não inclui rendimento, inflação nem movimentações ainda não cadastradas. Nenhuma hipótese altera seus lançamentos.</p>
 </section>
}
