import {refreshBillReminders} from '../services/billReminders'
import {flushFamilyQueue} from '../services/familySync'
import {syncPhotoBackup} from '../services/healthPhotos'
import {prefix,sync,versionKeys,unsent,archive,commitVersion,retryDiary} from '../services/diarySync'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Cloud, CloudOff, Download } from 'lucide-react'
import { isReachable, setReachable } from '../services/localData'
import api, { ApiError } from '../services/ApiService'
import { flush, pending, Pending, refreshCatalog, session, Status } from '../services/expenseQueue'
import {automaticSync} from '../services/syncSettings'

function UpdateNotice() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let active = true
    let applying = false
    let registration: ServiceWorkerRegistration | undefined
    const check = () => {
      if (active && registration?.waiting && navigator.serviceWorker.controller) setWorker(registration.waiting)
    }
    const watch = () => {
      registration?.installing?.addEventListener('statechange', check)
      check()
    }
    const refresh = () => {
      check()
      if (navigator.onLine) void registration?.update().catch(() => {})
    }
    const reload = () => { if (applying) location.reload() }
    const accept = () => { applying = true }
    navigator.serviceWorker.ready.then(r => {
      if (!active) return
      registration = r
      watch()
      registration.addEventListener('updatefound', watch)
      refresh()
    })
    navigator.serviceWorker.addEventListener('controllerchange', reload)
    window.addEventListener('install-update', accept)
    const resume = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', refresh)
    const timer = setInterval(refresh, 15 * 60 * 1000)
    return () => {
      active = false
      clearInterval(timer)
      registration?.removeEventListener('updatefound', watch)
      navigator.serviceWorker.removeEventListener('controllerchange', reload)
      window.removeEventListener('install-update', accept)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  if (!worker) return null
  return <div className="bg-blue-50 px-4 py-2 flex items-center justify-between text-blue-900 text-sm">
    Nova versão disponível
    <button className="btn btn-primary px-3 py-2 gap-2" onClick={() => {
      if (!confirm('Recarregar o app? Salve os formulários abertos antes. A fila local será mantida.')) return
      window.dispatchEvent(new Event('install-update'))
      worker.postMessage('activate-update')
    }}><Download size={16}/>Atualizar</button>
  </div>
}

export default function SyncBanner({ login }: { login: () => void }) {
  const owner = session()?.owner
  const stamp = 'finance-last-sync-' + owner
  const [last, setLast] = useState(localStorage.getItem(stamp))
  const [rows, setRows] = useState<Pending[]>([])
  const [status, setStatus] = useState<Status>('sending')
  const [online, setOnline] = useState(navigator.onLine)
  const [feedback,report]=useState('')
  const [manual, setManual] = useState(false)
  const request = useCallback(() => window.dispatchEvent(new Event('sync-now')), [])

  useEffect(() => {
    if (!owner) return
    let active = true
    let busy = false
    let again = false
    let lastPull=0
    let requested = false
    const read = async () => {
      const items = await pending(owner)
      if (active) setRows(items)
      return items
    }
    const run = async () => {
      if (busy) { again = true; return }
      busy = true
      try {
        do {
          again = false
          const force = requested
          requested = false
          const items = await read()
          if (!active) return
          if (!force && (!automaticSync() || document.hidden)) { setStatus('ready'); return }
          localStorage.setItem(prefix()+'sync','yes')
          if (items.length || force) setStatus('sending')
          if (navigator.onLine) await api.probe()
          else setReachable(false)
          if (!active) return
          if (!isReachable()) { setStatus('unavailable');if(force)report('Sem conexão. As pendências continuam na fila.'); return }
          if (session()?.expired) { setStatus('login');if(force)report('Entre novamente para sincronizar.'); return }
          const issues:string[]=[]
          let loginRequired=false,uploadFailed=false
          if(force)report('Atualizando finanças, diário, fotos e carteira…')
          const attempt=async(label:string,job:()=>Promise<unknown>)=>{
            if(session()?.owner!==owner)throw Error()
            try{await job()}catch(e){
              const code=(e as ApiError)?.status
              if(code===401||code===403)loginRequired=true
              if(label==='lançamentos')uploadFailed=true
              issues.push(label)
            }
          }
          const finances=async()=>{
            await attempt('lançamentos',flush)
            if(force){
              const month=new Date().toLocaleDateString('sv-SE').slice(0,7)+'-01'
              await Promise.all([
                attempt('categorias e contas',()=>refreshCatalog(owner)),
                attempt('tipos de renda',()=>api.getIncomeTypes()),
                attempt('tipos de investimento',()=>api.getInvestmentTypes()),
                attempt('gastos',()=>api.getExpenses()),
                attempt('rendas',()=>api.getUserIncomes()),
                attempt('investimentos',()=>api.getInvestments()),
                attempt('gastos do mês',()=>api.getExpenses(month)),
                attempt('rendas do mês',()=>api.getUserIncomes(month)),
                attempt('carteira',()=>api.getInvestmentsPerType(month))
              ])
              window.dispatchEvent(new Event('refresh-ledger'))
            }
          }
          const personal=async()=>{
            if(!force&&Date.now()-lastPull<9500)return
            lastPull=Date.now()
            await attempt('diário e versões',()=>sync(!force))
            await attempt('fotos',async()=>{
              if(await syncPhotoBackup(owner))issues.push('fotos com versões paralelas')
            })
          }
          await Promise.all([finances(),personal()])
          await attempt('espaços familiares',flushFamilyQueue)
          if(localStorage.getItem(prefix()+'sync'))await attempt('avisos de vencimento',refreshBillReminders)
          if(!active||session()?.owner!==owner)return
          const remaining=await read()
          if(remaining.length)issues.push('fila financeira')
          if(force)for(const row of remaining.filter(r=>r.rejected)){
            await attempt('versão financeira',()=>commitVersion(archive('finance.'+(row.change?.kind??'expense'),JSON.stringify([row]),'financial',0,row.key as ReturnType<typeof crypto.randomUUID>)))
          }
          if(force&&(unsent().length||versionKeys().length)&&!issues.includes('diário e versões'))issues.push('fila pessoal')
          if(!isReachable())issues.push('conexão')
          if ((force || items.length > 0) && !issues.length) {
            const now = new Date().toISOString()
            localStorage.setItem(stamp, now)
            setLast(now)
            window.dispatchEvent(new Event('sync-complete'))
          }
          if(force){
            const message=issues.length?'Pendente · '+issues.join(', '):'Dados sincronizados. Confira as versões preservadas na central.'
            report(message)
            localStorage.setItem(prefix()+'result',message)
            window.dispatchEvent(new Event('diary-status'))
          }
          setStatus(loginRequired?'login':!uploadFailed&&isReachable()?'ready':'unavailable')
        } while (again && active)
      } catch (error) {
        const code = (error as ApiError).status
        if (active) setStatus(code === 401 || code === 403 ? 'login' :
          error instanceof DOMException ? 'storage' : 'unavailable')
      } finally {
        busy = false
        if (active) setManual(false)
        if (again && active) void run()
      }
    }
    const manualSync = () => { report('');setManual(true); requested = true; void run() }
    const connection = () => setOnline(navigator.onLine)
    const reconnect = () => {
      lastPull = 0
      connection()
      if(navigator.onLine)retryDiary()
      void run()
      if (navigator.onLine && !session()?.expired) {
        void refreshCatalog(owner).catch(() => {})
        void api.getIncomeTypes().catch(() => {})
        void api.getInvestmentTypes().catch(() => {})
      }
    }
    const events = ['expenses-changed','focus','pageshow','offline','auto-sync-change']
    events.forEach(name => window.addEventListener(name, run))
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', connection)
    window.addEventListener('sync-now', manualSync)
    document.addEventListener('visibilitychange', run)
    const timer = setInterval(run, 10000)
    reconnect()
    return () => {
      active = false
      clearInterval(timer)
      events.forEach(name => window.removeEventListener(name, run))
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', connection)
      window.removeEventListener('sync-now', manualSync)
      document.removeEventListener('visibilitychange', run)
    }
  }, [owner, stamp])

  const connected = online && status === 'ready'
  const labels = { ready:'Conectado', sending:'Sincronizando…', login:'Sessão expirada', storage:'Falha no armazenamento', unavailable:'Servidor indisponível' }
  return <>
    <UpdateNotice/>
    <div className="bg-white border-b px-2 sm:px-4 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <Link to="/sync" title="Abrir central de sincronização" className="min-w-0">
          <p className={'flex gap-1.5 items-center font-semibold ' + (connected ? 'text-emerald-700' : 'text-amber-800')}>
            {connected ? <Cloud size={17}/> : <CloudOff size={17}/>}
            {online ? labels[status] : 'Sem internet'}
          </p>
          <p className="hidden sm:block text-xs text-gray-500">{last ? 'Última sincronização financeira ' +
            new Date(last).toLocaleString('pt-BR', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : 'Finanças sem sincronização registrada'}</p>
        </Link>
        {status === 'login' && online ?
          <button className="btn btn-primary px-4 py-2" onClick={login}>Entrar</button> :
          <button disabled={manual || !online} aria-label="Sincronizar" className="btn px-2 sm:px-3 py-2 bg-blue-50 text-primary-700 gap-2" onClick={request}>
            <RefreshCw size={17} className={manual ? 'animate-spin' : ''}/><span className="hidden sm:inline">Sincronizar</span>
          </button>}
      </div>
      {(!online || status === 'unavailable' || status === 'login') &&
        <p className="text-xs mt-1 text-amber-800">Exibindo cópias locais. As alterações aguardam conexão e login na mesma conta.</p>}
      {feedback&&<Link to="/sync" className="block text-xs mt-1 underline">{feedback}</Link>}
      {rows.length > 0 && <div className="flex gap-3 flex-wrap mt-2 text-xs">
        {(['expense','income','investment'] as const).map(kind => {
          const items = rows.filter(r => (r.change?.kind ?? 'expense') === kind)
          if (!items.length) return null
          const [path, label] = {expense:['/expenses','Gastos'],income:['/income','Rendas'],investment:['/investments','Investimentos']}[kind]
          return <Link className="font-semibold underline text-amber-800" key={kind} to={path}>
            {label} ({items.length}) · {items.some(r => r.rejected) ? 'Revisar' : 'Pendentes'}
          </Link>
        })}
      </div>}
    </div>
  </>
}
