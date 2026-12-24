import {Goal,agenda,assets,day,intake,ledger,norm,offset,pretty,progress,read,sessions,summary} from './pocket'
import {money,Asset} from './personal'
import {prefix,upload} from './diarySync'

export type Action={key:string,body:unknown,replace?:boolean,root:string}
export type Answer={text:string,action?:Action,exercise?:string}
export function applyAction(a:Action){
 if(prefix()!==a.root)throw Error()
 const k=a.root+a.key
 const list=read<unknown>(a.key)
 const next=a.replace?[a.body,...list.slice(1)]:a.key==='notes'?[a.body,...list]:[...list,a.body]
 localStorage.setItem(k,JSON.stringify(next))
 localStorage.setItem('dirty.'+k,'yes')
 if(localStorage.getItem(a.root+'sync'))void upload(k).catch(()=>{})
}
const amount=(s:string)=>Number(s.replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.'))
export async function answer(raw:string,context:string):Promise<Answer|undefined>{
 const q=norm(raw),date=day()
 const action=(key:string,body:unknown,text:string,replace=false)=>({text,action:{key,body,replace,root:prefix()}})
 if(/^anot(a|ar|e)\b/.test(q)){
  const text=raw.replace(/^\S+\s*:?\s*/,'').trim()
  return text?action('notes',{id:crypto.randomUUID(),date,text},'Anotar “'+text+'”?'):{text:'O que quer anotar?'}
 }
 const weight=q.match(/^(?:peso|pesei|meu peso(?: e)?|hoje acordei com)\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?[!.]?$/)
 if(weight){
  const kg=amount(weight[1])
  if(kg<25||kg>500)return {text:'Confira o peso em kg.'}
  return action('weight.'+date,kg,'Salvar '+kg+' kg como peso de hoje? Uma pesagem anterior de hoje será substituída.',true)
 }
 if(/^(hoje )?(fiz|treinei) /.test(q)){
  const m=q.match(/^(?:hoje )?(?:fiz|treinei) (.+?)[, ]+([1-9]\d?)\s*(?:x|series? de)\s*(\d+)\s*(?:repeticoes)?\s*(?:com|a|de)?\s*(\d+(?:[.,]\d+)?)\s*kg( de cada lado)?(?: em (\d+) min(?:utos)?)?[.!]?$/)
  if(!m)return {text:'Envie um exercício por vez. Exemplo: Fiz supino reto 3x10 com 60 kg em 20 min.'}
  const name=m[1],kg=amount(m[4])*(m[5]?2:1),mins=Number(m[6]||0)
  if(+m[3]<1||+m[3]>999||kg>3000||mins>1440||/\d+\s*kg/.test(name))return {text:'Confira os valores e envie um exercício por mensagem.'}
  const group=Object.entries({'Peito':/supino|crucifixo/,'Costas':/remada|puxada/,'Pernas':/agachamento|leg press|extensora/,'Bíceps':/rosca/,'Tríceps':/triceps/,'Ombros':/elevacao lateral|desenvolvimento/,'Abdômen':/abdominal/}).find(([,re])=>re.test(name))?.[0]||'Outro'
  const sets=Array.from({length:+m[2]},()=>({kg:String(kg),reps:m[3]}))
  return {...action('workout.'+date,{name,minutes:mins,strength:true,lifts:[{name,group,sets}]},'Salvar treino de hoje? '+name+' · '+group+' · '+m[2]+' × '+m[3]+' com '+kg+' kg totais sem barra · '+(mins?mins+' min':'sem duração informada')),exercise:name}
 }
 if(/resumo.*semana|minha semana/.test(q)){
  const start=offset(date,-((new Date().getDay()+6)%7)-(/passada|anterior/.test(q)?7:0))
  return {text:summary(/passada|anterior/.test(q)?offset(start,6):date,start).map(r=>r.join(' · ')).join('\n')}
 }
 if(/pendente|agenda|fazer hoje|fazer amanha|meu dia|compromissos/.test(q)){
  const d=q.includes('amanha')?offset(date,1):date
  const pending=agenda(d).filter(t=>!t.done)
  return {text:pretty(d)+' · '+(pending.map(t=>t.time+' '+t.title).join('\n')||'Nenhuma atividade pendente na agenda.')}
 }
 if(/posso gastar|sobra.*mes|disponivel.*mes/.test(q)){
  const end=new Date(new Date().getFullYear(),new Date().getMonth()+1,0)
  const r=await ledger(date.slice(0,7)+'-01',day(end))
  const days=end.getDate()-new Date().getDate()+1
  return {text:'Saldo do mês registrado · '+money(r.balance)+' (rendas menos gastos). '+(r.balance>0?'Dividido pelos '+days+' dias restantes, incluindo hoje, dá '+money(Math.floor(r.balance/days))+' por dia. ':'')+'Não desconta aportes nem despesas ainda não lançadas. Confira a sincronização.'}
 }
 if(/patrimonio|quanto falta.*\d|atingir.*\d|chegar.*\d/.test(q)&&!/agua|proteina|calorias|kg/.test(q)){
  const a=assets()
  if(!a.month)return {text:'Ainda não há saldo disponível aqui. Abra Patrimônio e sincronize.'}
  const months=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro']
  const dates=[...q.matchAll(new RegExp('('+months.join('|')+')(?: (?:de )?(20[0-9]{2}))?','g'))].map(m=>(m[2]||a.month!.slice(0,4))+'-'+String(months.indexOf(m[1])+1).padStart(2,'0'))
  if(dates.length){
   const [first,last=a.month]=dates
   const total=(m:string)=>read<Asset>('assets').filter(x=>x.month===m).reduce<number|null>((s,r)=>(s||0)+r.cents,null)
   const x=total(first),y=total(last)
   return {text:x===null||y===null?'Falta saldo para um dos meses solicitados.':pretty(first)+' → '+pretty(last)+' · '+money(x)+' → '+money(y)+' · variação de '+money(y-x)+(x?' ('+((y/x-1)*100).toFixed(2).replace('.',',')+'%)':'')}
  }
  const match=q.match(/([\d.,]+)\s*(milhoes|milhao|mil|k)?\b/)
  const target=match?Math.round(amount(match[1])*(match[2]?.startsWith('milh')?1e6:match[2]?1000:1)*100):0
  return {text:'Patrimônio em '+pretty(a.month)+' · '+money(a.total)+(target?'\nPara '+money(target)+', '+(target>a.total?'faltam '+money(target-a.total)+'.':'meta já alcançada.'):'')}
 }
 if(/minhas metas|meus objetivos|progresso das metas/.test(q)){
  return {text:read<Goal>('goals').map(g=>g.title+' · '+(progress(g)??'—')+' / '+g.target+' '+g.unit).join('\n')||'Crie uma meta na Central de metas para acompanhar aqui.'}
 }
 if(/agua|proteina|calorias|alimentacao/.test(q)&&!/^(comi|bebi|tomei|refeicao|\/comida)/.test(q)){
  const d=intake()
  const ml=read<{goal:number}>('hydration')[0]?.goal
  const profile=read<{protein:string,weight:string,level:string,goal:string}>('nutrition.profile')[0]
  const protein=profile&&(+profile.protein||+profile.weight*(profile.goal==='Recomposição corporal'&&+profile.level>0?1.6:0.8))
  if(q.includes('falta')&&q.includes('agua'))return {text:ml?'Meta de água bebida · '+ml+' ml. Faltam '+Math.max(0,ml-d.ml)+' ml.':'Configure o volume dos lembretes de água em Nutrição. A referência de água total inclui os alimentos.'}
  if(q.includes('falta')&&q.includes('proteina'))return {text:protein?'Segundo o perfil, faltam '+Math.max(0,Math.round(protein-d.protein))+' g de proteína pelos registros de hoje.':'Preencha seu perfil nutricional para calcular a referência.'}
  return {text:'Hoje · '+d.ml+' ml de água bebida, '+Math.round(d.kcal)+' kcal e '+Math.round(d.protein)+' g de proteína registrados.'}
 }
 const w=sessions()
 const lifts=w.flatMap(s=>(s.lifts||[]).map(l=>({...l,date:s.date})))
 if(/grupo muscular|grupos musculares|deixando de treinar|qual treino|treinar hoje|sugestao de treino/.test(q)){
  const last=new Map<string,string>()
  for(const l of lifts)if(!last.has(l.group)&&l.group!=='Outro')last.set(l.group,l.date)
  const ordered=[...last].sort((a,b)=>a[1].localeCompare(b[1]))
  const missing=['Peito','Costas','Pernas','Glúteos','Ombros','Bíceps','Tríceps','Abdômen'].filter(g=>!last.has(g))
  const candidate=w.filter(s=>s.lifts?.length&&s.lifts.every(l=>last.has(l.group)&&last.get(l.group)!<offset(date,-1)))
   .map(s=>({name:s.name,recent:s.lifts!.map(l=>last.get(l.group)!).sort().pop()!})).sort((a,b)=>a.recent.localeCompare(b.recent))[0]
  return {text:(candidate?'Ficha para revisar · '+candidate.name+'. Confira sua recuperação.':'Sem ficha elegível fora de hoje e ontem.')+'\n'+ordered.map(([g,d])=>g+' · '+pretty(d)).join('\n')+(missing.length?'\nSem registro · '+missing.join(', '):'')}
 }
 if(/carga|levantava|levantei|recorde|quanto.*supino|quanto.*pegava|historico de|^e (ha|no|na)/.test(q)){
  const exercise=lifts.filter(l=>q.includes(norm(l.name))).sort((a,b)=>b.name.length-a.name.length)[0]?.name||lifts.find(l=>norm(l.name).split(' ').some(t=>t.length>4&&q.includes(t)))?.name||(/^e |nesse exercicio|neste exercicio/.test(q)?context:'')
  const months=q.match(/(?:ha |faz )?(\d+|um|dois|tres) mes(?:es)?/)
  const d=new Date()
  if(months){d.setDate(1);d.setMonth(d.getMonth()-({um:1,dois:2,tres:3}[months[1]]||+months[1]))}
  const rows=lifts.filter(l=>norm(l.name)===norm(exercise)&&(!months||l.date.startsWith(day(d).slice(0,7))))
  if(!rows.length)return {text:'Sem registro correspondente. Informe o nome do exercício, como “Qual minha carga no supino reto?”',exercise}
  return {exercise,text:exercise+' · maior carga '+Math.max(...rows.flatMap(r=>r.sets.map(s=>+s.kg)))+' kg sem barra\n'+rows.slice(0,4).map(r=>pretty(r.date)+' · '+r.sets.map(s=>s.reps+' × '+s.kg+' kg').join(', ')).join('\n')}
 }
}
