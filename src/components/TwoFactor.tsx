import {useEffect,useState} from 'react'
import api from '../services/ApiService'

type Status={enabled:boolean,recoveryCodesRemaining:number}
type Setup={secret:string,uri:string}

export default function TwoFactor(){
 const [status,setStatus]=useState<Status|null>(null)
 const [setup,setSetup]=useState<Setup|null>(null)
 const [codes,setCodes]=useState<string[]>([])
 const [code,setCode]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const refresh=async()=>{const result=await api.authenticatedRequest<Status>('/two-factor');setStatus(result)}
 useEffect(()=>{void refresh().catch(()=>setMessage('Não foi possível consultar o segundo fator.'))},[])
 const run=async(action:()=>Promise<void>)=>{setBusy(true);setMessage('');try{await action()}catch(error){const detail=error&&typeof error==='object'&&'message' in error?String(error.message):'';setMessage(detail||'Não foi possível concluir. Tente novamente.')}finally{setBusy(false)}}
 return <section className="card p-4 space-y-3"><h2 className="font-semibold">Segundo fator de acesso</h2>
  <p className="text-sm">Use um aplicativo autenticador para proteger novos logins. Guarde os códigos de recuperação fora deste aparelho.</p>
  {status?.enabled?<><p className="text-sm">Ativo · {status.recoveryCodesRemaining} códigos de recuperação restantes</p>
   <form className="space-y-2" onSubmit={event=>{event.preventDefault();if(!confirm('Desativar o segundo fator e revogar as outras sessões?'))return;void run(async()=>{await api.authenticatedRequest('/two-factor/disable',{method:'POST',body:JSON.stringify({code})});setCode('');setCodes([]);await refresh();setMessage('Segundo fator desativado.')})}}><label className="block text-sm">Código do autenticador ou recuperação<input className="input w-full" value={code} onChange={event=>setCode(event.target.value)} autoComplete="one-time-code" maxLength={32} required disabled={busy}/></label><button className="btn btn-secondary p-2" disabled={busy}>Desativar segundo fator</button></form></>:
   <>{!setup?<button className="btn btn-secondary p-2" disabled={busy} onClick={()=>void run(async()=>{setSetup(await api.authenticatedRequest<Setup>('/two-factor/setup',{method:'POST'}));setCodes([])})}>Configurar segundo fator</button>:<div className="space-y-2 text-sm"><p>Adicione esta chave no seu aplicativo autenticador:</p><code className="block rounded bg-slate-100 p-3 break-all select-all">{setup.secret}</code><a className="block text-teal-800 underline" href={setup.uri}>Abrir no aplicativo autenticador</a><form className="space-y-2" onSubmit={event=>{event.preventDefault();void run(async()=>{const result=await api.authenticatedRequest<{enabled:boolean,recoveryCodes:string[]}>('/two-factor/activate',{method:'POST',body:JSON.stringify({code})});if(!result.enabled||!Array.isArray(result.recoveryCodes))throw Error('Confirmação inválida.');setCodes(result.recoveryCodes);setSetup(null);setCode('');await refresh()})}}><label className="block">Código de 6 dígitos<input className="input w-full" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event=>setCode(event.target.value)} required disabled={busy}/></label><button className="btn btn-primary p-2" disabled={busy}>Ativar</button></form></div>}</>}
  {codes.length>0&&<div className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm" role="status"><strong>Guarde estes códigos agora; eles não serão mostrados novamente.</strong><div className="grid grid-cols-2 gap-2 mt-2">{codes.map(value=><code key={value} className="select-all">{value}</code>)}</div><button className="underline mt-3" onClick={()=>setCodes([])}>Já guardei os códigos</button></div>}
  {message&&<p role="status" className="text-sm text-amber-800">{message}</p>}
 </section>
}
