import {useEffect,useState} from 'react'
import {keys,prefix,saveDocument} from '../services/diarySync'
import {useRows} from '../services/personal'
import DiarySync from '../components/DiarySync'

type SetRow={kg:string,reps:string,effort?:string,done?:boolean}
type Lift={name:string,group:string,sets:SetRow[]}
export type Session={name:string,minutes:number,strength?:boolean,detail?:string,lifts?:Lift[]}
export const groups=['Peito','Costas','Pernas','Glúteos','Ombros','Bíceps','Tríceps','Abdômen','Outro']
const norm=(s:string)=>s.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')
const kg=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:2})+' kg'
const fmt=(date:string)=>date.split('-').reverse().join('/')
const today=()=>new Date().toLocaleDateString('sv-SE')
const blank=():Lift=>({name:'',group:'',sets:[{kg:'',reps:''}]})
const peak=(l:Lift)=>Math.max(...l.sets.map(s=>+s.kg))
const volume=(l:Lift)=>l.sets.reduce((v,s)=>v+Number(s.kg)*Number(s.reps),0)
const format=(l:Lift)=>l.sets.map(s=>s.reps+' × '+kg(+s.kg)+(s.effort?' ('+s.effort+')':'')).join(' · ')
const panel='rounded-2xl border bg-white p-4 space-y-3'
const field='block w-full min-w-0 border rounded-lg p-3 bg-white text-base'
const primary='btn btn-primary px-4 py-3'
const secondary='btn btn-secondary px-3 py-3'
const minor='py-2 text-primary-700 text-sm font-medium'

export default function Training(){
 const [date,select]=useState(()=>{
  const day=new URLSearchParams(location.search).get('dia')||''
  return /^\d{4}-\d\d-\d\d$/.test(day)&&day<=today()&&new Date(day+'T12:00:00').toLocaleDateString('sv-SE')===day?day:today()
 })
 const [dirty,mark]=useState(false)
 const drafts=Object.keys(localStorage).filter(k=>k.startsWith(prefix()+'gymdraft.')&&!k.endsWith(date)&&localStorage.getItem(k)!=='[]').sort().reverse()
 function go(day:string){
  if(!day||day>today()||day===date)return
  if(dirty&&!confirm('Trocar de data? Seu rascunho ficará neste aparelho na data original.'))return
  mark(false);select(day)
 }
 return <div className="max-w-2xl mx-auto space-y-4 pb-20">
  <h1 className="text-2xl font-bold">Meus treinos</h1>
  <label className="block">Data do treino<input className={field} type="date" max={today()} value={date} onChange={e=>go(e.target.value)}/></label>
  {drafts.map(k=><button key={k} className={secondary} onClick={()=>go(k.slice(-10))}>Retomar treino de {fmt(k.slice(-10))}</button>)}
  <Journal key={date} date={date} go={go} mark={mark}/>
  <DiarySync/>
 </div>
}

function Rest({until,stop}:{until:number,stop:()=>void}){
 const [now,tick]=useState(Date.now)
 useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(timer)},[])
 const seconds=Math.max(0,Math.ceil((until-now)/1000))
 return <aside className="sticky top-0 z-10 p-4 rounded-xl bg-teal-900 text-white flex justify-between items-center">
 <strong className="text-xl">{seconds?'Descanso · '+seconds+' s':'Descanso concluído'}</strong>
 <button type="button" onClick={stop}>Fechar</button></aside>
}

function Journal({date,go,mark}:{date:string,go:(s:string)=>void,mark:(b:boolean)=>void}){
 const [sessions,save]=useRows<Session>('workout.'+date)
 const cache=prefix()+'gymdraft.'+date
 const [resume]=useState(()=>{const value=JSON.parse(localStorage.getItem(cache)||'null');return Array.isArray(value)?value[0]:value})
 const [draft,set]=useState<Session|null>(resume?.draft||null)
 const [gym,mode]=useState<boolean>(resume?.gym??false)
 const [rest,seconds]=useState<number>(resume?.rest||90)
 const [until,clock]=useState<number>(resume?.until||0)
 const [error,warn]=useState('')
 const [original,remember]=useState<string>(resume?.original||'')
 const [index,edit]=useState<number>(resume?.index??-1)
 useEffect(()=>{
  mark(!!draft)
  try{
   if(draft)saveDocument(cache,JSON.stringify([{draft,index,gym,rest,until,original}]))
   else if(localStorage.getItem(cache))saveDocument(cache,'[]')
   warn('')
  }catch{warn('Sem espaço para salvar o rascunho neste aparelho.')}
 },[cache,draft,index,gym,rest,until,original,mark])
 const [selected,select]=useState('')
 const [status,message]=useState('')
 const root=prefix()+'workout.'
 const history=keys().filter(k=>k.startsWith(root)&&k.slice(root.length)<=date).sort().reverse().flatMap(k=>{
  const day=k.slice(root.length)
  const entries:Session[]=day===date?sessions:JSON.parse(localStorage.getItem(k)||'[]')
  return entries.map((s,i)=>({...s,day,i})).reverse()
 })
 const movements=history.flatMap(s=>(s.lifts||[]).map(l=>({...l,day:s.day,i:s.i})))
 const names=[...new Map(movements.map(l=>[norm(l.name),l.name])).values()]
 const records=movements.filter(l=>norm(l.name)===norm(names.includes(selected)?selected:names[0]||''))
 const progress=records.slice().sort((a,b)=>a.day.localeCompare(b.day))
 const earliest=progress[0],latest=progress[progress.length-1]
 const last=new Map<string,string>()
 for(const lift of movements)if(!last.has(lift.group))last.set(lift.group,lift.day)
 const previous=new Date(date+'T12:00:00')
 previous.setDate(previous.getDate()-1)
 const cutoff=previous.toLocaleDateString('sv-SE')
 const candidates=history.filter(s=>s.lifts?.length).map(s=>({...s,recent:s.lifts!.map(l=>last.get(l.group)!).sort().pop()!}))
  .filter(s=>s.recent<cutoff&&!s.lifts!.some(l=>l.group==='Outro')).sort((x,y)=>x.recent.localeCompare(y.recent))
 const pick=candidates[0]
 const lifts=draft?.lifts||[]
 function start(s:Session,i=-1){
  remember(i>=0?JSON.stringify(s):'')
  set(i>=0?s:{...s,lifts:s.lifts?.map(l=>({...l,sets:l.sets.map(({reps,kg})=>({reps,kg}))}))});edit(i);mark(true);message('')
 }
 function reset(){clock(0);mode(false);set(null);edit(-1);mark(false)}
 function modify(i:number,patch:Partial<Lift>){
  set({...draft!,lifts:lifts.map((l,j)=>i===j?{...l,...patch}:l)})
 }
 function change(i:number,j:number,patch:Partial<SetRow>){
  modify(i,{sets:lifts[i].sets.map((s,k)=>k===j?{...s,...patch}:s)})
 }
 return <>
 {!draft&&latest&&<section className={panel}><h2 className="font-semibold">Progressão por exercício</h2><select className={field} aria-label="Exercício para comparar" value={names.includes(selected)?selected:names[0]} onChange={e=>select(e.target.value)}>{names.map(n=><option key={n}>{n}</option>)}</select><p className="text-sm">{progress.length} registros · primeira sessão {fmt(earliest.day)} · última {fmt(latest.day)}</p><div className="grid grid-cols-2 gap-2 text-sm"><p>Maior carga<br/><b>{kg(peak(earliest))} → {kg(peak(latest))}</b></p><p>Volume registrado<br/><b>{Math.round(volume(earliest))} → {Math.round(volume(latest))} kg × rep.</b></p></div><p className="text-sm">Na próxima sessão, tente manter a execução e progredir gradualmente em carga ou repetições. Compare o mesmo exercício e número semelhante de séries.</p></section>}
 {!draft&&<section className="bg-slate-900 text-white p-5 rounded-2xl space-y-3">
  <h2 className="font-semibold text-lg">Treino do dia</h2>
  <p>{sessions.length} registros · {sessions.reduce((n,s)=>n+s.minutes,0)} min · {sessions.reduce((n,s)=>n+(s.lifts?.length||0),0)} exercícios detalhados</p>
  <button className="btn bg-white text-slate-900 p-3" onClick={()=>start({name:'',minutes:0,strength:true,lifts:[blank()]})}>+ Novo treino</button>
 </section>}
 <p role="status" className="text-teal-800">{status}</p>
 {error&&<p role="alert">{error}</p>}
 {draft&&until>0&&<Rest until={until} stop={()=>clock(0)}/>}
 {draft&&<form className={panel+(gym?' gym-mode':'')} onSubmit={e=>{
  e.preventDefault()
  if(!draft.name.trim()||lifts.some(l=>!l.name.trim())){message('Preencha o nome do treino e dos exercícios.');return}
  if(index>=0&&JSON.stringify(sessions[index])!==original){message('Este treino mudou em outro lugar. Salve como novo ou cancele.');return}
  if(gym&&lifts.some(l=>l.sets.some(r=>!r.done))&&!confirm('Incluir também as séries não marcadas como feitas?'))return
  const item={...draft,name:draft.name.trim(),lifts:lifts.map(l=>({...l,name:l.name.trim()}))}
  if(save(index<0?[...sessions,item]:sessions.map((s,i)=>i===index?item:s))){
   const prs=lifts.filter(l=>{
    const prior=movements.filter(m=>norm(m.name)===norm(l.name)&&!(m.day===date&&m.i===index))
    return prior.length>0&&peak(l)>Math.max(...prior.map(peak))
   })
   select(lifts[0].name);reset();message('Treino salvo em '+fmt(date)+'. '+prs.map(l=>'Recorde em '+l.name+' · '+kg(peak(l))).join(' · '))
  }
 }}>
  <h2 className="font-semibold text-lg">{index<0?'Novo treino':'Editar treino'}</h2>
  <label className="block font-semibold"><input type="checkbox" checked={gym} onChange={e=>mode(e.target.checked)}/> Modo academia</label>
  <p className="text-xs">Rascunho automático neste aparelho até salvar ou cancelar.</p>
  {gym&&<label className="block">Descanso após cada série<select className={field} value={rest} onChange={e=>seconds(+e.target.value)}>{[30,45,60,90,120,180].map(n=><option key={n} value={n}>{n} segundos</option>)}</select></label>}
  <label className="block">Nome do treino<input className={field} required maxLength={80} placeholder="Ex. A · Peito e tríceps" value={draft.name} onChange={e=>set({...draft,name:e.target.value})}/></label>
  <label className="block">Duração em minutos<input className={field} required min="1" max="1440" type="number" inputMode="numeric" value={draft.minutes||''} onChange={e=>set({...draft,minutes:+e.target.value})}/></label>
  <p className="bg-teal-50 p-3 text-sm rounded-lg"><b>Carga total sem a barra.</b> Some os dois lados. Com 20 kg de cada lado, registre 40 kg. Para dois halteres, some o par. Use 0 para peso corporal sem carga extra.</p>
  <datalist id="moves">{names.map(n=><option key={n} value={n}/>)}</datalist>
  {lifts.map((l,i)=>{
   const previous=movements.find(m=>norm(m.name)===norm(l.name)&&!(m.day===date&&m.i===index))
   return <fieldset key={i} className="min-w-0 space-y-3 rounded-xl bg-slate-50 p-3">
    <legend className="font-semibold">Exercício {i+1}</legend>
    <input className={field} list="moves" required maxLength={80} aria-label={'Exercício '+(i+1)} placeholder="Ex. Supino reto" value={l.name} onChange={e=>{
     const name=e.target.value
     modify(i,{name,group:movements.find(m=>norm(m.name)===norm(name))?.group||l.group})
    }}/>
    <select className={field} required aria-label={'Grupo muscular '+(i+1)} value={l.group} onChange={e=>modify(i,{group:e.target.value})}>
     <option value="">Grupo muscular</option>{groups.map(g=><option key={g}>{g}</option>)}
    </select>
    {previous&&<p className="text-sm text-teal-800">Última vez em {fmt(previous.day)} · {format(previous)}</p>}
    {previous&&<p className="text-sm">{previous.sets.every(s=>s.effort==='Fácil')?'Último treino marcado como fácil. Revise se quer progredir em repetições ou carga.':previous.sets.some(s=>s.effort==='Difícil')?'Houve séries difíceis. Revise a execução e a recuperação antes de progredir.':'Compare as repetições com a última carga e registre o esforço.'}</p>}
    {l.sets.map((s,j)=><div key={j} className="space-y-2"><div className="flex gap-2 items-end">
      <span className="pb-3">{j+1}ª</span>
      <label className="min-w-0 text-sm">Repetições<input className={field} required type="number" min="1" max="999" inputMode="numeric" value={s.reps} onChange={e=>change(i,j,{reps:e.target.value})}/></label>
      <label className="min-w-0 text-sm">Total (kg)<input className={field} required type="number" min="0" max="3000" step="0.01" inputMode="decimal" value={s.kg} onChange={e=>change(i,j,{kg:e.target.value})}/></label>
      {l.sets.length>1&&<button type="button" className="p-2 text-red-700" aria-label={'Excluir série '+(j+1)} onClick={()=>modify(i,{sets:l.sets.filter((_,k)=>k!==j)})}>×</button>}
    </div>
    <div className="flex gap-2">
     <select aria-label={'Esforço da série '+(j+1)} className={field} value={s.effort||''} onChange={e=>change(i,j,{effort:e.target.value})}>
      <option value="">Esforço</option><option>Fácil</option><option>Moderado</option><option>Difícil</option>
     </select>
     {gym&&<button type="button" disabled={!+s.reps||s.kg===''} className={s.done?secondary:primary} onClick={()=>{change(i,j,{done:!s.done});clock(s.done?0:Date.now()+rest*1000)}}>{s.done?'✓ Feita':'Concluir série'}</button>}
    </div></div>)}
    <div className="flex flex-wrap justify-between"><button type="button" className={minor} onClick={()=>modify(i,{sets:[...l.sets,{kg:l.sets[l.sets.length-1].kg,reps:l.sets[l.sets.length-1].reps}]})}>+ Repetir série</button>
    {lifts.length>1&&<button type="button" className="text-red-700 text-sm" onClick={()=>set({...draft,lifts:lifts.filter((_,k)=>i!==k)})}>Remover exercício</button>}</div>
   </fieldset>
  })}
  <button className={secondary} type="button" onClick={()=>set({...draft,lifts:[...lifts,blank()]})}>+ Outro exercício</button>
  <input className={field} maxLength={200} aria-label="Observação" placeholder="Observação opcional" value={draft.detail||''} onChange={e=>set({...draft,detail:e.target.value})}/>
  <div className="flex gap-3"><button className={primary}>Salvar treino</button>{index>=0&&<button type="button" className={minor} onClick={()=>edit(-1)}>Salvar como novo</button>}<button type="button" className={minor} onClick={reset}>Cancelar</button></div>
 </form>}
 {sessions.map((s,i)=><article key={i} className={panel}>
   <b className="break-words">{s.name} · {s.minutes} min</b>
   {s.lifts?.map((l,j)=><div key={j} className="border-t pt-2 text-sm"><b>{l.name}</b> · {l.group}<p>{format(l)}</p></div>)}
   {!!s.lifts?.length&&<p>Volume · {kg(s.lifts.reduce((n,l)=>n+volume(l),0))} (carga × repetições)</p>}
   {s.detail&&<p>{s.detail}</p>}
   {!draft&&<div className="flex gap-4">{!!s.lifts?.length&&<button className={minor} onClick={()=>start(s,i)}>Editar</button>}
    <button className="text-red-700 text-sm" onClick={()=>{if(confirm('Excluir este treino?')&&save(sessions.filter((_,j)=>i!==j)))message('Treino excluído.')}}>Excluir</button></div>}
 </article>)}
 {!draft&&<section className="rounded-2xl p-4 bg-teal-50 space-y-2">
  <h2 className="font-semibold text-teal-950">Sugestão pelo histórico</h2>
  {pick?<><strong className="block">{pick.name}</strong>
   <p className="text-sm">{pick.lifts!.map(l=>l.name).join(' · ')}</p>
   <p className="text-sm">Entre suas fichas, estes grupos estão há mais tempo sem registro. Último registro de um deles em {fmt(pick.recent)}.</p>
   <button className={primary} onClick={()=>start({name:pick.name,minutes:pick.minutes,lifts:pick.lifts,strength:true})}>Usar como modelo</button></>:
   <p className="text-sm">Registre treinos com grupos musculares. A sugestão reutiliza uma ficha anterior, excluindo grupos registrados hoje ou ontem e a categoria Outro.</p>}
  <p className="text-xs">A ordem usa datas registradas. Confira sua recuperação e ajuste as cargas antes de repetir.</p>
 </section>}
 {!!names.length&&<section className={panel}>
  <h2 className="text-lg font-semibold">Minhas cargas</h2>
  <select className={field} aria-label="Histórico por exercício" value={names.includes(selected)?selected:names[0]} onChange={e=>select(e.target.value)}>{names.map(n=><option key={n}>{n}</option>)}</select>
  {records.length>0&&<>
   <p>Maior carga total · <b>{kg(Math.max(...records.map(peak)))}</b></p>
   {records.map((l,i)=><div key={i} className="border-t pt-2">
    <p className="text-sm">{fmt(l.day)} · {format(l)}</p>
    <progress className="w-full accent-teal-600" value={peak(l)} max={Math.max(1,...records.map(peak))}/>
   </div>)}
  </>}
 </section>}
 <details className={panel}><summary className="font-semibold">Treinos anteriores</summary>
 {history.filter(s=>s.day<date).map((s,i)=><div className="border-t pt-2" key={i}>
  <button className={minor} onClick={()=>go(s.day)}>{fmt(s.day)} · {s.name} · {s.minutes} min</button>
  <p className="text-sm">{s.lifts?.map(l=>l.name).join(' · ')} {s.detail}</p>
  {!draft&&!!s.lifts?.length&&<button className={secondary} onClick={()=>start({name:s.name,strength:true,lifts:s.lifts,minutes:s.minutes})}>Repetir ficha</button>}
 </div>)}
 </details>
 </>
}
