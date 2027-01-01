import {useEffect,useState} from 'react'
import {exportHealthPhotos,PhotoArchive,PhotoPlan,planHealthPhotos,readHealthPhotos,restoreHealthPhotos} from '../services/healthPhotoArchive'

export default function HealthPhotoArchive(){
 const [password,setPassword]=useState('')
 const [archive,setArchive]=useState<PhotoArchive|null>(null)
 const [plan,setPlan]=useState<PhotoPlan|null>(null)
 const [url,setUrl]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 async function run(work:()=>Promise<void>){setBusy(true);setMessage('');try{await work()}catch(error){setMessage(error instanceof Error?error.message:'Não foi possível concluir.')}finally{setPassword('');setBusy(false)}}
 return <section className="card p-4 space-y-3">
  <h2 className="font-semibold">Cópia das fotos de saúde sincronizadas</h2>
  <p className="text-sm text-slate-600">Inclui somente as fotos atuais confirmadas no servidor. Não inclui versões antigas, fotos locais pendentes ou exclusões. A senha deste arquivo protege a transferência; para abrir uma foto restaurada, você ainda precisará da senha original usada nela.</p>
  <label className="block text-sm">Senha exclusiva do arquivo (12 caracteres ou mais)<input className="input w-full" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
  <div className="flex flex-wrap gap-2"><button className="btn btn-primary p-2" disabled={busy||password.length<12} onClick={()=>void run(async()=>{if(url)URL.revokeObjectURL(url);setUrl('');setArchive(null);setPlan(null);setUrl(URL.createObjectURL(await exportHealthPhotos(password)));setMessage('Cópia pronta. Guarde o arquivo e as senhas em lugares separados.')})}>Exportar fotos sincronizadas</button>
   <label className="btn btn-secondary p-2">Importar arquivo<input className="sr-only" type="file" accept=".mfotos,application/octet-stream" disabled={busy||password.length<12} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(async()=>{setArchive(null);setPlan(null);const next=await readHealthPhotos(file,password);const preview=await planHealthPhotos(next);setArchive(next);setPlan(preview)})}}/></label></div>
  {url&&<a className="block text-teal-800 underline" href={url} download={`fotos-saude-${new Date().toISOString().slice(0,10)}.mfotos`}>Salvar arquivo protegido</a>}
  {archive&&plan&&<div className="rounded-xl border p-3 space-y-2 text-sm"><strong>Prévia do arquivo · {archive.photos.length} fotos</strong><p>Datas novas: {plan.newDates.length} · Datas já ocupadas: {plan.conflicts.length}</p>{plan.conflicts.length>0&&<p className="text-amber-800">Nenhuma data existente será substituída: {plan.conflicts.slice(0,10).join(', ')}{plan.conflicts.length>10?'…':''}.</p>}<button className="btn btn-primary p-2" disabled={busy||plan.conflicts.length>0||plan.newDates.length===0} onClick={()=>void run(async()=>{const result=await restoreHealthPhotos(archive);setArchive(null);setPlan(null);setMessage(`${result.added} foto(s) restauradas. Sincronize as fotos neste aparelho para carregá-las.`)})}>Confirmar restauração das datas novas</button><button className="p-2" onClick={()=>{setArchive(null);setPlan(null)}}>Cancelar</button></div>}
  {message&&<p role="status" className="text-sm">{message}</p>}
 </section>
}
