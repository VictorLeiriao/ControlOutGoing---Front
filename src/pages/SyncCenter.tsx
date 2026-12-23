import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Activity } from 'lucide-react'
import api, { ApiError } from '../services/ApiService'
import { isReachable } from '../services/localData'
import { Pending, Receipt, pending, receipts, restoreRows, session } from '../services/expenseQueue'
import { exportQueue, importQueue } from '../services/portableQueue'

const kinds = {expense:'Gastos', income:'Rendas', investment:'Investimentos'}
const paths = {expense:'/expenses', income:'/income', investment:'/investments'}
const actions = {create:'Cadastro', update:'Edição', delete:'Exclusão'}
const currency = (value:number) => value.toLocaleString('pt-BR',{style:'currency', currency:'BRL'})
const when = (value:number) => new Date(value).toLocaleString('pt-BR')

function Diagnostics() {
  const [state, setState] = useState(['Verificando…','Aguardando','Aguardando'])
  const [busy,setBusy] = useState(false)
  async function check() {
    setBusy(true)
    try {
      if (!navigator.onLine) return setState(['Sem rede','Sem teste','Sem teste'])
      await api.probe()
      if (!isReachable()) return setState(['Rede detectada','Sem resposta','Sem teste'])
      if (session()?.expired) return setState(['Rede detectada','Disponível','Entre novamente'])
      const result = await api.authenticatedRequest<{database:boolean}>('/Health/database',{method:'GET'})
      setState(['Rede detectada','Disponível',result.database ? 'Disponível' : 'Sem confirmação'])
    } catch(e) {
      const code = (e as ApiError).status
      setState(['Rede detectada',code ? 'Disponível' : 'Sem resposta',
        code === 503 ? 'Indisponível' : code === 401 || code === 403 ? 'Entre novamente' : 'Sem confirmação'])
    } finally { setBusy(false) }
  }
  useEffect(()=>{
    void check()
    window.addEventListener('online',check)
    window.addEventListener('offline',check)
    return ()=>{window.removeEventListener('online',check);window.removeEventListener('offline',check)}
  },[])
  return <section className="card p-4 space-y-3">
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Diagnóstico</h2>
      <button disabled={busy} onClick={check} className="btn btn-secondary gap-2 px-3"><Activity size={16}/>{busy?'Testando…':'Testar'}</button></div>
    {['Aparelho','API privada','Banco SQL'].map((label,i)=><div className="flex justify-between gap-3 text-sm" key={label}>
      <span>{label}</span><strong className={['Disponível','Rede detectada'].includes(state[i])?'text-emerald-700':'text-amber-800'}>{state[i]}</strong></div>)}
    {state[1]==='Sem resposta' && <p className="text-sm">Confira se o PC está ligado e se o Tailscale está ativo nos dois dispositivos.</p>}
  </section>
}

function Transfer({ rows }: {rows:Pending[]}) {
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [url,setUrl]=useState('')
  const [preview,setPreview]=useState<Pending[]>([])
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url)},[url])
  async function run(job:()=>Promise<void>) {
    setBusy(true); setMessage(''); setUrl(''); setPreview([])
    try { await job(); setPassword('') }
    catch(e) {setMessage(e instanceof Error ? e.message : 'Não foi possível concluir. Confira a fila.')}
    finally {setBusy(false)}
  }
  const disabled=busy || password.length<12
  return <section className="card p-4 space-y-3">
    <h2 className="font-semibold">Transferir pendências</h2>
    <p className="text-sm text-gray-600">Use uma senha exclusiva com 12 ou mais caracteres. Guarde-a separadamente. Sem ela não há recuperação do arquivo.</p>
    <input value={password} onChange={e=>setPassword(e.target.value)} type="password" className="input" placeholder="Senha do arquivo" aria-label="Senha do arquivo" autoComplete="new-password"/>
    <div className="flex flex-wrap gap-2">
      <button className="btn flex-1 btn-primary gap-2 px-3" disabled={disabled||!rows.length} onClick={()=>run(async()=>{
        setUrl(URL.createObjectURL(await exportQueue(rows,password)))
        setMessage('Arquivo pronto. Salve-o antes de sair desta tela.')
      })}><ArrowDownToLine size={16}/>Exportar</button>
      <button className="btn flex-1 btn-secondary gap-2 px-3" disabled={disabled} onClick={()=>document.getElementById('queue-file')?.click()}>
        <ArrowUpFromLine size={16}/>Importar</button>
      <input id="queue-file" hidden type="file" onChange={e=>{
        const file=e.target.files?.[0]; e.target.value=''
        if(file) void run(async()=>setPreview(await importQueue(file,password)))
      }}/>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
    {url && <a className="btn btn-primary w-full" href={url} download={'pendencias-'+Date.now()+'.finance'}>Salvar arquivo protegido</a>}
    {!!preview.length && <>
      <p className="text-sm">Confira as operações antes de restaurar. As exclusões também serão enviadas ao servidor. Itens já registrados neste aparelho serão ignorados.</p>
      <ul className="max-h-52 overflow-auto text-sm divide-y">{preview.map(r=><li className="py-2" key={r.key}>
        {actions[r.change?.action??'create']} · {kinds[r.change?.kind??'expense']} · {r.data.description||r.category} · {currency(r.data.value)} · {r.data.date.slice(0,10)}
      </li>)}</ul>
      <button className="btn btn-primary w-full" onClick={()=>run(async()=>{
        const added=await restoreRows(preview)
        setMessage('Adicionados à fila: '+added+'. Já registrados: '+(preview.length-added)+'.')
      })}>Confirmar importação ({preview.length})</button>
      <button className="btn btn-secondary w-full" onClick={()=>setPreview([])}>Cancelar</button>
    </>}
  </section>
}

export default function SyncCenter(){
  const owner=session()?.owner
  const [rows,setRows]=useState<Pending[]>([])
  const [history,setHistory]=useState<Receipt[]>([])
  const [status,setStatus]=useState('Lendo a fila…')
  const [limit,setLimit]=useState(15)
  useEffect(()=>{
    let revision=0
    const read=async()=>{
      const n=++revision
      if(!owner) return setStatus('Entre novamente.')
      try{
        const [items,events]=await Promise.all([pending(owner),receipts(owner)])
        if(n!==revision) return
        setRows(items);setHistory(events);setStatus('')
      }catch{if(n===revision)setStatus('Não foi possível ler o armazenamento local.')}
    }
    const events=['expenses-synced','expenses-changed','sync-complete','focus']
    events.forEach(name=>window.addEventListener(name,read))
    void read()
    return ()=>{revision++;events.forEach(name=>window.removeEventListener(name,read))}
  },[owner])
  const rejected=rows.filter(r=>r.rejected).length
  return <div className="max-w-3xl mx-auto space-y-4">
    <h1 className="text-3xl font-bold">Sincronização</h1>
    <section className="card p-4 space-y-3">
      <h2 className="font-semibold">Fila deste aparelho</h2>
      {status || <>{Object.entries(kinds).map(([key,label])=>{
        const items=rows.filter(r=>(r.change?.kind??'expense')===key)
        return <Link className="flex justify-between items-center py-2 border-b text-primary-700" key={key} to={paths[key as keyof typeof paths]}>
          {label}<span>{items.length} ›</span></Link>
      })}
      {!rows.length ? <p className="text-sm text-emerald-700 flex gap-2"><CheckCircle2 size={18}/>Nenhuma operação pendente neste aparelho.</p> :
        <p className="text-sm text-amber-800">Aguardando envio: {rows.length-rejected} · Revisar: {rejected} · Conflitos: {rows.filter(r=>r.conflict).length}</p>}</>}
    </section>
    <Diagnostics/>
    <Transfer rows={rows}/>
    <section className="card p-4 space-y-3">
      <h2 className="font-semibold">Confirmações do servidor</h2>
      <p className="text-sm text-gray-600">Histórico deste aparelho a partir desta versão. Cada recibo confirma uma operação aceita pelo servidor.</p>
      {history.slice(0,limit).map(r=><details key={r.key} className="border-t py-2 text-sm">
        <summary className="cursor-pointer"><span className="text-emerald-700">✓ {actions[r.action]}</span> · {r.label} · {currency(r.value)}
        <span className="block text-xs text-gray-600">{kinds[r.kind]} · {when(r.at)}</span></summary>
        <p className="text-xs mt-2">Recibo {r.key}</p>
      </details>)}
      {limit<history.length && <button onClick={()=>setLimit(limit+15)} className="btn btn-secondary px-4">Ver mais</button>}
    </section>
    <p className="text-center text-xs text-gray-500">FinanceApp · Versão {__APP_VERSION__}</p>
  </div>
}
