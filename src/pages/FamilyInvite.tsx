import {useState} from 'react'
import api from '../services/ApiService'
import {enableSharedScopes} from '../services/diarySync'

const areas=[['goals','Metas'],['assets','Patrimônio'],['finance','Finanças'],['training','Treinos'],['nutrition','Alimentação']] as const
export default function FamilyInvite({space}:{space:string}){
 const [role,setRole]=useState<'editor'|'viewer'>('editor'),[scopes,setScopes]=useState<string[]>([]),[code,setCode]=useState(''),[error,setError]=useState('')
 return <form className="space-y-3 border-t pt-3" onSubmit={e=>{e.preventDefault();void api.authenticatedRequest<{code:string}>('/family/'+space+'/invite',{method:'POST',body:JSON.stringify({role,scopes})}).then(r=>{setCode(r.code);setError('');enableSharedScopes(scopes)}).catch(()=>setError('Não foi possível criar o convite.'))}}>
 <h3 className="font-medium">Personalizar convite</h3><p className="text-sm">As áreas marcadas compartilham o histórico sincronizado e os novos registros dos dois participantes após o aceite.</p>
 <label className="block">Acesso aos registros da casa<select className="input w-full" value={role} onChange={e=>setRole(e.target.value as 'editor'|'viewer')}><option value="editor">Pode editar</option><option value="viewer">Pode ver</option></select></label>
 <fieldset><legend className="font-medium">Áreas pessoais para compartilhar</legend>{areas.map(([id,title])=><label key={id} className="flex items-center gap-2 py-1"><input type="checkbox" checked={scopes.includes(id)} onChange={e=>setScopes(current=>e.target.checked?[...current,id]:current.filter(x=>x!==id))}/>{title}</label>)}</fieldset>
 <button className="btn btn-secondary p-2">Criar convite</button>{code&&<p role="status" className="break-all">Código válido por 48 horas · {code}. Entregue diretamente à pessoa convidada.</p>}{error&&<p role="alert">{error}</p>}
 </form>
}
