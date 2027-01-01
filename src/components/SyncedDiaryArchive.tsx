import {useEffect,useState} from 'react'
import {DiaryArchive,DiaryArchivePlan,exportSyncedDiary,planSyncedDiary,readSyncedDiary,restoreSyncedDiary} from '../services/diaryArchive'

export default function SyncedDiaryArchive(){
 const [password,setPassword]=useState('')
 const [archive,setArchive]=useState<DiaryArchive|null>(null)
 const [plan,setPlan]=useState<DiaryArchivePlan|null>(null)
 const [url,setUrl]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 async function run(work:()=>Promise<void>){
  setBusy(true);setMessage('')
  try{await work()}catch(error){setMessage(error instanceof Error?error.message:'Não foi possível concluir.')}
  finally{setPassword('');setBusy(false)}
 }
 return <section className="card p-4 space-y-3">
  <h2 className="font-semibold">Cópia do diário pessoal sincronizado</h2>
  <p className="text-sm text-slate-600">Inclui agenda, metas, notas, hábitos e demais coleções pessoais já confirmadas no servidor. Não inclui lançamentos financeiros legados, espaços familiares, fotos, anexos ou alterações ainda pendentes. Use também a transferência de pendências acima.</p>
  <label className="block text-sm">Senha exclusiva do arquivo (12 caracteres ou mais)<input className="input w-full" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
  <div className="flex flex-wrap gap-2"><button className="btn btn-primary p-2" disabled={busy||password.length<12} onClick={()=>void run(async()=>{if(url)URL.revokeObjectURL(url);setUrl('');setArchive(null);setPlan(null);setUrl(URL.createObjectURL(await exportSyncedDiary(password)));setMessage('Cópia pronta. Guarde o arquivo e a senha em lugares separados.')})}>Exportar diário sincronizado</button>
   <label className="btn btn-secondary p-2">Importar arquivo<input className="sr-only" type="file" accept=".mdiario,application/octet-stream" disabled={busy||password.length<12} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(async()=>{setArchive(null);setPlan(null);const next=await readSyncedDiary(file,password);const preview=await planSyncedDiary(next);setArchive(next);setPlan(preview)})}}/></label></div>
  {url&&<a className="block text-teal-800 underline" href={url} download={`diario-pessoal-${new Date().toISOString().slice(0,10)}.mdiario`}>Salvar arquivo protegido</a>}
  {archive&&plan&&<div className="rounded-xl border p-3 space-y-2 text-sm"><strong>Prévia do arquivo · {archive.documents.length} coleções</strong><p>Novas: {plan.newCount} · Já iguais: {plan.unchangedCount} · Diferentes no servidor: {plan.conflicts.length}</p>{plan.conflicts.length>0&&<p className="text-amber-800">Nenhum documento será substituído. Revise as diferenças: {plan.conflicts.slice(0,10).join(', ')}{plan.conflicts.length>10?'…':''}.</p>}<button className="btn btn-primary p-2" disabled={busy||plan.conflicts.length>0||plan.newCount===0} onClick={()=>void run(async()=>{const result=await restoreSyncedDiary(archive);setArchive(null);setPlan(null);setMessage(`${result.added} coleções restauradas; ${result.unchanged} já estavam iguais. Sincronize este aparelho para carregar os dados.`)})}>Confirmar restauração das coleções novas</button><button className="p-2" onClick={()=>{setArchive(null);setPlan(null)}}>Cancelar</button></div>}
  {message&&<p role="status" className="text-sm">{message}</p>}
 </section>
}
