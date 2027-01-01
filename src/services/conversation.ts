import {agenda,day,intake,norm,offset,pretty,read} from './pocket'
import {Habit,scheduled,completed} from './habits'
import {money} from './personal'
import api from './ApiService'

import type {Entry,Food} from '../components/Diary'
import {dishes} from './dishes'
import {labels,total,targets,limits,Profile} from './nutrients'

const nutrientNames=labels.map(l=>l.split(' (')[0])
const units=labels.map(l=>l.match(/\(([^)]+)\)/)?.[1]||'')
const nutrients=[/\b(?:energia|calorias?|kcal)\b/,/\bproteinas?\b/,/\b(?:carboidratos?|carbos?)\b/,/\b(?:lipidios?|gorduras?(?! (?:saturad|trans)))\b/,/\bfibras?\b/,/\bcalcio\b/,/\bferro\b/,/\bsodio\b/,/\bagua total\b/,/\bacucar(?:es)?\b(?! (?:adicionad|livre))/,/\badicionad[oa]s?\b/,/\blivres?\b/,/\bsaturad[ao]s?\b/,/\btrans\b/,/\bpotassio\b/,/\bmagnesio\b/,/\bvitamina c\b/]
const sugars=[9,10,11]
const decimal=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:2})
function amount(n:number,index:number){
 return (n>0&&n<0.01?'< 0,01':decimal(n))+' '+units[index]
}
export function portions(food:Food,grams:number,indices=nutrientNames.map((_,i)=>i)){
 return indices.map(i=>{
  const n=food.v[i]
  return nutrientNames[i]+' · '+(n==null||!Number.isFinite(n)?'sem dado':amount(n*grams/100,i))
 }).join('\n')
}
function aggregate(rows:Entry[],i:number){
 const {value,missing}=total(rows,i)
 if(value==null)return nutrientNames[i]+' · sem dado'
 return nutrientNames[i]+' · '+amount(value,i)+(missing?' (parcial, '+missing+' sem dado)':'')
}
export function nutritionQuery(text:string):string|undefined{
 const q=norm(text).replace(/[?!.]+$/,'')
 if(/^(?:agend|anot|cri|nova |novo |registr|lemb|comi |bebi |tomei |meta |conclu|gastei |paguei |comprei |meu gasto|quanto (?:eu )?gastei)|\b(?:orcamento|custo|despesa|gastos|custa|preco|reais|renda|dinheiro)\b/.test(q))return
 const overview=/\b(?:nutrientes|nutricao|tabela nutricional|resumo nutricional|valores nutricionais|informacoes nutricionais)\b/.test(q)
 let indices=overview?nutrientNames.map((_,i)=>i):nutrients.flatMap((re,i)=>re.test(q)?[i]:[])
 if(/\bmacros?\b/.test(q))indices=[0,1,2,3]
 if(!indices.length||(!overview&&!/\bacucar(?:es)?\b/.test(q)&&indices.every(i=>[10,11,12,13].includes(i))&&!/\bgorduras?\b/.test(q)))return
 if(/\bfalta/.test(q)&&indices.length===1&&indices[0]===1)return
 if(!/^(?:quanto|quanta|quais|qual|o que|como|total|consumo|resumo|meu|minha|hoje|ontem|tabela|valores|informacoes|nutri|tem |macros?|passei|excedi|ultrapassei|consumi|ingeri|ja consumi|ja ingeri|eu consumi)/.test(q)&&!nutrients.some(re=>re.exec(q)?.index===0))return
 if(!overview&&indices.includes(9)&&!indices.some(i=>[10,11].includes(i)))indices=[...new Set(indices.flatMap(i=>i===9?sugars:[i]))]
 const amountInQuestion=q.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gramas?)\b\s*(?:d[aeo]\s+)?(.+)/)
 const byName=q.match(/(?:\btem (?:a |o |um |uma |na |no |em )?|(?:acucar(?:es)?|sodio|calorias?|fibras?|proteinas?|macros?|nutrientes|nutricional) (?:na|no|em|da|do|de) (?:uma? |o |a )?)(.+)/)
 const dish=(amountInQuestion?.[3]||byName?.[1]||'').replace(/^(um |uma |a |o )/,'').trim()
 if(dish&&!/^(?:ontem|hoje|essa semana|esta semana|7 dias|meu dia|dia|semana|ultima semana|ultimos sete dias|ultimos 7 dias)$/.test(dish)&&!/\b(?:ingeri|consumi|comi|bebi|tomei|meu consumo)\b/.test(q)){
  const grams=amountInQuestion?Number(amountInQuestion[1].replace(',','.'))*(amountInQuestion[2]==='kg'?1000:1):100
  if(!Number.isFinite(grams)||grams<=0||grams>10000)return 'Confira a porção. Use gramas, por exemplo “Quanto açúcar tem em 200 g de nhoque com carne moída?”'
  const found=dishes(dish)
  if(!found.length)return 'Não encontrei o alimento “'+dish+'”. Confira o nome em Nutrição.'
  const food=found[0]
  const choices=found.length>1?'Outras opções · '+found.slice(1,4).map(r=>r.name).join(', '):''
  return [food.name+' · '+decimal(grams)+' g',portions(food,grams,indices),food.estimated?'Estimativa da receita. O preparo pode alterar os valores.':'',food.source||'',choices].filter(Boolean).join('\n')
 }
 const previous=/semana (?:anterior|passada)|ultima semana/.test(q)
 const weekday=(new Date().getDay()+6)%7
 const count=previous||/ultimos (?:7|sete) dias/.test(q)?7:/semana/.test(q)?1+weekday:1
 const end=previous?offset(day(),-1-weekday):q.includes('ontem')?offset(day(),-1):day()
 const dates=Array.from({length:count},(_,i)=>offset(end,-i))
 const all=dates.flatMap(d=>read<Entry>('nutrition.'+d))
 const entries=dates.map(d=>read<Entry>('nutrition.'+d).filter(r=>r.name!=='Água bebida'))
 const foods=entries.flat()
 if(!foods.length&&(!all.length||!indices.includes(8)))return 'Nenhuma refeição registrada '+(count===1?'em '+pretty(end):'no período consultado')+'.'
 const lines=indices.map(i=>aggregate(i===8?all:foods,i))
 const profile=read<Profile>('nutrition.profile')[0]
 if(profile&&count===1&&/^[012]$/.test(profile.level)){
  const goal=targets(profile).values
  for(const i of indices.filter(i=>limits.includes(i))){
   if(goal[i]!=null&&goal[i]!>0)lines.push('Referência superior do perfil · '+nutrientNames[i].toLowerCase()+' · '+amount(goal[i]!,i))
  }
 }
 if(/(?:devo|posso|limite|excedi|ultrapassei|recomendad)/.test(q))lines.unshift('Consumo registrado. Este resumo não define limites individuais.')
 const drinks=dates.reduce((s,d)=>s+intake(d).ml,0)
 if(indices.includes(8))lines.push('Desse total, água bebida · '+decimal(drinks)+' ml')
 const sugar=indices.find(i=>sugars.includes(i))
 if(sugar!=null){
  const contributions=foods.filter(r=>Number.isFinite(r.v[sugar])).map(r=>({name:r.name,n:r.v[sugar]!*r.grams/100})).filter(r=>r.n>0).sort((a,b)=>b.n-a.n)
  if(contributions.length)lines.push('Maiores porções registradas em '+nutrientNames[sugar].toLowerCase()+' · '+contributions.slice(0,3).map(r=>r.name+' ('+amount(r.n,sugar)+')').join(', '))
  if(indices.includes(9)&&indices.includes(10))lines.push('Os tipos de açúcar se sobrepõem. Não some as linhas nem compare o total com o limite de livres ou adicionados.')
 }
 if(foods.some(f=>f.custom?.length))lines.push('Inclui valores corrigidos pelo usuário.')
 if(foods.some(f=>f.estimated))lines.push('Inclui estimativas de receitas.')
 return [(count===1?pretty(end):pretty(dates[count-1])+' a '+pretty(end)+' · '+entries.filter(r=>r.length).length+' com refeições')+' · '+foods.length+' itens',...lines].join('\n')
}

export const help='Em Registros você pode perguntar “Quanto gastei com mercado este mês?”, “Como foi meu sono?” ou “O que falta hoje?”. Em Nutrição, pergunte “Quanto açúcar consumi hoje?” ou “Quais nutrientes tem em 200 g de nhoque com carne moída?”. Para salvar algo, experimente “Agendar consulta amanhã às 15h” ou “Anotar comprar frutas” e confirme. Use Menu para lançar gastos. Toque em Conversa para discutir ideias com a IA local, sem alterar seus dados.'

// Only aggregate counts are included. No names, descriptions, or finance data.
export function snapshot(){
 const today=day()
 const tasks=agenda(today)
 const habits=read<Habit>('habits').filter(h=>scheduled(h,today))
 const d=intake(today)
 const volume=read<{goal:number}>('hydration')[0]?.goal
 const sleep=read<Record<string,number>>('wellness.'+today)[0]?.Sono
 return [
  'Hoje, '+pretty(today),
  'Agenda · '+tasks.filter(t=>t.done).length+' de '+tasks.length+' concluídas',
  'Hábitos · '+habits.filter(h=>completed(h)).length+' de '+habits.length+' concluídos',
  'Treinos registrados · '+read('workout.'+today).length,
  'Água registrada · '+d.ml+' ml'+(volume?' de '+volume+' ml':''),
  aggregate(read<Entry>('nutrition.'+today).filter(r=>r.name!=='Água bebida'),9),
  'Sono · '+(sleep==null?'sem registro':sleep+' h')
 ].join('\n')
}
function sleepReport(){
 const days=Array.from({length:7},(_,i)=>offset(day(),-i))
 const sleep=days.map(d=>read<Record<string,number>>('wellness.'+d)[0]?.Sono).filter(Number.isFinite)
 if(!sleep.length)return 'Sem registros de sono nos últimos sete dias. Abra Saúde → Evolução para informar a duração.'
 return 'Sono nos últimos sete dias · '+sleep.length+' dias com dados. Média de '+(sleep.reduce((a,b)=>a+b,0)/sleep.length).toLocaleString('pt-BR',{maximumFractionDigits:1})+' h. Último registro · '+sleep[0]+' h.'
}
export function offlineIdea(text:string){
 const q=norm(text)
 const nutrition=nutritionQuery(text)
 if(nutrition)return nutrition
 if(/sono|dormi/.test(q))return sleepReport()
 if(/ideias|suger|organiz|priori|rotina|dia|falta hoje|agora|amanha|planej|tarefa|habit/.test(q)){
  const date=q.includes('amanha')?offset(day(),1):day()
  const pending=agenda(date).filter(t=>!t.done)
  const habits=read<Habit>('habits').filter(h=>scheduled(h,date)&&!completed(h,date))
  const clock=new Date().toTimeString().slice(0,5)
  const upcoming=pending.find(t=>date!==day()||t.time>=clock)
  const overdue=pending.filter(t=>date===day()&&t.time<clock)
  return [pretty(date),
   upcoming?'Próxima atividade · '+upcoming.time+' '+upcoming.title:'Sem próximos horários na agenda.',
   overdue.length?'Revise '+overdue.length+' atividade(s) em atraso em Hoje.':'',
   habits.length?'Hábitos pendentes · '+habits.map(h=>h.title).join(', '):'Nenhum hábito pendente nesse dia.'
  ].filter(Boolean).join('\n')
 }
 if(/gasto|financ|orcamento|poupar|economiz/.test(q))return 'Em Financeiro → Planejamento, confira contas sem baixa e limites por categoria. Em Registros, pergunte “Quanto gastei com mercado este mês?” para consultar valores.'
 return help
}
export async function quickQuery(text:string){
 const q=norm(text).replace(/[!?.]+$/,'')
 if(/^(?:\/?ajuda|\/help|oi|ola|bom dia|boa tarde|boa noite|o que (voce )?(faz|pode fazer|sabe fazer)|como usar)$/.test(q))return help
 if(/^(?:meu sono|como (?:foi|esta) (?:o )?meu sono|quanto dormi|resumo (?:de |do )?sono)(?: (?:essa|esta|na) semana)?$/.test(q))return sleepReport()
 if(/^(?:me ajude a organizar|organize|planeje|planejar) (?:o |meu )?(?:dia|amanha|hoje)|^o que (?:ainda )?falta (?:fazer )?(?:hoje|amanha)$/.test(q))return offlineIdea(text)
 if(/^(?:resumo de hoje|como esta (?:o )?meu dia)$/.test(q))return snapshot()
 const report=nutritionQuery(text)
 if(report)return report
 const spending=q.match(/^(?:quanto (?:eu )?gastei|meus gastos|total de gastos)(?: (?:com|em|de) (.+?))?(?: (hoje|ontem|este mes|esse mes|neste mes|nesse mes|no mes passado|mes passado))?$/)
 if(!spending)return
 const period=spending[2]||'este mes'
 const when=new Date()
 if(period.includes('passado')){when.setDate(1);when.setMonth(when.getMonth()-1)}
 if(period==='ontem')when.setDate(when.getDate()-1)
 const target=day(when)
 const term=spending[1]
 try{
  const [rows,categories]=await Promise.all([api.getExpenses(target.slice(0,7)+'-01'),api.getExpenseCategories().catch(()=>({value:[]}))])
  const names=new Map(categories.value.map(c=>[c.id,norm(c.name)]))
  const date=period==='ontem'||period==='hoje'?target:target.slice(0,7)
  const selected=rows.value.filter(r=>r.date.startsWith(date)&&(!term||norm(r.description||'').includes(term)||names.get(r.idCategory)?.includes(term)))
  const total=selected.reduce((sum,r)=>sum+Math.round(r.value*100),0)
  return 'Gastos em '+pretty(date)+(term?' · '+term:'')+' · '+money(total)+' em '+selected.length+' lançamento(s). Busca por descrição e categoria disponível. Última consulta, sem a fila offline.'
 }catch{return 'Gastos indisponíveis para esse período. Verifique sua conexão e sincronize as finanças.'}
}
