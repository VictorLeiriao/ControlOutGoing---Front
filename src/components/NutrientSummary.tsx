import type {Entry,Food} from './Diary'
import {labels,limits,Profile,targets,total,recomp} from '../services/nutrients'

const fmt=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:2})
const refs=[
 ['OMS · açúcares livres, gorduras, sódio e potássio','https://www.who.int/news-room/fact-sheets/detail/healthy-diet'],
 ['FDA · açúcares totais e adicionados','https://www.fda.gov/food/nutrition-facts-label/added-sugars-nutrition-facts-label'],
 ['Health Canada · necessidades de energia e nutrientes','https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables.html'],
 ['NIH · proteína e desempenho esportivo','https://ods.od.nih.gov/factsheets/ExerciseAndAthleticPerformance-HealthProfessional/'],
 ['Morton et al. · revisão sobre treino de força e proteína','https://pubmed.ncbi.nlm.nih.gov/28698222/'],
 ['NIH · magnésio','https://ods.od.nih.gov/factsheets/Magnesium-HealthProfessional/'],
 ['NIH · vitamina C','https://ods.od.nih.gov/factsheets/VitaminC-HealthProfessional/']
]
export function FoodInfo({food}:{food:Food}){
 const source=food.source||(food.name.includes('USDA')?'USDA':food.name.includes('Open Food Facts')?'Open Food Facts':'Origem não registrada')
 return <details className="text-xs space-y-2 py-1">
  <summary className="text-teal-800 cursor-pointer">{food.estimated?'Estimativa · ':''}{source}{food.custom?.length?' · com ajustes manuais':''}</summary>
  {food.sourceUrl?.startsWith('https://')&&<a className="underline" href={food.sourceUrl} target="_blank" rel="noopener noreferrer">Ver fonte</a>}
  {food.ingredients?.length?<p>Ingredientes por 100 g · {food.ingredients.map(x=>x.name+' '+fmt(x.grams)+' g').join(', ')}</p>:null}
  <p>Valores por 100 g ou 100 ml conforme a fonte. Traço indica dado ausente.</p>
  {labels.map((name,i)=><div key={name} className="flex justify-between gap-2"><span>{name}{food.custom?.includes(i)?' · manual':''}</span><b>{food.v[i]==null?'—':fmt(food.v[i]!)}</b></div>)}
 </details>
}
export function LabelFields({food,onChange}:{food:Food,onChange:(next:Food)=>void}){
 return <details className="rounded-xl border p-3 text-sm">
  <summary className="cursor-pointer">Completar pelo rótulo</summary>
  <p className="my-2">Use valores por 100 g. Para líquidos por 100 ml, informe também a quantidade consumida em ml. Deixe em branco o que desconhece. Informe açúcares livres somente se conhecidos.</p>
  <div className="grid grid-cols-2 gap-2">
  {labels.map((label,i)=><label className="min-w-0" key={label}>{label}
   <input className="input" type="number" min="0" max={label.endsWith('(g)')?100:100000} step="any" placeholder="Sem dado" value={food.v[i]??''} onChange={e=>{
    const v=labels.map((_,k)=>food.v[k]??null)
    v[i]=e.target.value===''?null:Number(e.target.value)
    onChange({...food,v,custom:[...new Set([...(food.custom||[]),i])]})
   }}/>
  </label>)}
  </div>
 </details>
}
export function NutrientSummary({rows,profile}:{rows:Entry[],profile?:Profile}){
 const t=profile&&targets(profile)
 const kcal=t?.values[0]
 const nutrition=(i:number)=>{
  const {value,missing}=total(rows,i)
  const goal=t?.values[i]
  const limit=limits.includes(i)
  const alert=limit&&goal&&value!=null&&value>=goal
  return <div key={i} className="space-y-1">
   <div className="flex justify-between gap-2 text-sm">
    <span>{labels[i]}</span>
    <b className={alert?'text-rose-700':''}>{value==null?'—':fmt(value)+(missing?'*':'')}{goal?' / '+(limit?'< ':'')+fmt(goal):''}</b>
   </div>
   {goal&&value!=null?<progress aria-label={labels[i]} className={'w-full h-2 '+(alert?'accent-rose-600':limit?'accent-amber-500':'accent-teal-600')} value={Math.min(value,goal)} max={goal}/>:null}
   {alert?<p className="text-xs text-rose-700">O valor registrado atingiu ou passou da referência.</p>:null}
   {missing>0&&<details className="text-xs text-gray-600">
    <summary className="cursor-pointer">{value==null?'Sem dados':'* Parcial'} · {missing} de {rows.length} sem informação</summary>
    <p>{rows.filter(r=>r.v[i]==null).map(r=>r.name).join(' · ')}</p>
   </details>}
   {t&&(i===2||i===3)&&<p className="text-xs">Faixa diária · {i===2?t.carbs:t.fat}</p>}
  </div>
 }
 return <section className="rounded-2xl bg-white border p-4 space-y-3">
  <h2 className="font-semibold">Consumo do dia</h2>
  {t&&profile?<p className="text-sm">{profile.goal} · manutenção estimada em {fmt(t.maintenance)} kcal/dia. Referências calculadas com {fmt(kcal||0)} kcal {profile.energy?'informadas no perfil':'de manutenção'}.</p>:<p className="text-sm">Salve o perfil para calcular as referências de consumo.</p>}
  {t&&profile&&<div className="text-sm rounded-xl bg-teal-50 p-3 space-y-2">
   {profile.goal===recomp?<p>Recomposição · {profile.protein?'Proteína personalizada.':+profile.level>0?'A estimativa de 1,6 g/kg supõe treino regular de força.':'Sem atividade, usamos 0,8 g/kg de proteína.'}</p>:
    profile.goal==='Manter peso'?<p>Manutenção · compare sua energia registrada com a referência do perfil.</p>:
    <p>{profile.goal} · {profile.energy?'Use a meta energética definida para este objetivo.':'Sem uma meta definida, exibimos manutenção. O objetivo sozinho não determina o tamanho de um déficit ou superávit seguro.'}</p>}
   <p>O objetivo muda a meta de energia quando você a personaliza. Açúcares livres e gorduras seguem os mesmos percentuais em todos os objetivos, por isso os limites em gramas mudam com as calorias. Sódio e potássio não dependem das calorias.</p>
  </div>}
  {[0,1,2,3,4].map(nutrition)}
  <h3 className="font-semibold pt-2">Açúcares</h3>
  {[9,10,11].map(nutrition)}
  <p className="text-xs">O total inclui os açúcares naturais e adicionados. Não há meta universal para o total. Os livres incluem os adicionados e os presentes em mel, xaropes e sucos. Não some as três linhas.</p>
  {kcal?<p className="text-xs">A OMS orienta manter os livres abaixo de 10% da energia. A referência inclui os adicionados e vale para ambos em conjunto. Reduzir a 5% ou menos ({fmt(kcal*.05/4)} g) pode trazer benefício adicional. O valor no rótulo de adicionados pode não cobrir todos os livres.</p>:null}
  <h3 className="font-semibold pt-2">Limites de gordura e sódio</h3>
  {[12,13,7].map(nutrition)}
  <p className="text-xs">Saturadas e trans usam referências de 10% e 1% da energia. Os limites são tetos, sem necessidade de preenchê-los.</p>
  <h3 className="font-semibold pt-2">Minerais, vitamina C e água</h3>
  {[5,6,14,15,16,8].map(nutrition)}
  <details className="text-xs space-y-2">
   <summary className="cursor-pointer font-semibold">Cálculos e fontes</summary>
   <p>Estimativas por porção. Dados ausentes não são tratados como zero. Valores parciais podem subestimar o consumo. Carboidratos usam 45–65% da energia e gorduras 20–35%. Usamos 4 kcal por grama de carboidratos ou açúcares e 9 por grama de gordura.</p>
   <p>As referências usam o perfil atual, inclusive em dias passados. A meta energética para perda ou ganho deve ser informada com orientação profissional. Em recomposição com atividade física, 1,6 g/kg é uma estimativa inicial dentro da faixa para treino regular.</p>
   <p>Valores gerais para adultos saudáveis, sem gestação ou amamentação. Potássio se refere a alimentos. Doenças, medicamentos ou restrições alimentares podem exigir outras metas.</p>
   {refs.map(([title,url])=><a key={url} href={url} target="_blank" rel="noopener noreferrer" className="block underline">{title}</a>)}
  </details>
 </section>
}
