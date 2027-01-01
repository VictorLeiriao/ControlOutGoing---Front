import {useEffect,useState} from 'react'
import {CategoryArchive as Archive,CategoryPlan,exportCategories,planCategories,readCategories,restoreCategories} from '../services/categoryArchive'

export default function CategoryArchive(){
 const [password,setPassword]=useState('')
 const [archive,setArchive]=useState<Archive|null>(null)
 const [plan,setPlan]=useState<CategoryPlan|null>(null)
 const [url,setUrl]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 async function run(work:()=>Promise<void>){setBusy(true);setMessage('');try{await work()}catch(error){setMessage(error instanceof Error?error.message:'Não foi possível concluir.')}finally{setPassword('');setBusy(false)}}
 return <section className="card p-4 space-y-3">
  <h2 className="font-semibold">Cópia das categorias de gastos</h2>
  <p className="text-sm text-slate-600">Inclui somente os nomes das categorias cadastradas nesta conta. Os IDs e vínculos com lançamentos não são transferidos. A importação cria nomes ausentes e preserva os existentes.</p>
  <label className="block text-sm">Senha exclusiva do arquivo (12 caracteres ou mais)<input className="input w-full" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
  <div className="flex flex-wrap gap-2"><button className="btn btn-primary p-2" disabled={busy||password.length<12} onClick={()=>void run(async()=>{if(url)URL.revokeObjectURL(url);setUrl('');setArchive(null);setPlan(null);setUrl(URL.createObjectURL(await exportCategories(password)));setMessage('Cópia pronta. Guarde o arquivo e a senha em lugares separados.')})}>Exportar categorias</button>
   <label className="btn btn-secondary p-2">Importar arquivo<input className="sr-only" type="file" accept=".mcategorias,application/octet-stream" disabled={busy||password.length<12} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(async()=>{setArchive(null);setPlan(null);const next=await readCategories(file,password);const preview=await planCategories(next);setArchive(next);setPlan(preview)})}}/></label></div>
  {url&&<a className="block text-teal-800 underline" href={url} download={`categorias-gastos-${new Date().toISOString().slice(0,10)}.mcategorias`}>Salvar arquivo protegido</a>}
  {archive&&plan&&<div className="rounded-xl border p-3 space-y-2 text-sm"><strong>Prévia do arquivo · {archive.names.length} categorias</strong><p>Novas: {plan.newNames.length} · Já cadastradas: {plan.existingNames.length}</p>{plan.newNames.length>0&&<p>Serão criadas: {plan.newNames.slice(0,10).join(', ')}{plan.newNames.length>10?'…':''}.</p>}<button className="btn btn-primary p-2" disabled={busy||plan.newNames.length===0} onClick={()=>void run(async()=>{const result=await restoreCategories(archive);setArchive(null);setPlan(null);setMessage(`${result.added} categoria(s) criadas; ${result.existing} já estavam cadastradas.`)})}>Confirmar categorias novas</button><button className="p-2" onClick={()=>{setArchive(null);setPlan(null)}}>Cancelar</button></div>}
  {message&&<p role="status" className="text-sm">{message}</p>}
 </section>
}
