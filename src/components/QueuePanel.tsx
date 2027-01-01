import { useEffect, useState } from 'react'
import {archive,commitVersion} from '../services/diarySync'
import { discard, Kind, Pending, pending, session } from '../services/expenseQueue'
import { ScheduleBadge } from './Schedule'

export default function QueuePanel({ kind, refresh }: { kind: Kind, refresh?: () => void }) {
  const [rows, setRows] = useState<Pending[]>([])
  const [error, setError] = useState(false)
  const owner = session()?.owner
  useEffect(() => {
    if (!owner) return
    let active = true
    const load = () => pending(owner).then(data => {
      if (active) setRows(data.filter(item => (item.change?.kind ?? 'expense') === kind))
    }).catch(() => setError(true))
    const synced = () => { void load(); refresh?.() }
    void load()
    window.addEventListener('expenses-changed', load)
    window.addEventListener('expenses-synced', synced)
    window.addEventListener('refresh-ledger', synced)
    return () => {
      active = false
      window.removeEventListener('expenses-changed', load)
      window.removeEventListener('expenses-synced', synced)
      window.removeEventListener('refresh-ledger', synced)
    }
  }, [kind, owner, refresh])
  if (error) return <p role="alert">Não foi possível acessar a fila local.</p>
  if (!rows.length) return null
  return <section className="card p-4 space-y-3 border-amber-200">
    <h2 className="font-semibold">Pendentes ({rows.length})</h2>
    {rows.map(row => <div key={row.key} className="border-t pt-3">
      <p className="text-xs text-amber-800 font-medium">{row.change?.action === 'delete' ? 'Exclusão' :
        row.change?.action === 'update' ? 'Edição' : 'Novo lançamento'} · {row.data.date.slice(0,10).split('-').reverse().join('/')}</p>
      <div className="flex justify-between gap-2">
        <strong>{row.data.description || row.category}<ScheduleBadge entry={row.data} /></strong>
        <span>{row.data.value.toLocaleString('pt-BR', {style:'currency',currency:'BRL'})}</span>
      </div>
      {row.account && <p className="text-sm">{row.category} · {row.account}</p>}
      {row.rejected && <div className="text-red-700 text-sm">
        {row.conflict ? 'O registro mudou no servidor. Confira a versão atual antes de refazer a operação.' :
          'O servidor recusou a alteração. Confira os dados e refaça a operação.'}
        <button className="btn underline p-2" onClick={() => {
          if(owner!==session()?.owner)return
          const key=archive('finance.'+kind,JSON.stringify([row]),'financial',0,row.key as ReturnType<typeof crypto.randomUUID>)
          void commitVersion(key).then(()=>discard(row)).catch(()=>setError(true))
        }}>Arquivar sem apagar</button>
      </div>}
    </div>)}
    <p className="text-xs text-gray-600">A lista abaixo mostra a última versão recebida do servidor.</p>
  </section>
}
