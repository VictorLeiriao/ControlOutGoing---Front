import {useEffect,useState} from 'react'
import {useRows} from '../services/personal'
import {day,norm,offset,pretty,read} from '../services/pocket'
import {Entry,input,btn} from './Diary'
import {dishes} from '../services/dishes'
import api from '../services/ApiService'
import {session} from '../services/expenseQueue'
import {flushFamilySpace,queueFamilyRows,queuedFamilyRows} from '../services/familySync'
import {defaultModules,enabled,Modules} from '../services/modules'

type Recipe={id:string,title:string,items:Entry[]}
type Plan={id:string,date:string,meal:string,recipe:Recipe,servings:number}
const meals=['Café da manhã','Almoço','Jantar','Lanche']
const fmt=(g:number)=>g.toLocaleString('pt-BR',{maximumFractionDigits:1})
const detail=(items:Entry[])=>items.map(item=>item.name+' '+fmt(item.grams)+' g').join(' · ')
const portions=(plan:Plan)=>plan.recipe.items.map(item=>({...item,meal:plan.meal,grams:+(item.grams*plan.servings).toFixed(2)}))
const edible=(rows:Entry[])=>rows.filter(r=>r.name!=='Água bebida')

type Props={date:string,rows:Entry[],save:(rows:Entry[])=>boolean}
export default function MealPlanner(props:Props){
 const [week,change]=useState(props.date)
 return <details className="bg-white rounded-2xl border p-4 space-y-3">
  <summary className="font-semibold cursor-pointer text-teal-800">Repetir refeição · Receitas e compras</summary>
  <label className="block">Semana das compras<input type="date" className={input} value={week} onChange={e=>{if(e.target.value)change(e.target.value)}}/></label>
  <Planner key={week} {...props} week={week}/>
 </details>
}
function Planner({week,date,rows,save}:Props&{week:string}){
 const monday=offset(week,-((new Date(week+'T12:00:00').getDay()+6)%7))
 const [recipes,store]=useRows<Recipe>('recipes')
 const [moduleRows]=useRows<Modules>('modules')
 const familyEnabled=enabled({...defaultModules,...moduleRows[0]},'family')
 const [plan,write]=useRows<Plan>('mealPlan.'+monday)
 const [dateFrom,from]=useState(offset(date,-1))
 const [meal,select]=useState('Almoço')
 const [draft,set]=useState<Entry[]>([])
 const [query,search]=useState('')
 const [msg,status]=useState('')
 const [recipeId,choose]=useState('')
 const [servings,portion]=useState('1')
 const [dest,to]=useState(week)
 const [title,name]=useState('')
 const [spaces,spacesSet]=useState<{id:string,name:string,role:string}[]>([])
 const [familySpace,spaceSet]=useState('')
 useEffect(()=>{let active=true;api.authenticatedRequest<{id:string,name:string,role:string}[]>('/family').then(list=>{if(active){spacesSet(list.filter(s=>s.role==='owner'||s.role==='editor'));spaceSet(list.find(s=>s.role==='owner'||s.role==='editor')?.id||'')}}).catch(()=>{});return()=>{active=false}},[])
 const previous=edible(read<Entry>('nutrition.'+dateFrom)).filter(r=>r.meal===meal)
 const recipe=recipes.find(r=>r.id===recipeId)
 const matches=query.trim().length>1?dishes(query).slice(0,8):[]
 const shopping=new Map<string,number>()
 plan.forEach(p=>portions(p).forEach(item=>shopping.set(item.name,(shopping.get(item.name)||0)+item.grams)))
 async function shareShopping(){
  const owner=session()?.owner
  if(!owner||!familySpace||!shopping.size)return
  try{
   const data=await api.authenticatedRequest<{documents:{name:string,body:string}[]}>(`/family/${familySpace}`)
   const base:{id:string,title:string,date:string,quantity?:string,unit?:string,mealPlanWeek?:string}[]=JSON.parse(data.documents.find(d=>d.name==='shopping')?.body||'[]')
   const current=(queuedFamilyRows(owner,familySpace,'shopping') as typeof base|null)||base
   const next=[...current]
   for(const [item,grams] of shopping){
    if(next.some(row=>row.mealPlanWeek===monday&&norm(row.title)===norm(item)))continue
    next.push({id:crypto.randomUUID(),title:item,date:monday,quantity:fmt(grams),unit:'g',mealPlanWeek:monday})
   }
   if(next.length===current.length){status('Os ingredientes desta semana já estão na lista familiar.');return}
   queueFamilyRows(owner,familySpace,'shopping',base,next)
   status('Ingredientes salvos na fila familiar. Sincronizando…')
   try{await flushFamilySpace(familySpace);status('Ingredientes na lista de compras da família.')}catch{status('Ingredientes na fila familiar. Abra Família ou Central de sincronização para reenviar.')}
  }catch{status('Abra Família e confirme a conexão antes de enviar os ingredientes.')}
 }
 const add=(items:Entry[])=>{
  if(!items.length||!confirm('Adicionar ao diário de '+pretty(date)+'?\n'+detail(items)))return
  if(save([...rows,...items]))status('Registrado em '+pretty(date)+'. Confira o consumo do dia.')
 }
 const planned={id:'',date:dest,meal,recipe:recipe!,servings:Number(servings)}
 const ok=recipe&&planned.servings>=0.1&&planned.servings<=100
 const card='rounded-2xl bg-slate-50 p-3 space-y-3'
 return <>
  <label className="block">Tipo de refeição<select className={input} value={meal} onChange={e=>select(e.target.value)}>{meals.map(s=><option key={s}>{s}</option>)}</select></label>
  <section className={card}>
   <h3 className="font-semibold">Repetir {meal.toLowerCase()}</h3>
   <label className="block">Copiar do dia<input type="date" max={offset(date,-1)} className={input} value={dateFrom} onChange={e=>from(e.target.value)}/></label>
   <p className="text-sm">{detail(previous)||'Nenhum alimento nesse horário.'}</p>
   <button className={btn} disabled={!previous.length||dateFrom>=date} onClick={()=>add(previous)}>Repetir em {pretty(date)}</button>
  </section>
  <details className={card}>
   <summary className="font-semibold cursor-pointer">Criar receita por porção</summary>
   <input className={input} placeholder="Nome da receita" maxLength={80} value={title} onChange={e=>name(e.target.value)}/>
   <button className="text-teal-800" onClick={()=>set(edible(rows).filter(r=>r.meal===meal))}>Usar ingredientes do {meal.toLowerCase()} de {pretty(date)}</button>
   <input className={input} placeholder="Buscar ingrediente ou prato" value={query} onChange={e=>search(e.target.value)}/>
   {matches.map((item,i)=><button key={i} className="text-left block py-2 border-b" onClick={()=>{set([...draft,{...item,grams:100}]);search('')}}>+ {item.name}</button>)}
   {draft.map((item,i)=><div key={i} className="flex items-end gap-2"><label className="min-w-0 flex-1">{item.name} (g)
    <input type="number" className={input} min="0.1" max="10000" step="0.1" value={item.grams||''} onChange={e=>set(draft.map((r,j)=>i===j?{...r,grams:+e.target.value}:r))}/></label>
    <button className="p-3 text-rose-700" onClick={()=>set(draft.filter((_,j)=>j!==i))}>Retirar</button></div>)}
   <button className={btn} disabled={!title.trim()||!draft.length||draft.some(r=>r.grams<0.1||r.grams>10000)} onClick={()=>{
    if(recipes.some(r=>norm(r.title)===norm(title)))return alert('Escolha um nome diferente.')
    const id=crypto.randomUUID()
    if(store([...recipes,{id,title:title.trim(),items:draft}])){set([]);name('');choose(id);status('Receita salva.')}
   }}>Salvar receita</button>
  </details>
  {!!recipes.length&&<section className={card}>
    <label className="block">Minhas receitas<select className={input} value={recipeId} onChange={e=>choose(e.target.value)}>
    <option value="">Escolha</option>{recipes.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
    {recipe&&<>
     <label className="block">Porções<input className={input} type="number" min="0.1" max="100" step="0.1" value={servings} onChange={e=>portion(e.target.value)}/></label>
     <p className="text-sm">{detail(portions(planned))}</p>
     <button disabled={!ok} className={btn} onClick={()=>add(portions(planned))}>Registrar em {pretty(date)}</button>
     <label className="block">Planejar para<select className={input} value={dest} onChange={e=>to(e.target.value)}>
      {Array.from({length:7},(_,i)=>offset(monday,i)).map(d=><option key={d} value={d}>{pretty(d)}</option>)}
     </select></label>
     <button disabled={!ok} className={btn} onClick={()=>{if(write([...plan,{...planned,id:crypto.randomUUID()}]))status('Incluído no planejamento de '+pretty(dest)+'.')}}>Planejar {meal.toLowerCase()}</button>
     <button className="block py-2 text-rose-700" onClick={()=>{if(confirm('Excluir receita? Os planos existentes serão mantidos.')&&store(recipes.filter(r=>r.id!==recipe.id)))choose('')}}>Excluir receita</button>
    </>}
  </section>}
  <p role="status" className="text-sm text-teal-800">{msg}</p>
  <h3 className="font-semibold">Semana de {pretty(monday)}</h3>
  <p className="text-xs">Para lançar o consumo de um plano, abra a data correspondente no diário. Planejar não altera seu consumo.</p>
  {[...plan].sort((a,b)=>a.date.localeCompare(b.date)).map(p=><div className="border-t pt-2" key={p.id}>
   <b>{pretty(p.date)} · {p.meal}</b><p className="break-words">{p.recipe.title} × {fmt(p.servings)}</p>
   {p.date===date&&date<=day()&&<button className="text-teal-800 p-2" onClick={()=>add(portions(p))}>Lançar consumo</button>}
   <button className="text-rose-700 p-2" onClick={()=>write(plan.filter(item=>item.id!==p.id))}>Retirar do plano</button>
  </div>)}
  <h3 className="font-semibold">Lista de compras da semana</h3>
  <p className="text-xs">{shopping.size?'Pesos das receitas, sem conversão para ingredientes crus.':'Planeje uma receita para calcular os ingredientes.'}</p>
  {familyEnabled&&!!spaces.length&&!!shopping.size&&<div className="flex flex-wrap items-end gap-2"><label className="text-sm">Enviar ingredientes para<select className={input} value={familySpace} onChange={e=>spaceSet(e.target.value)}>{spaces.map(space=><option key={space.id} value={space.id}>{space.name}</option>)}</select></label><button className={btn} onClick={()=>void shareShopping()}>Adicionar à lista familiar</button></div>}
  {[...shopping].map(([item,g])=><label className="flex gap-2 items-center" key={item+g}><input type="checkbox" className="accent-teal-700"/>{item} · {fmt(g)} g</label>)}
 </>
}
