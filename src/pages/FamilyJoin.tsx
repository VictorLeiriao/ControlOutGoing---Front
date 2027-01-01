import {useState} from 'react'
import api from '../services/ApiService'
import {enableSharedScopes} from '../services/diarySync'

const labels:Record<string,string>={goals:'Metas',assets:'Patrimônio',finance:'Finanças',training:'Treinos',nutrition:'Alimentação'}
export default function FamilyJoin({joined}:{joined:()=>void}){
 const [code,setCode]=useState(''),[preview,setPreview]=useState<{familyName:string,role:string,scopes:string}|null>(null),[error,setError]=useState('')
 return <div className="space-y-2"><form className="flex gap-2" onSubmit={e=>{e.preventDefault();void api.authenticatedRequest<{familyName:string,role:string,scopes:string}>('/family/join/preview',{method:'POST',body:JSON.stringify({code})}).then(setPreview).catch(()=>setError('Convite inválido ou expirado.'))}}><input className="input w-full" placeholder="Código de convite" value={code} onChange={e=>{setCode(e.target.value);setPreview(null)}}/><button className="btn btn-secondary p-2">Conferir</button></form>
 {preview&&<div className="rounded-xl border p-3 space-y-2"><p><strong>{preview.familyName}</strong> · {preview.role==='editor'?'pode editar':'pode ver'}</p><p>Áreas pessoais compartilhadas nos dois sentidos, incluindo histórico sincronizado e novos registros: {JSON.parse(preview.scopes).map((scope:string)=>labels[scope]||scope).join(', ')||'nenhuma'}.</p><button className="btn btn-primary p-2" onClick={()=>void api.authenticatedRequest('/family/join',{method:'POST',body:JSON.stringify({code})}).then(()=>{enableSharedScopes(JSON.parse(preview.scopes));setCode('');setPreview(null);joined()}).catch(()=>setError('Não foi possível aceitar o convite.'))}>Aceitar e compartilhar</button></div>}{error&&<p role="alert">{error}</p>}
 </div>
}
