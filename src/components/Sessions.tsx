import {useEffect,useState} from 'react'
import api from '../services/ApiService'

type SessionRow={id:string,createdUtc:string,expiresUtc:string,revokedUtc:string|null,deviceLabel:string,current:boolean}
export default function Sessions(){
 const [rows,setRows]=useState<SessionRow[]>([])
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const refresh=()=>void api.authenticatedRequest<SessionRow[]>('/sessions').then(data=>{if(!Array.isArray(data))throw Error('Resposta inválida');setRows(data);setError('')}).catch(()=>setError('Não foi possível consultar as sessões.'))
 useEffect(()=>{refresh()},[])
 const revoke=(id:string,current:boolean)=>{
  if(!confirm(current?'Sair deste aparelho agora?':'Revogar o acesso deste aparelho?'))return
  setBusy(true)
  void api.authenticatedRequest('/sessions/'+id,{method:'DELETE'}).then(()=>{
   if(current){api.removeToken();location.assign('/auth')}
   else refresh()
  }).catch(()=>setError('Não foi possível revogar a sessão.')).finally(()=>setBusy(false))
 }
 const revokeOthers=()=>{
  if(!confirm('Revogar agora todas as outras sessões ativas?'))return
  setBusy(true)
  void api.authenticatedRequest('/sessions/others',{method:'DELETE'}).then(()=>refresh()).catch(()=>setError('Não foi possível revogar as outras sessões.')).finally(()=>setBusy(false))
 }
 return <section className="card p-4 space-y-3"><h2 className="font-semibold">Aparelhos e sessões</h2><p className="text-sm text-slate-600">Revogue o acesso de um aparelho perdido. A revogação vale na próxima requisição à API.</p>
  {error&&<p role="alert">{error}</p>}{rows.some(row=>!row.current&&!row.revokedUtc&&new Date(row.expiresUtc)>new Date())&&<button className="btn btn-secondary p-2 text-red-700" disabled={busy} onClick={revokeOthers}>Revogar todos os outros aparelhos</button>}{rows.map(row=><div className="border-t pt-3 text-sm" key={row.id}><b>{row.deviceLabel}</b>{row.current&&' · este aparelho'}<p>Criada em {new Date(row.createdUtc).toLocaleString('pt-BR')} · expira em {new Date(row.expiresUtc).toLocaleString('pt-BR')}</p>{row.revokedUtc?<p>Revogada</p>:<button className="text-red-700 p-2" disabled={busy} onClick={()=>revoke(row.id,row.current)}>Revogar acesso</button>}</div>)}
 </section>
}
