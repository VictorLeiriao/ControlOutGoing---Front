import {useEffect,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {LineChart,Line,XAxis,YAxis,Tooltip,ResponsiveContainer} from 'recharts'
import {useRows} from '../services/personal'
import {day,pretty,read,offset} from '../services/pocket'
import {session} from '../services/expenseQueue'
import {photo,removePhoto,savePhoto,photoDates,syncPhotos,syncEnabled,Conflict,Archive,archivedPhoto,Status} from '../services/healthPhotos'
import DiarySync from '../components/DiarySync'

const section='bg-white rounded-2xl border p-4 space-y-3'
const field='block min-w-0 w-full border p-3 rounded-xl bg-white'
const btn='btn btn-primary p-3'
const metrics=[['Sono','h',24],['Qualidade do sono','/5',5],['Humor','/5',5],['Disposição','/5',5],['Quadril','cm',400],['Peito','cm',400],['Braço','cm',200],['Coxa','cm',200],['Gordura informada','%',100]] as const
const all=[...metrics,['Peso','kg'],['Cintura','cm']] as const
type RecordDay=Record<string,number>
export default function Health(){
 const [date,select]=useState(day())
 return <div className="max-w-2xl mx-auto space-y-4 pb-24">
  <h1 className="font-bold text-2xl">Saúde e evolução</h1>
  <nav className="flex gap-4 text-teal-800 font-semibold"><Link to="/nutricao">Nutrição e peso</Link><Link to="/treinos">Treinos</Link></nav>
  <label className="block">Data de referência<input className={field} type="date" max={day()} value={date} onChange={e=>{if(e.target.value&&e.target.validity.valid)select(e.target.value)}}/></label>
  <Journal date={date} key={date}/>
  <Photos key={'photo'+date} date={date}/>
  <DiarySync/>
 </div>
}
function Journal({date}:{date:string}){
 const [entries,save]=useRows<RecordDay>('wellness.'+date)
 const [metric,show]=useState<string>('Sono')
 const [range,period]=useState(30)
 const [msg,status]=useState('')
 const data=Array.from({length:range},(_,i)=>{
  const d=offset(date,i+1-range)
  const [weight,waist]=read<number>('weight.'+d)
  const log:RecordDay={...read<RecordDay>('wellness.'+d)[0],Peso:weight,Cintura:waist}
  return {date:pretty(d),value:log[metric]}
 }).filter(r=>Number.isFinite(r.value))
 const unit=all.find(m=>m[0]===metric)?.[1]
 return <>
 <form className={section} onChange={()=>status('')} onSubmit={e=>{
  e.preventDefault()
  const record:RecordDay={}
  new FormData(e.currentTarget).forEach((v,k)=>{if(v!=='')record[k]=Number(v)})
  if(!Object.keys(record).length&&(!entries.length||!confirm('Apagar as medidas e avaliações desta data?')))return
  if(save(Object.keys(record).length?[record]:[]))status('Diário atualizado.')
 }}>
  <h2 className="font-semibold">Sono, bem-estar e medidas</h2>
  <p className="text-sm">Use 1 para muito baixo e 5 para muito alto. Deixe em branco o que não mediu. Peso e cintura vêm da Nutrição.</p>
  <div className="grid grid-cols-2 gap-3">{metrics.map(([label,unit,max])=><label key={label} className="min-w-0 text-sm">{label} ({unit})
    <input className={field} type="number" inputMode="decimal" name={label} min={max===5?1:0} max={max} step={max===5?1:max===24?0.01:0.1} defaultValue={entries[0]?.[label]??''}/>
   </label>)}</div>
  <button className={btn}>Salvar diário</button><p role="status">{msg}</p>
 </form>
 <section className={section}>
  <h2 className="font-semibold">Evolução até {pretty(date)}</h2>
  <div className="flex gap-2"><select className={field} aria-label="Indicador" value={metric} onChange={e=>show(e.target.value)}>{all.map(([m])=><option key={m}>{m}</option>)}</select>
  <select className={field} aria-label="Período" value={range} onChange={e=>period(+e.target.value)}>{[7,30,90,365].map(n=><option key={n} value={n}>{n} dias</option>)}</select></div>
  {data.length?<><p className="text-sm text-teal-900">Último registro · {data[data.length-1].value} {unit} em {data[data.length-1].date}</p>
   <ResponsiveContainer width="100%" height={200}><LineChart data={data}>
    <XAxis dataKey="date" tickFormatter={v=>v.slice(0,5)} fontSize={11}/><YAxis width={48} domain={['auto','auto']} fontSize={12}/>
    <Tooltip/><Line name={metric} dataKey="value" stroke="#0f766e" strokeWidth={2} dot={{r:3}} isAnimationActive={false}/>
   </LineChart></ResponsiveContainer>
   <details><summary className="cursor-pointer">Histórico · {data.length} registros</summary>
   {data.slice().reverse().map(r=><div key={r.date} className="flex justify-between border-t py-2">{r.date}<b>{r.value} {unit}</b></div>)}</details></>:<p>Sem registros nesse período.</p>}
 </section>
 <ProgressSummary date={date}/>
 </>
}
function ProgressSummary({date}:{date:string}){
 const days=90
 const rows=Array.from({length:days},(_,i)=>{const d=offset(date,i+1-days);const w=read<number>('weight.'+d)[0];const sessions=read<{strength?:boolean,lifts?:{sets?:{kg:string,reps:string}[]}[]}>('workout.'+d);const volume=sessions.reduce((sum,s)=>sum+(s.lifts||[]).reduce((a,l)=>a+(l.sets||[]).reduce((v,x)=>v+Number(x.kg||0)*Number(x.reps||0),0),0),0);return {d,w,volume,trained:sessions.length>0}}).filter(r=>Number.isFinite(r.w))
 const first=rows[0],last=rows[rows.length-1]
 const weightDelta=first&&last?last.w-first.w:0
 const weeks=Math.max(1,Math.ceil(days/7)),training=Array.from({length:days},(_,i)=>read<unknown[]>('workout.'+offset(date,i+1-days))).filter(x=>x.length).length
 const weekly=training/weeks, target=weekly>=2?'2–4 sessões/semana':'2–4 sessões/semana'
 const windowStats=(end:string)=>{
  const dates=Array.from({length:28},(_,i)=>offset(end,i-27))
  const weights=dates.map(d=>read<number>('weight.'+d)[0]).filter(Number.isFinite)
  const sessions=dates.flatMap(d=>read<{lifts?:{sets?:{kg:string,reps:string}[]}[]}>('workout.'+d))
  const volume=sessions.reduce((sum,s)=>sum+(s.lifts||[]).reduce((a,l)=>a+(l.sets||[]).reduce((v,x)=>v+Number(x.kg||0)*Number(x.reps||0),0),0),0)
  return {weight:weights.length?weights.reduce((sum,n)=>sum+n,0)/weights.length:null, weighIns:weights.length, workouts:sessions.length, volume}
 }
 const recent=windowStats(date),previous=windowStats(offset(date,-28))
 return <section className={section}><h2 className="font-semibold">Comparativo de evolução</h2>
  <p className="text-sm">Estimativa baseada nos registros do app. Ela acompanha tendência e consistência, sem prometer um resultado físico específico.</p>
  {first&&last?<><div className="grid grid-cols-2 gap-3 text-sm"><div className="rounded-xl bg-slate-50 p-3"><b>Peso</b><br/>{first.w.toLocaleString('pt-BR')} → {last.w.toLocaleString('pt-BR')} kg<br/><span className={weightDelta<=0?'text-teal-700':'text-amber-700'}>{weightDelta>0?'+':''}{weightDelta.toFixed(1)} kg no período</span></div><div className="rounded-xl bg-slate-50 p-3"><b>Treinos</b><br/>{training} dias registrados<br/>{weekly.toFixed(1)} por semana</div></div>
   <p className="text-sm">Para evolução mensurável, mantenha {target}, registre cargas e repetições e compare médias de 7 dias. O resultado esperado depende do objetivo, alimentação, sono e progressão de carga.</p>
   <div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1"><b>Últimas 4 semanas × 4 anteriores</b>
    <p>Treinos: {recent.workouts} × {previous.workouts} · volume registrado: {Math.round(recent.volume).toLocaleString('pt-BR')} × {Math.round(previous.volume).toLocaleString('pt-BR')} kg.</p>
    <p>Peso médio: {recent.weight==null?'sem dados':recent.weight.toFixed(1)+' kg'} × {previous.weight==null?'sem dados':previous.weight.toFixed(1)+' kg'} ({recent.weighIns} e {previous.weighIns} pesagens).</p>
    <p className="text-slate-600">Compare também cintura, recuperação e cargas. Diferenças no volume dependem de quantos treinos foram registrados.</p>
   </div>
   <details><summary className="cursor-pointer">Como interpretar</summary><p className="text-sm mt-2">Queda ou alta isolada pode ser água e horário da pesagem. Observe a tendência de 4 a 8 semanas, cintura e desempenho junto com o peso. Volume de treino é calculado pelas séries com carga e repetições registradas.</p></details>
  </>:<p>Registre pelo menos duas pesagens e alguns treinos para ver o comparativo.</p>}
 </section>
}
function Photos({date}:{date:string}){
 const owner=session()!.owner
 const [dates,list]=useState<string[]>([])
 const [busy,wait]=useState(false)
 const [image,view]=useState('')
 const [msg,status]=useState('')
 const [archive,history]=useState<Archive[]>([])
 const [backup,info]=useState('')
 const [conflicts,showConflicts]=useState<Conflict[]>([])
 const activeSync=useRef(false)
 async function sync(choice?:{conflict:Conflict,keep:'local'|'remote'}){
  if(activeSync.current)return
  if(choice&&!confirm('Escolher como principal a versão '+(choice.keep==='local'?'deste aparelho':'do servidor')+' de '+pretty(choice.conflict.date)+'? A foto anterior continuará no histórico criptografado.'))return
  activeSync.current=true
  wait(true)
  info('Sincronizando fotos criptografadas…')
  try{
   const {conflicts:pending}=await syncPhotos(owner,choice)
   showConflicts(pending)
   if(choice)view('')
   info(pending.length?'Os conflitos precisam da sua escolha. As demais datas foram sincronizadas.':'Fotos sincronizadas com o servidor em '+new Date().toLocaleString('pt-BR')+'.')
  }catch{
   info('Sincronização incompleta. Confira a conexão, a sessão e o espaço disponível. Tente novamente para verificar mudanças em outro aparelho.')
  }finally{
   try{list(await photoDates(owner))}catch{status('Armazenamento local indisponível.')}
   activeSync.current=false
   wait(false)
  }
 }
 const pass=useRef<HTMLInputElement>(null)
 const file=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  let active=true
  void photoDates(owner).then(rows=>{if(active)list(rows)}).catch(()=>status('Armazenamento local indisponível.'))
  function receive(event:Event){
   const data=(event as CustomEvent<Status>).detail
   if(owner!==data.owner||owner!==session()?.owner)return
   history(data.archive)
   showConflicts(data.conflicts)
   info(data.conflicts.length?'Confira os conflitos abaixo.':'Fotos sincronizadas com o servidor.')
   void photoDates(owner).then(rows=>{if(active)list(rows)}).catch(()=>status('Armazenamento local indisponível.'))
  }
  window.addEventListener('photo-synced',receive)
  const retry=()=>{if(active&&syncEnabled(owner))void sync()}
  window.addEventListener('online',retry)
  const timer=setTimeout(retry,0)
  const hide=()=>{view('');if(pass.current)pass.current.value=''}
  document.addEventListener('visibilitychange',hide)
  return ()=>{active=false;window.removeEventListener('photo-synced',receive);clearTimeout(timer);window.removeEventListener('online',retry);document.removeEventListener('visibilitychange',hide)}
 },[owner])
 async function run(action:'save'|'show'|'delete',d:string,old?:Archive){
  const secret=pass.current?.value??''
  if(action!=='delete'&&secret.length<12)return status('Informe a senha da foto com pelo menos 12 caracteres.')
  wait(true);status('');view('')
  try{
   if(action==='save'){
    const selected=file.current?.files?.[0]
    if(!selected)return status('Selecione uma foto.')
    await savePhoto(selected,d,owner,secret)
    if(file.current)file.current.value=''
    status('Foto salva neste aparelho.')
   }else if(action==='delete'){
    if(!confirm('Excluir a foto de '+pretty(d)+'? Uma cópia já sincronizada ficará no histórico. Uma foto somente local será perdida.'))return
    await removePhoto(d,owner)
   }else{
    const src=old?await archivedPhoto(owner,old,secret):await photo(d,owner,secret)
    if(!document.hidden)view(src)
    status('Foto de '+pretty(d))
   }
   list(await photoDates(owner))
   if(action!=='show'&&syncEnabled(owner))await sync()
  }catch{status('Confira a senha, formato da foto e espaço no aparelho.')}
  finally{if(pass.current)pass.current.value='';wait(false)}
 }
 return <section className={section}>
  <h2 className="font-semibold">Fotos privadas</h2>
  <p className="text-sm">Uma foto por data. A foto é criptografada neste navegador. Guarde o original e a senha de cada foto, sem recuperação de senha. A sincronização envia as datas e os arquivos criptografados ao seu servidor, sem a senha. As cópias enviadas entram no próximo backup do banco.</p>
  <p className="text-sm">Sincronizar no topo também envia as fotos criptografadas e recupera as da sua conta. A senha nunca é enviada. Use a senha original para abrir cada foto. As versões anteriores sincronizadas ficam no histórico mesmo após a exclusão da foto principal.</p>
  <button className={btn} disabled={busy} onClick={()=>void sync()}>Sincronizar fotos</button>
  <p className="text-sm" role="status">{backup}</p>
  {conflicts.map(c=><div className="rounded-xl border p-3" key={c.date}>
   <b>Conflito em {pretty(c.date)}</b>
   <p className="text-sm">Neste aparelho · {c.localDeleted?'excluída':'foto salva'} | Servidor · {c.deleted?'excluída':c.revision.endsWith('0000-000000000000')?'sem registro':'outra foto'}</p>
   <button disabled={busy} className="btn btn-secondary p-2" onClick={()=>void sync({conflict:c,keep:'local'})}>Manter versão local</button>
   {!c.revision.endsWith('0000-000000000000')&&<button disabled={busy} className="btn btn-secondary p-2" onClick={()=>void sync({conflict:c,keep:'remote'})}>Usar versão do servidor</button>}
  </div>)}
  <p className="text-sm">{syncEnabled(owner)?'Atualiza ao abrir esta área, salvar, excluir e recuperar a conexão nesta tela.':'Sem sincronização, limpar os dados do navegador apaga as fotos locais.'}</p>
  <input ref={pass} className={field} type="password" autoComplete="new-password" placeholder="Senha da foto · 12 caracteres ou mais"/>
  {!dates.includes(date)&&<><label className="block">JPEG, PNG ou WebP até 15 MB<input type="file" ref={file} className={field} accept="image/jpeg,image/png,image/webp"/></label>
   <button disabled={busy} className={btn} onClick={()=>run('save',date)}>Salvar foto</button></>}
  <p role="status">{msg}</p>
  {image&&<><button className="p-2 text-teal-800" onClick={()=>view('')}>Ocultar foto</button><img className="max-h-96 mx-auto" src={image} alt="Evolução corporal"/></>}
  {archive.length>0&&<details>
   <summary className="cursor-pointer">Histórico criptografado · {archive.length}</summary>
   {archive.map(a=><div key={a.date+a.revision} className="border-b py-2 text-sm">
    {pretty(a.date)} · arquivada em {new Date(a.archivedAt).toLocaleString('pt-BR')}
    <button className="text-teal-800 p-2" disabled={busy} onClick={()=>run('show',a.date,a)}>Abrir versão</button>
   </div>)}
  </details>}
  {dates.map(d=><div key={d} className="flex justify-between border-t items-center">{pretty(d)}
    <button disabled={busy} className="text-teal-800 p-2" onClick={()=>run('show',d)}>Abrir</button>
    <button disabled={busy} className="text-rose-700 p-2" onClick={()=>run('delete',d)}>Excluir</button>
  </div>)}
 </section>
}
