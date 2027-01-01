import VersionQueue from '../components/VersionQueue'
import {unsent,versionKeys} from '../services/diarySync'
import {Copy,recoverDiary} from '../services/portableQueue'
import DiarySync from '../components/DiarySync'
import SyncedDiaryArchive from '../components/SyncedDiaryArchive'
import HealthPhotoArchive from '../components/HealthPhotoArchive'
import CategoryArchive from '../components/CategoryArchive'
import ArchiveGuide from '../components/ArchiveGuide'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Activity } from 'lucide-react'
import api, { ApiError } from '../services/ApiService'
import { isReachable } from '../services/localData'
import { Pending, Receipt, pending, receipts, restoreRows, session } from '../services/expenseQueue'
import { exportQueue, importQueue, recoverFamily, FamilyCopy } from '../services/portableQueue'
import {familyQueueItems,familyReceipts,flushFamilyQueue} from '../services/familySync'

const kinds = {expense:'Gastos', income:'Rendas', investment:'Investimentos'}
const paths = {expense:'/expenses', income:'/income', investment:'/investments'}
const actions = {create:'Cadastro', update:'Edição', delete:'Exclusão'}
const currency = (value:number) => value.toLocaleString('pt-BR',{style:'currency', currency:'BRL'})
const when = (value:number) => new Date(value).toLocaleString('pt-BR')

function FamilyQueuePanel(){
 const [items,setItems]=useState(familyQueueItems),[confirmed,setConfirmed]=useState(familyReceipts),[busy,wait]=useState(false),[message,status]=useState('')
 useEffect(()=>{const update=()=>{setItems(familyQueueItems());setConfirmed(familyReceipts())};window.addEventListener('family-queue-changed',update);window.addEventListener('sync-complete',update);return()=>{window.removeEventListener('family-queue-changed',update);window.removeEventListener('sync-complete',update)}},[])
 const names={agenda:'Calendário',tasks:'Tarefas',expenses:'Despesas',meals:'Refeições',shopping:'Compras',houseDocs:'Documentos'}
 return <section className="card p-4 space-y-3"><h2 className="font-semibold">Fila deste aparelho · Família</h2>
  {items.map(item=><Link key={item.space+item.name} to="/familia" className="flex justify-between border-t py-2 text-sm text-teal-800"><span>{names[item.name]} · espaço {item.space.slice(0,8)}</span><span>{item.conflict?'Revisar conflito':'Pendente'} ›</span></Link>)}
  {!items.length&&<p className="text-sm text-emerald-700">Nenhuma alteração familiar pendente.</p>}
  {!!items.length&&<button className="btn btn-secondary p-2" disabled={busy} onClick={()=>{wait(true);void flushFamilyQueue().then(()=>status('Fila familiar enviada.')).catch(error=>status(error instanceof Error?error.message:'Sem conexão com o espaço familiar.')).finally(()=>{setItems(familyQueueItems());setConfirmed(familyReceipts());wait(false)})}}>Tentar sincronizar família</button>}
  {!!confirmed.length&&<details className="text-sm"><summary>Últimas confirmações familiares</summary>{confirmed.slice(0,12).map(item=><p key={item.space+item.name} className="border-t py-1">{names[item.name]} · espaço {item.space.slice(0,8)} · revisão {item.revision} · {when(item.at)}</p>)}</details>}
  {message&&<p role="status" className="text-sm text-amber-800">{message}</p>}
 </section>
}

function Diagnostics() {
  const [state, setState] = useState(['Verificando…','Aguardando','Aguardando'])
  const [recovery,setRecovery] = useState<{backup?:{healthy:boolean,checkedAtUtc:string|null},restore?:{healthy:boolean,checkedAtUtc:string|null}}|null>(null)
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
      try { setRecovery(await api.authenticatedRequest('/Health/recovery',{method:'GET'})) } catch { setRecovery(null) }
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
    {recovery&&<div className="border-t pt-3 space-y-1 text-sm"><strong>Recuperação do servidor</strong>{([['Backup',recovery.backup],['Restauração de teste',recovery.restore]] as const).map(([label,item])=><p key={label} className="flex justify-between gap-3"><span>{label}</span><span className={item?.healthy?'text-emerald-700':'text-red-700'}>{item?.healthy?'Em dia':'Requer atenção'}{item?.checkedAtUtc?` · ${new Date(item.checkedAtUtc).toLocaleString('pt-BR')}`:''}</span></p>)}</div>}
  </section>
}

function Transfer({ rows }: {rows:Pending[]}) {
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [url,setUrl]=useState('')
  const [diary,setDiary]=useState<Copy[]>([])
  const [family,setFamily]=useState<FamilyCopy[]>([])
  const [owner,setOwner]=useState('')
  const [preview,setPreview]=useState<Pending[]>([])
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url)},[url])
  async function run(job:()=>Promise<void>) {
    setBusy(true); setMessage(''); setUrl(''); setPreview([]); setDiary([]); setFamily([])
    try { await job(); setPassword('') }
    catch(e) {setMessage(e instanceof Error ? e.message : 'Não foi possível concluir. Confira a fila.')}
    finally {setBusy(false)}
  }
  const disabled=busy || password.length<12
  return <section className="card p-4 space-y-3">
    <h2 className="font-semibold">Transferir pendências</h2>
    <p className="text-sm text-gray-600">Inclui pendências financeiras, pessoais e familiares. Filas já presentes no aparelho serão preservadas. Use uma senha exclusiva com 12 ou mais caracteres. Guarde-a separadamente. Sem ela não há recuperação do arquivo.</p>
    <input value={password} onChange={e=>setPassword(e.target.value)} type="password" className="input" placeholder="Senha do arquivo" aria-label="Senha do arquivo" autoComplete="new-password"/>
    <div className="flex flex-wrap gap-2">
      <button className="btn flex-1 btn-primary gap-2 px-3" disabled={disabled||(!rows.length&&!unsent().length&&!versionKeys().length&&!familyQueueItems().length)} onClick={()=>run(async()=>{
        setUrl(URL.createObjectURL(await exportQueue(rows,password)))
        setMessage('Arquivo pronto. Salve-o antes de sair desta tela.')
      })}><ArrowDownToLine size={16}/>Exportar</button>
      <button className="btn flex-1 btn-secondary gap-2 px-3" disabled={disabled} onClick={()=>document.getElementById('queue-file')?.click()}>
        <ArrowUpFromLine size={16}/>Importar</button>
      <input id="queue-file" hidden type="file" onChange={e=>{
        const file=e.target.files?.[0]; e.target.value=''
        if(file) void run(async()=>{const data=await importQueue(file,password);setOwner(data.owner);setDiary(data.personal);setFamily(data.family);setPreview(data.rows)})
      }}/>
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
    {url && <a className="btn btn-primary w-full" href={url} download={'pendencias-'+Date.now()+'.finance'}>Salvar arquivo protegido</a>}
    {(preview.length+diary.length+family.length)>0 && <>
      {diary.length>0&&<p className="break-words">Diário · {diary.map(d=>d.name).join(', ')}</p>}
      {family.length>0&&<p className="break-words">Família · {family.map(d=>d.name+' ('+d.space.slice(0,8)+')').join(', ')}</p>}
      <p className="text-sm">Confira as operações antes de restaurar. As exclusões também serão enviadas ao servidor. Itens já registrados neste aparelho serão ignorados.</p>
      <ul className="max-h-52 overflow-auto text-sm divide-y">{preview.map(r=><li className="py-2" key={r.key}>
        {actions[r.change?.action??'create']} · {kinds[r.change?.kind??'expense']} · {r.data.description||r.category} · {currency(r.data.value)} · {r.data.date.slice(0,10)}
      </li>)}</ul>
      <button className="btn btn-primary w-full" onClick={()=>run(async()=>{
        const count=recoverDiary(diary,owner)
        const familyAdded=recoverFamily(family,owner)
        const added=await restoreRows(preview)
        setMessage('Finanças adicionadas: '+added+'. Já registradas: '+(preview.length-added)+'. Diário restaurado: '+count+'. Coleções preservadas: '+(diary.length-count)+'. Família restaurada: '+familyAdded+'. Filas familiares preservadas: '+(family.length-familyAdded)+'.')
      })}>Confirmar importação ({preview.length+diary.length+family.length})</button>
      <button className="btn btn-secondary w-full" onClick={()=>{setPreview([]);setDiary([]);setFamily([])}}>Cancelar</button>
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
      <h2 className="font-semibold">Fila deste aparelho · Finanças</h2>
      {status || <>{Object.entries(kinds).map(([key,label])=>{
        const items=rows.filter(r=>(r.change?.kind??'expense')===key)
        return <Link className="flex justify-between items-center py-2 border-b text-primary-700" key={key} to={paths[key as keyof typeof paths]}>
          {label}<span>{items.length} ›</span></Link>
      })}
      {!rows.length ? <p className="text-sm text-emerald-700 flex gap-2"><CheckCircle2 size={18}/>Nenhuma operação financeira pendente neste aparelho.</p> :
        <p className="text-sm text-amber-800">Aguardando envio: {rows.length-rejected} · Revisar: {rejected} · Conflitos: {rows.filter(r=>r.conflict).length}</p>}</>}
    </section>
    <FamilyQueuePanel/>
    <VersionQueue/>
    <DiarySync/>
    <Diagnostics/>
    <Transfer rows={rows}/>
    <ArchiveGuide/>
    <SyncedDiaryArchive/>
    <HealthPhotoArchive/>
    <CategoryArchive/>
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
