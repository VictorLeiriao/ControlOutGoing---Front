import ProductLibrary from '../components/ProductLibrary'
import NutritionLabel from '../components/NutritionLabel'
import MealPlanner from '../components/MealPlanner'
import {Link} from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useRows } from '../services/personal'
import {usdaTerm} from '../services/usdaSearch'
import {ownDishes} from '../services/ownDishes'
import {dishes} from '../services/dishes'
import {targets,base,recomp,Profile,usdaNutrients,total,changeGoal} from '../services/nutrients'
import {NutrientSummary,FoodInfo,LabelFields} from '../components/NutrientSummary'

import { Food,Entry,History,Scanner,water } from '../components/Diary'
import DiarySync from '../components/DiarySync'
const section='bg-white rounded-2xl border p-4 space-y-3'
const input='block min-w-0 w-full border rounded-lg p-3 bg-white'
const button='btn btn-primary p-3'
const fmt=(x:number)=>x.toLocaleString('pt-BR',{maximumFractionDigits:1})
const today=()=>new Date().toLocaleDateString('sv-SE')
type Result={fdcId:number,description:string,foodNutrients:{nutrientId:number,value:number}[]}
async function usda(term:string):Promise<Food[]>{
 const res=await fetch('https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&dataType=Foundation,SR%20Legacy,Survey%20%28FNDDS%29&pageSize=15&query='+encodeURIComponent(usdaTerm(term)),{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
 if(!res.ok) throw Error()
 return (await res.json()).foods.map((f:Result)=>{
  return {name:f.description+' · USDA',source:'USDA FoodData Central',sourceUrl:'https://fdc.nal.usda.gov/food-details/'+f.fdcId+'/nutrients',v:usdaNutrients(f.foodNutrients)}
 })
}

export default function Nutrition(){
 useEffect(()=>{
  const key=new URLSearchParams(location.search).get('abrir')
  if(!key||!['peso','agua','alimento'].includes(key))return
  const el=document.getElementById(key)
  if(el instanceof HTMLDetailsElement)el.open=true
  el?.scrollIntoView({block:'start'})
 },[])
 const [date,setDate]=useState(today)
 const [selected,select]=useState('')
 useEffect(()=>{
  const timer=setInterval(()=>setDate(today()),10000)
  return ()=>clearInterval(timer)
 },[])
 return <><label className="block max-w-2xl mx-auto mb-3">Data do diário<input type="date" className={input} max={date} value={selected||date} onChange={e=>select(e.target.value===date?'':e.target.value)}/></label><Diary key={selected||date} date={selected||date}/></>
}

function Diary({date}:{date:string}){
 const [profiles,saveProfile]=useRows<Profile>('nutrition.profile')
 const [p,set]=useState({...base,...profiles[0]})
 const [rows,save]=useRows<Entry>('nutrition.'+date)
 const [favorites,favorite]=useRows<Food>('favorites')
 const [meal,category]=useState('Café da manhã')
 const [q,search]=useState('')
 const [remote,results]=useState<Food[]>([])
 const [msg,status]=useState('')
 const [food,choose]=useState<Food>()
 const [grams,size]=useState('100')
 const target=profiles[0]&&targets(profiles[0])
 const found=q.trim().length>=2?[...favorites.filter(f=>f.name.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())),...ownDishes(q.trim()),...dishes(q.trim())].slice(0,8):[]
 const fields=(k:keyof typeof base,label:string,min:number,max:number,options?:string[],optional=false)=>
 <label className="text-sm min-w-0">{label}{options?
 <select className={input} required value={p[k]} onChange={e=>set(k==='goal'?changeGoal(p,e.target.value):{...p,[k]:e.target.value})}>
 <option value="">Escolha</option>{options.map((s,i)=><option key={s} value={k==='level'?i:s}>{s}</option>)}</select>:
 <input className={input} type="number" inputMode="decimal" min={min} max={max} step={k==='age'?1:0.1} required={!optional} value={p[k]} onChange={e=>set(k==='goal'?changeGoal(p,e.target.value):{...p,[k]:e.target.value})}/>}</label>
 return <div className="max-w-2xl mx-auto space-y-4 pb-20">
 <h1 className="text-2xl font-bold">Nutrição e água</h1>
 <p className="text-sm">Diário · {date.split('-').reverse().join('/')} · Salvo neste aparelho. Sincronize para ter uma cópia no servidor.</p>
 <details className={section} open={!target}>
 <summary className="font-semibold cursor-pointer">Perfil e metas {profiles[0]&&'· '+profiles[0].goal}</summary>
 <p className="text-sm">Estimativas para adultos saudáveis de 19 anos ou mais, fora da gestação e amamentação. Para perder ou ganhar peso, informe a meta orientada por profissional. Sem ajuste, usamos manutenção.</p>
 <form className="grid grid-cols-2 gap-3" onSubmit={e=>{e.preventDefault();if(saveProfile([p]))e.currentTarget.closest('details')!.open=false}}>
 {fields('age','Idade',19,120)}{fields('sex','Sexo da fórmula',0,0,['M','F'])}
 {fields('height','Altura (cm)',80,260)}{fields('weight','Peso (kg)',25,500)}
 {fields('level','Atividade',0,0,['Inativo','Pouco ativo','Ativo'])}{fields('goal','Objetivo',0,0,['Manter peso','Perder peso','Ganhar peso',recomp])}
 {p.goal===recomp&&<fieldset className="col-span-2 grid grid-cols-2 gap-3 rounded-xl bg-teal-50 p-3 min-w-0">
 <legend className="font-semibold text-teal-900">Perder gordura e ganhar massa muscular</legend>
 <p className="col-span-2 text-sm">Escolha o peso que gostaria de manter com mais definição. Pode ser igual ao atual. O peso sozinho não indica quanto é músculo ou gordura.</p>
 {fields('targetKg','Peso desejado (kg)',25,500)}
 {fields('targetWaist','Meta de cintura (cm), opcional',30,300,undefined,true)}
 <label className="col-span-2 text-sm">Dias de treino de força por semana
 <select className={input} value={p.strengthDays} onChange={e=>set({...p,strengthDays:e.target.value})}>
 {[1,2,3,4,5,6,7].map(n=><option key={n}>{n}</option>)}</select></label>
 <p className="col-span-2 text-sm">Para adultos ativos em treino regular, a referência inicial é 1,6 g de proteína por kg do perfil. Se inativo, permanece em 0,8 g/kg. Ajuste abaixo com orientação profissional. Não há corte automático de calorias.</p>
 </fieldset>}
 <p className="col-span-2 text-sm">Metas de energia e proteína são salvas separadamente para cada objetivo. A água vale para todos.</p>
 {fields('energy','Energia (kcal)',1,20000,undefined,true)}{fields('protein','Proteína (g)',1,1000,undefined,true)}
 {fields('water','Água total (ml)',1,20000,undefined,true)}
 <button className={button}>Salvar perfil</button></form></details>
 {profiles[0]?.goal===recomp&&target&&<section className={section}>
 <h2 className="font-semibold text-teal-900 text-lg">Meu plano de recomposição</h2>
 <div className="grid grid-cols-2 gap-2 text-sm">
 {['Energia (kcal)','Proteína (g)'].map((label,i)=><div key={i} className="bg-teal-50 rounded-xl p-3">
 {label}<strong className="block text-lg">{total(rows,i).value==null?'—':fmt(total(rows,i).value!)}{total(rows,i).missing?'*':''} / {fmt(target.values[i]!)}</strong>
 {total(rows,i).value!=null&&<progress className="w-full accent-teal-700" value={total(rows,i).value!} max={target.values[i]!}/>}
 </div>)}</div>
 <p className="text-sm">Valores registrados no dia · {profiles[0].energy?'energia personalizada':'manutenção estimada'} · {profiles[0].protein?'proteína personalizada':'proteína pelo peso do perfil'}. Alimentos sem dados deixam o total parcial.</p>
 <ol className="list-decimal pl-5 space-y-2 text-sm">
 <li>Distribua os treinos de força pela semana, trabalhando os principais grupos musculares. Registre exercício, carga e repetições.</li>
 <li>Registre as refeições e acompanhe o consumo de proteína ao longo do dia.</li>
 <li>Uma vez por semana, meça a cintura nas mesmas condições. Compare a tendência com o peso e o desempenho nos treinos ao longo de várias semanas.</li>
 </ol>
 <p className="text-xs">Não há garantia de perda localizada na barriga. Confirme as metas com um nutricionista, especialmente se tiver alguma condição de saúde.</p>
 </section>}
 <section className="rounded-2xl bg-teal-800 text-white p-5 space-y-3">
 <h2 id="agua">Água bebida · <b>{fmt(rows.filter(r=>r.name==='Água bebida').reduce((s,r)=>s+r.grams,0))} ml</b></h2>
 <div className="flex gap-2">{[200,300,500].map(n=><button key={n} className="rounded-lg bg-white text-teal-900 p-2 text-sm font-semibold" onClick={()=>save([...rows,water(n)])}>+ {n} ml</button>)}</div>
 <p className="text-sm">Água total inclui alimentos e bebidas. Não é uma meta extra de água pura.</p>
 </section>
 <Link className="block text-teal-800 py-2" to="/saude">Evolução corporal, sono e humor →</Link>
 <MealPlanner date={date} rows={rows} save={save}/>
 <History date={date} rows={rows} plan={profiles[0]?.goal===recomp?profiles[0]:undefined}/>
 <NutritionLabel foods={favorites} save={favorite}/>
 <ProductLibrary foods={favorites} save={favorite}/>
 <Scanner foods={favorites} pick={choose} query={s=>{choose(undefined);search(s);results([])}}/>
 <section className={section}>
 <h2 id="alimento" className="font-semibold">Adicionar alimento</h2>
 <select className={input} aria-label="Refeição" value={meal} onChange={e=>category(e.target.value)}>
 {['Café da manhã','Almoço','Jantar','Lanche'].map(s=><option key={s}>{s}</option>)}</select>
 {favorites.map(f=><button key={f.name} className="text-left text-teal-800 p-1" onClick={()=>choose(f)}>★ {f.name}</button>)}
 <input className={input} placeholder="Ex. arroz cozido" value={q} onChange={e=>{search(e.target.value);choose(undefined);results([]);status('')}}/>
 <p className="text-xs">Busca local de pratos e ingredientes, incluindo a TACO, 4ª ed. NEPA/Unicamp (2011) · <a className="underline" href="https://github.com/IgorFZ/taco-br">Dados</a>. O USDA recebe a busca somente ao tocar no botão. A tradução automática cobre pratos e ingredientes comuns. Confira o preparo nos resultados em inglês.</p>
 <button className="btn btn-secondary p-3" disabled={q.trim().length<2||msg==='Buscando…'} onClick={async e=>{
 const el=e.currentTarget.parentElement!.querySelector('input')!
 const term=q.trim()
 status('Buscando…')
 try{const items=await usda(term);if(el.value.trim()===term){results(items);status(items.length?'':'Nenhum resultado online.')}}
 catch{if(el.value.trim()===term)status('USDA indisponível ou limite atingido. Use a busca local.')}
 }}>Buscar no USDA{q.trim().length>=2&&' · '+usdaTerm(q)}</button>
 <p role="status">{msg}</p>
 {!food&&[...remote,...found].map((f,i)=><button className="block text-left border-b pb-2 w-full" key={i} onClick={()=>choose(f)}>{f.name} · {f.v[0]??'—'} kcal/100 g{f.estimated?' · estimativa':''}</button>)}
 {food&&<form className="space-y-3" onSubmit={e=>{e.preventDefault()
  const [sugar,added,free]=food.v.slice(9,12)
  if(sugar!=null&&(added!=null&&added>sugar||free!=null&&free>sugar)||added!=null&&free!=null&&added>free){
   status('Confira os açúcares. Os adicionados fazem parte dos livres e ambos estão incluídos nos totais.');return
  }
  if(save([...rows,{...food,grams:+grams,meal}])){choose(undefined);search('');results([]);status('');size('100')}}}>
 <strong>{food.name}</strong>
 <FoodInfo food={food}/>
 <LabelFields food={food} onChange={choose}/>
 <button className="block text-teal-800" type="button" onClick={()=>favorite(favorites.some(f=>f.name===food.name)?favorites.filter(f=>f.name!==food.name):[...favorites,food])}>{favorites.some(f=>f.name===food.name)?'★ Remover dos favoritos':'☆ Favoritar'}</button><label className="block">Porção comestível (g)<input className={input} type="number" min="0.1" max="10000" step="0.1" required value={grams} onChange={e=>size(e.target.value)}/></label>
 <p>{food.v[0]==null?'Energia indisponível':fmt(food.v[0]*+grams/100)+' kcal'}</p>
 <button className={button}>Registrar</button> <button type="button" onClick={()=>choose(undefined)}>Trocar</button></form>}
 </section>
 <NutrientSummary rows={rows} profile={profiles[0]}/>
 <section className={section}><h2 className="font-semibold">Registros · {rows.length}</h2>
 {rows.map((r,i)=><div className="flex justify-between gap-3" key={i}><div className="min-w-0 break-words">{r.meal&&r.meal+' · '}{r.name} · {r.grams} {r.name==='Água bebida'?'ml':'g'}{r.name!=='Água bebida'&&<FoodInfo food={r}/>}</div><button className="text-red-700"  onClick={()=>save(rows.filter((_,j)=>i!==j))}>Remover</button></div>)}</section><DiarySync/>
 </div>
}


