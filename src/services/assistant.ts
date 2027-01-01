import {quickQuery} from './conversation'
import {Habit,completed,scheduled} from './habits'
import {Goal,agenda,assets,day,intake,ledger,norm,offset,pretty,progress,read,sessions,summary} from './pocket'
import {money,Asset} from './personal'
import {session} from './expenseQueue'
import {prefix,upload,saveDocument} from './diarySync'

export type Action={key:string,body:unknown,replace?:boolean,root:string}
export type Answer={text:string,action?:Action,exercise?:string}
export type UndoEntry={root:string,key:string,before:string,after:string}
export function saveWithUndo(root:string,key:string,rows:unknown[]):UndoEntry{
 if(!session()||prefix()!==root)throw Error()
 const k=root+key
 const before=localStorage.getItem(k)||'[]'
 const after=JSON.stringify(rows)
 saveDocument(k,after)
 if(localStorage.getItem(root+'sync'))void upload(k).catch(()=>{})
 return {root,key,before,after}
}
export function undoEntry(entry:UndoEntry){
 if(localStorage.getItem(entry.root+entry.key)!==entry.after)throw Error()
 saveWithUndo(entry.root,entry.key,JSON.parse(entry.before))
}
export function applyAction(a:Action){
 if(!session()||prefix()!==a.root)throw Error()
 const list=read<unknown>(a.key)
 if(a.key==='habits'&&read<Habit>('habits').some(h=>norm(h.title)===norm((a.body as Habit).title)))throw Error()
 if(a.key.startsWith('habitLog.')||a.key.startsWith('done.')){
  if(!a.key.endsWith(day())||list.includes(a.body))throw Error()
 }
 const next=a.replace?[a.body,...list.slice(1)]:a.key==='notes'?[a.body,...list]:[...list,a.body]
 return saveWithUndo(a.root,a.key,next)
}
const amount=(s:string)=>Number(s.replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.'))
export async function answer(raw:string,context:string):Promise<Answer|undefined>{
 const quick=await quickQuery(raw)
 if(quick)return {text:quick}
 const q=norm(raw),date=day()
 const action=(key:string,body:unknown,text:string,replace=false)=>({text,action:{key,body,replace,root:prefix()}})
 const newHabit=q.match(/^(?:criar|novo) habito (.+)$/)
 if(newHabit){
  const title=raw.trim().replace(/^\S+\s+\S+\s+/,'').trim()
  if(title.length>80||read<Habit>('habits').some(h=>norm(h.title)===norm(title)))return {text:'Escolha um nome único com até 80 caracteres.'}
  return action('habits',{id:crypto.randomUUID(),title,source:'Manual',target:1,start:date},'Criar hábito diário manual “'+title+'”?')
 }
 const goal=q.match(/^(?:criar |nova )?meta (?:de )?(agua|proteina|treinos|patrimonio) (?:r\$\s*)?(\d+(?:[.,]\d+)?)\s*(ml|g|l|dias)?$/)
 if(goal){
  const [,name,value,u]=goal
  const [kind,unit,allowed]={agua:['Água','ml hoje',['ml','l']],proteina:['Proteína','g hoje',['g']],treinos:['Treinos','dias nos últimos 7',['dias']],patrimonio:['Patrimônio','R$',['']]}[name] as [string,string,string[]]
  const target=Number(value.replace(',','.'))*(u==='l'?1000:1)
  if(!allowed.includes(u||'')||!Number.isFinite(target)||target<=0||(name==='treinos'&&(!Number.isInteger(target)||target>7)))return {text:'Confira o valor e a unidade. Exemplos: meta água 2 l, meta proteína 90 g, meta treinos 3 dias.'}
  if(read<Goal>('goals').some(g=>g.kind===kind&&g.target===target))return {text:'Essa meta já existe. Confira em Minhas metas.'}
  return action('goals',{id:crypto.randomUUID(),title:kind,kind,unit,target,amount:0,deposit:0},'Criar meta de '+kind+' · '+target.toLocaleString('pt-BR')+' '+unit+'?')
 }
 const habit=q.match(/^(?:conclui|completei|marcar) (?:o )?habito (.+)$/)
 if(habit||/^(?:meus )?habitos(?: de hoje)?[?]?$/.test(q)){
  const rows=read<Habit>('habits').filter(h=>scheduled(h))
  if(!habit)return {text:rows.map(h=>(completed(h)?'✓ ':'○ ')+h.title).join('\n')||'Crie um hábito na tela Hoje.'}
  const h=rows.find(r=>norm(r.title)===habit[1])
  if(!h)return {text:'Não encontrei esse hábito. Digite Meus hábitos.'}
  if(completed(h))return {text:'Já concluído hoje.'}
  if(h.source!=='Manual')return {text:'Conclusão automática pelo registro de '+h.source+'.'}
  return action('habitLog.'+date,h.id,'Concluir '+h.title+' hoje?')
 }
 const task=q.match(/^(?:conclui|completei) (?:a )?atividade (.+)$/)
 if(task){
  const found=agenda(date).filter(t=>norm(t.title)===task[1]&&!t.done)
  if(found.length!==1)return {text:'Confira o nome e as atividades pendentes em Minha agenda.'}
  return action('done.'+date,found[0].id,'Concluir '+found[0].title+' às '+found[0].time+' hoje?')
 }
 const named=raw.trim().replace(/\s+/g,' ').replace(/[.!?]$/,'')
 const request=named.replace(/^(?:por favor,? )?(?:me (?:lembra|lembre)(?: de)?|lembrar(?: de)?|marcar?|marque|agendar?|agende|criar compromisso|compromisso|lembrete) (?:um |uma )?/i,'')
 const match=request.match(/^(?:(.+?) )?(hoje|amanhã|amanha|depois de amanhã|depois de amanha|segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo|\d{1,2}\/\d{1,2}(?:\/\d{4})?)(?:-feira)? (?:às |as |para as |para às )?(\d{1,2})(?:(?::|h)(\d\d)?| horas?)?(?: (.+))?$/i)
 if(match&&(request!==named||/ (?:às|as) \d{1,2}|\d{1,2}:\d\d/i.test(named))&&!/^(toda|todo|todas|todos|anote|anota|anotar|gastei|comprei|fiz) /.test(q)){
  const when=norm(match[2]),hh=+match[3],mm=Number(match[4]||0)
  const title=[match[1],match[5]].filter(Boolean).join(' ').trim()
  const time=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')
  let on=date
  const weekday=['domingo','segunda','terca','quarta','quinta','sexta','sabado'].indexOf(when)
  if(weekday!==-1){
   const distance=(weekday-new Date().getDay()+7)%7
   on=offset(date,distance||(+new Date(date+'T'+time)<Date.now()?7:0))
  }else if(when.includes('/')){
   const [d,m,y]=when.split('/')
   on=(y||date.slice(0,4))+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')
   if(!y&&on<date)on=String(+date.slice(0,4)+1)+on.slice(4)
  }else if(when!=='hoje')on=offset(date,when==='amanha'?1:2)
  if(hh>23||mm>59||day(new Date(on+'T12:00:00'))!==on||on<date||!title||title.length>100)return {text:'Confira título, dia e horário. Exemplo: agendar dentista amanhã às 15:30.'}
  if(agenda(on).some(t=>t.time===time&&norm(t.title)===norm(title)))return {text:'Esse compromisso já está agendado.'}
  return action('appointments',{id:crypto.randomUUID(),date:on,time,title,minutes:10},'Agendar uma vez em '+pretty(on)+' às '+time+' · '+title+'?'+(agenda(on).some(t=>t.time===time)?' Outro compromisso começa nesse horário.':''))
 }
 if(/^(?:agendar|agende|marcar|marque|me lembra|me lembre|lembrete|compromisso)\b/.test(q))return {text:'Inclua o título e horário. Exemplo: agendar consulta 22/07 às 09:30.'}
 const schedule=q.match(/^toda (segunda|terca|quarta|quinta|sexta)(?:-feira)? (?:as )?([01]?\d|2[0-3]):([0-5]\d) (.+)$/)
 if(schedule){
  const weekday=['','segunda','terca','quarta','quinta','sexta'].indexOf(schedule[1])
  const time=schedule[2].padStart(2,'0')+':'+schedule[3]
  const title=raw.trim().split(/:\d\d\s+/).slice(1).join(' ').trim()
  if(!title||title.length>100)return {text:'Confira o título da atividade.'}
  if(read<{day:number,time:string}>('agenda').some(t=>t.day===weekday&&t.time===time))return {text:'Já existe uma atividade nesse horário. Confira o cronograma.'}
  return action('agenda',{id:crypto.randomUUID(),day:weekday,time,title,minutes:10},'Repetir toda '+schedule[1]+' às '+time+' · '+title+'? Aviso de 10 minutos se ativo.')
 }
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
