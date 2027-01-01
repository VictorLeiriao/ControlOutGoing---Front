import Report from '../components/Report'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {Goal,assets,day,ledger,offset,pretty,progress,read,summary} from '../services/pocket'
import {money,useRows} from '../services/personal'
import {useAssets} from '../components/Portfolio'
import DiarySync from '../components/DiarySync'
import {ageAt,maxPurchaseValue,monthlyRate,monthsWithoutYield,projectedDate,projectPurchase,purchaseGoalError,purchaseMilestones} from '../services/purchaseGoal'

const panel='bg-white border rounded-2xl p-4 space-y-3'
const input='block w-full min-w-0 p-3 border bg-white rounded-xl'
const btn='btn btn-primary p-3'
const page='max-w-2xl mx-auto space-y-4 pb-20'
const blank={kind:'Patrimônio',id:'',title:'',amount:0,target:0,deposit:0,unit:''}
const units:Record<string,string>={'Patrimônio':'R$','Compra':'R$','Treinos':'dias nos últimos 7','Água':'ml hoje','Proteína':'g hoje'}
export function Goals(){
 useAssets()
 const [goals,save]=useRows<Goal>('goals')
 const [g,set]=useState<Goal|null>(()=>new URLSearchParams(location.search).get('abrir')==='nova'?blank:null)
 const [open,setOpen]=useState<string|null>(null)
 const [goalError,setGoalError]=useState('')
 const bank=assets()
 return <div className={page}><h1 className="font-bold text-2xl">Central de metas</h1>
 <div className="bg-teal-900 text-white p-5 rounded-2xl space-y-3">
 <p>{goals.filter(item=>(progress(item)??0)>=item.target).length} de {goals.length} metas atingidas</p>
 {bank.month&&<p>Patrimônio em {pretty(bank.month)} · {money(bank.total)}</p>}
 <button className="btn p-3 bg-white text-teal-900" onClick={()=>{setGoalError('');set(blank)}}>+ Nova meta</button></div>
 {g&&<form className={panel} onSubmit={e=>{
  e.preventDefault()
  if(!g.title.trim()){setGoalError('Informe o nome da meta.');return}
  const error=g.kind==='Compra'?purchaseGoalError(g):!Number.isFinite(g.target)||g.target<=0?'Informe um objetivo válido.':null
  if(error){setGoalError(error);return}
  const next={...g,unit:units[g.kind]||g.unit,id:g.id||crypto.randomUUID()}
  if(save([...goals.filter(x=>x.id!==g.id),next])){setGoalError('');set(null)}
 }}>
 <label className="block">Tipo<select className={input} value={g.kind} onChange={e=>set({...blank,id:g.id,kind:e.target.value})}>
 {Object.keys(units).concat(['Pessoal','Estudos','Profissional','Saúde']).map(t=><option key={t}>{t}</option>)}</select></label>
 <label className="block">Nome da meta<input className={input} placeholder="Ex.: Casa nova ou quitar imóvel" required maxLength={100} value={g.title} onChange={e=>set({...g,title:e.target.value})}/></label>
 {!units[g.kind]&&<><input required className={input} aria-label="Unidade da meta" placeholder="Unidade, por exemplo livros" value={g.unit} onChange={e=>set({...g,unit:e.target.value})}/>
 <label className="block">Progresso atual<input className={input} type="number" min="0" step="0.01" value={g.amount} onChange={e=>set({...g,amount:+e.target.value})}/></label></>}
 {g.kind==='Compra'&&<label className="block">Valor já reservado em R$<input className={input} type="number" min="0" max={maxPurchaseValue} step="0.01" value={g.amount||''} onChange={e=>set({...g,amount:+e.target.value})}/></label>}
 <label className="block">Objetivo em {units[g.kind]||g.unit}<input required className={input} type="number" min={g.kind==='Treinos'?1:0.01} max={g.kind==='Treinos'?7:g.kind==='Compra'?maxPurchaseValue:undefined} step={g.kind==='Treinos'?1:0.01} value={g.target||''} onChange={e=>set({...g,target:+e.target.value})}/></label>
 {(g.kind==='Patrimônio'||g.kind==='Compra')&&<label className="block">Aporte mensal em R$ (opcional)<input className={input} type="number" min="0" max={g.kind==='Compra'?maxPurchaseValue:undefined} step="0.01" value={g.deposit||''} onChange={e=>set({...g,deposit:+e.target.value})}/></label>}
 {g.kind==='Compra'&&<><label className="block">Data de nascimento (opcional, para mostrar sua idade na conquista)<input className={input} type="date" max={day()} value={g.birthDate||''} onChange={e=>set({...g,birthDate:e.target.value})}/></label><p className="text-sm">Simulação com rendimento fixo de 6% ao mês, aplicado antes do aporte mensal. É uma hipótese editável pelos valores acima, não uma previsão garantida.</p>{g.target>0&&<PurchaseDetails goal={g} compact/>}</>}
 {goalError&&<p role="alert" className="text-sm text-red-700">{goalError}</p>}
 <button className={btn}>Salvar meta</button> <button type="button" className="p-3" onClick={()=>{setGoalError('');set(null)}}>Cancelar</button></form>}
 {goals.map(x=>{
  const n=progress(x)
  const fmt=(v:number)=>x.kind==='Patrimônio'||x.kind==='Compra'?money(Math.round(v*100)):v.toLocaleString('pt-BR')+' '+(units[x.kind]||x.unit)
  const left=Math.max(0,x.target-(n||0))
  return <section className={panel} key={x.id}><strong>{x.title}</strong>
  {n===null?<Link to="/patrimonio" className="block">Cadastre um saldo patrimonial</Link>:<>
  <p>{fmt(n)} de {fmt(x.target)}</p>
  <progress className="w-full accent-teal-600" aria-label={`Progresso da meta ${x.title}`} value={Math.min(Math.max(n,0),x.target)} max={x.target}/>
  <p>{left?'Faltam '+fmt(left):'Meta atingida!'}</p>
  {x.kind==='Compra'&&<p>{Math.min(100,Math.max(0,(n||0)/x.target*100)).toLocaleString('pt-BR',{maximumFractionDigits:1})}% do valor já reservado</p>}
  {left>0&&x.deposit>0&&x.kind!=='Compra'&&<p>{Math.ceil(Math.round(left*100)/Math.round(x.deposit*100))} aportes de {fmt(x.deposit)} a partir do saldo registrado, sem rendimentos ou retiradas.</p>}</>}
  {x.kind==='Compra'&&<><button className="btn btn-secondary p-3" aria-expanded={open===x.id} aria-controls={`purchase-${x.id}`} onClick={()=>setOpen(open===x.id?null:x.id)}>{open===x.id?'Ocultar detalhes':'Ver simulação'}</button>{open===x.id&&<div id={`purchase-${x.id}`}><PurchaseDetails goal={x}/></div>}</>}
  <button className={btn} onClick={()=>{setGoalError('');set(x);document.querySelector('main')?.scrollTo(0,0)}}>Editar progresso</button>
  <button className="p-3 text-red-700" onClick={()=>{if(confirm('Excluir a meta?')&&save(goals.filter(y=>x.id!==y.id)))set(null)}}>Excluir</button></section>
 })}
 <p className="text-sm">Metas de acompanhamento não mudam as referências do perfil nutricional. Atualize os registros pessoais em Editar progresso.</p>
 <DiarySync/></div>
}
function PurchaseDetails({goal,compact=false}:{goal:Goal,compact?:boolean}){
 const result=projectPurchase(goal)
 const when=result.months===null?null:projectedDate(result.months)
 const age=when&&goal.birthDate?ageAt(goal.birthDate,when):null
 const noYield=monthsWithoutYield(goal)
 return <div className="rounded-xl bg-teal-50 p-4 space-y-2 text-sm" role="status">
 <strong>Simulação da compra</strong>
 <p>Valor atual: {money(Math.round(goal.amount*100))} · Objetivo: {money(Math.round(goal.target*100))}</p>
 <p>Progresso reservado: {Math.min(100,Math.max(0,goal.amount/goal.target*100)).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</p>
 {when&&result.months!==null?<><p>{result.months===0?'Meta já atingida':`Prazo estimado: ${result.months} meses (${Math.floor(result.months/12)} anos e ${result.months%12} meses)`}.</p><p>Previsão: {when.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}{age!==null?` · você terá cerca de ${age} anos`:''}.</p>{!compact&&<p>Total aportado: {money(Math.round(result.contributions*100))} · Rendimentos simulados: {money(Math.round(result.yield*100))}.</p>}</>:<p>{goal.amount===0&&goal.deposit===0?'Sem valor inicial ou aporte mensal, a meta não é alcançada.':'A meta não é alcançada nos próximos 100 anos com esses valores.'}</p>}
 {!compact&&<><p>Sem rendimentos: {noYield===null?'não atingida apenas com os aportes informados em 100 anos':`${noYield} meses`}. Compare os dois prazos antes de planejar a compra.</p><div><strong>Marcos estimados</strong><ol className="grid grid-cols-2 gap-2 mt-2">{purchaseMilestones(goal).map(item=><li className="rounded-lg bg-white p-2" key={item.percent}>{item.percent}% · {item.months===null?'sem prazo':item.months===0?'já alcançado':projectedDate(item.months).toLocaleDateString('pt-BR',{month:'short',year:'numeric'})}</li>)}</ol></div></>}
 <p className="text-slate-600">Hipótese: {(monthlyRate*100).toLocaleString('pt-BR')}% ao mês (aprox. {((Math.pow(1+monthlyRate,12)-1)*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}% ao ano), constante, sem impostos, inflação ou retiradas. Atualize o valor reservado e o aporte para recalcular.</p>
 </div>
}
export function Notes(){
 const [notes,save]=useRows<{id:string,text:string,date:string}>('notes')
 const [text,set]=useState('')
 return <div className={page}><h1 className="text-2xl font-semibold">Anotações</h1>
 <form className={panel} onSubmit={e=>{e.preventDefault();if(text.trim()&&save([{id:crypto.randomUUID(),text:text.trim(),date:day()},...notes]))set('')}}>
 <textarea className={input} aria-label="Ideia ou lembrete" maxLength={2000} placeholder="Ideia ou lembrete" required value={text} onChange={e=>set(e.target.value)}/>
 <button className={btn}>Salvar anotação</button></form>
 {notes.map(n=><article key={n.id} className={panel}><small>{n.date?pretty(n.date):'Data não informada'}</small><p className="break-words whitespace-pre-wrap">{n.text}</p><button onClick={()=>confirm('Excluir anotação?')&&save(notes.filter(x=>x.id!==n.id))}>Excluir</button></article>)}
 <DiarySync/></div>
}
export function Weekly(){
 useAssets()
 const [weeks,select]=useState(0)
 const monday=offset(day(),-((new Date().getDay()+6)%7)-7*weeks)
 const end=weeks?offset(monday,6):day()
 const [finance,set]=useState('Consultando…')
 useEffect(()=>{
  let active=true
  set('Consultando…')
  ledger(monday,end).then(r=>{
   if(active)set('Rendas '+money(r.income)+' · Gastos '+money(r.expense)+'\nSaldo '+money(r.balance)+' · Aportes '+(r.invest===null?'indisponíveis':money(r.invest)))
  }).catch(()=>{if(active)set('Dados financeiros indisponíveis. Reconecte e tente novamente.')})
  return ()=>{active=false}
 },[monday,end])
 const targets=read<Goal>('goals')
 return <div className={page}><h1 className="font-bold text-2xl">Resumo semanal</h1>
 <div className="bg-teal-900 text-white p-4 rounded-2xl"><p>{pretty(monday)} a {pretty(end)}</p>
 <div className="flex justify-between mt-3"><button onClick={()=>select(weeks+1)}>← Anterior</button><button disabled={!weeks} className="disabled:opacity-40" onClick={()=>select(weeks-1)}>Próxima →</button></div></div>
 <Report start={monday} end={end}/>
 {[['Finanças',finance],...summary(end,monday)].map(([title,body])=><article key={title} className={panel}><strong>{title}</strong><p className="whitespace-pre-line">{body}</p></article>)}
 <Link className="block text-primary-700" to="/metas">Metas atuais · {targets.filter(g=>(progress(g)??0)>=g.target).length} de {targets.length} atingidas →</Link>
 <p className="text-sm">Atualizado ao abrir, de segunda a domingo. O saldo é renda menos gastos. Dados offline podem estar incompletos. O cronograma usa a rotina atual para reconstruir a semana.</p></div>
}
