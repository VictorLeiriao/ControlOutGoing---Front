import {Link} from 'react-router-dom'
import {useEffect,useState} from 'react'
import api from '../services/ApiService'
import {prefix,versionKeys,unsent,Version,valid,archive,commitVersion,saveDocument} from '../services/diarySync'
import {session} from '../services/expenseQueue'

type VersionRow=Omit<Version,'body'|'source'>&{savedAt:string,source:Version['source']|'server'}
const labels={pending:'Edição anterior',conflict:'Versão paralela',server:'Servidor',financial:'Lançamento preservado',import:'Arquivo importado'}
const format=(text:string)=>JSON.stringify(JSON.parse(text),null,2)
export default function VersionQueue(){
 const [rows,set]=useState<VersionRow[]>([])
 const [offset,page]=useState(0)
 const [all,toggle]=useState(false)
 const [detail,view]=useState<{id:string,body:string}>()
 const [message,status]=useState('')
 const [tick,refresh]=useState(0)
 const owner=session()?.owner
 useEffect(()=>{
  const update=()=>refresh(n=>n+1)
  window.addEventListener('diary-status',update)
  return ()=>window.removeEventListener('diary-status',update)
 },[])
 useEffect(()=>{
  let active=true
  api.authenticatedRequest<VersionRow[]>('/versions?offset='+offset+'&all='+all).then(list=>{
    if(active&&Array.isArray(list)&&owner===session()?.owner)set(list)
  }).catch(()=>{if(active)status('Histórico indisponível. As pendências permanecem no aparelho.')})
  return ()=>{active=false}
 },[offset,all,tick,owner])
 const pending=versionKeys().map(k=>JSON.parse(localStorage.getItem(k)!) as Version)
 return <section className="card p-4 space-y-3 text-sm break-words">
 <h2 className="font-semibold text-lg">Fila pessoal e versões</h2>
 <p>{unsent().length} coleções pendentes · {pending.length} versões aguardando confirmação</p>
 <p>{localStorage.getItem(prefix()+'result')}</p>
 <Link className="text-teal-800 underline" to="/saude">Fotos protegidas e histórico de versões →</Link>
 {pending.map(v=><details key={v.id}><summary>{v.name} · {labels[v.source]}</summary><pre className="whitespace-pre-wrap">{format(v.body)}</pre></details>)}
 <p>Alterações independentes são combinadas. Quando duas edições disputam o mesmo campo, a versão do servidor continua ativa e a outra fica disponível aqui. Ao restaurar, a versão atual também é arquivada.</p>
 <label className="flex gap-2"><input type="checkbox" checked={all} onChange={()=>{toggle(!all);page(0);view(undefined)}}/>Mostrar também o histórico completo</label>
 {rows.map(row=>{
  const key=prefix()+row.name
  const current=localStorage.getItem(key)
  return <div className="border-t pt-2" key={row.id}><button className="text-left text-teal-800 py-2" onClick={async()=>{
   if(detail?.id===row.id)return view(undefined)
   try{
    const data=await api.authenticatedRequest<{body:string}>('/versions/'+row.id)
    if(owner===session()?.owner)view({id:row.id,body:data.body})
   }catch{status('Não foi possível abrir essa versão.')}
  }}>{labels[row.source]} · {row.name} · {new Date(row.savedAt+'Z').toLocaleString('pt-BR')}</button>
  {detail?.id===row.id&&<div className="space-y-2">
   <b>Preservado</b><pre className="max-h-60 overflow-auto whitespace-pre-wrap">{format(detail.body)}</pre>
   {current&&<details><summary>Ver versão atual</summary><pre className="max-h-60 overflow-auto whitespace-pre-wrap">{format(current)}</pre></details>}
   {valid.test(row.name)&&current!==detail.body&&<button className="btn btn-secondary p-3" onClick={async()=>{
    if(!confirm('Tornar esta versão ativa? A atual ficará no histórico.'))return
    try{
     if(owner!==session()?.owner)throw Error()
     if(current)await commitVersion(archive(row.name,current,'conflict',Number(localStorage.getItem('rev.'+key)||0)))
     if(owner!==session()?.owner||localStorage.getItem(key)!==current)throw Error()
     saveDocument(key,detail.body)
     window.dispatchEvent(new Event('personal-refresh'))
     window.dispatchEvent(new Event('sync-now'))
     view(undefined);status('Versão incluída na fila.')
    }catch{status('Não foi possível arquivar a versão atual ou houve outra edição. Confira novamente.')}
   }}>Restaurar mantendo as duas versões</button>}
  </div>}</div>
 })}
 <div className="flex gap-4">{offset>0&&<button onClick={()=>page(offset-30)}>Voltar</button>}{rows.length===30&&<button onClick={()=>page(offset+30)}>Mais versões</button>}</div>
 <p role="status">{message}</p></section>
}
