import {expenseQuality,QualityExpense} from '../services/expenseQuality'

export default function ExpenseQuality({entries}:{entries:QualityExpense[]}){
 const findings=expenseQuality(entries)
 if(!entries.length)return null
 return <details className="card p-4" aria-label="Revisão dos lançamentos">
  <summary className="cursor-pointer font-semibold">Revisão dos lançamentos · {findings.length} {findings.length===1?'sinal':'sinais'}</summary>
  <p className="mt-2 text-sm text-gray-600">Analisa somente os gastos carregados deste mês. Os sinais são sugestões para conferência; nenhum registro é alterado automaticamente.</p>
  {findings.length===0?<p className="mt-2 text-sm">Nenhum sinal encontrado neste mês.</p>:<ul className="mt-3 space-y-2 text-sm">{findings.map((finding,index)=><li key={`${finding.id}-${finding.kind}-${index}`} className="rounded-lg border p-2 flex items-start justify-between gap-2"><span>{finding.message}</span><button className="text-teal-800 underline shrink-0" type="button" onClick={()=>{const row=document.getElementById(`expense-${finding.id}`);row?.scrollIntoView({block:'center',behavior:'smooth'});row?.focus()}}>Ver gasto #{finding.id}</button></li>)}</ul>}
 </details>
}
