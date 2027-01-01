import TelegramWeekly from '../components/TelegramWeekly'
import Sessions from '../components/Sessions'
import TwoFactor from '../components/TwoFactor'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useRows} from '../services/personal'
import {prefix,keys} from '../services/diarySync'
import {norm,read} from '../services/pocket'
import {session} from '../services/expenseQueue'
import api from '../services/ApiService'
import {Eye,EyeOff,Search} from 'lucide-react'
import {defaultModules,enabled,moduleForPath,moduleNames,Modules,ModuleId} from '../services/modules'
import {automaticSync,SyncSettings} from '../services/syncSettings'

const labels={agenda:'Compromissos',water:'Hidratação',morning:'Planejamento da manhã',bills:'Vencimentos',budget:'Orçamento',habits:'Hábitos pendentes',night:'Fechamento do dia',weekly:'Resumo de domingo'}
export const defaults={agenda:true,water:true,morning:false,bills:false,billDays:3,budget:false,habits:false,night:false,weekly:false,start:'22:00',end:'07:00',am:'08:00',pm:'20:00',quiet:false}
export type Settings=typeof defaults
export function silent(p:Settings,time:string){
 return p.quiet&&(p.start<p.end?time>=p.start&&time<p.end:time>=p.start||time<p.end)
}
export const cards=['Planejamento do dia','Finanças previstas','Hábitos','Metas','Resumo de domingo','Agenda, saúde e saldos']
const random=()=>crypto.getRandomValues(new Uint8Array(32))
const lockKey=()=>prefix()+'deviceLock'
async function enroll(){
 const cred=await navigator.credentials.create({publicKey:{challenge:random(),rp:{name:'Meu dia'},user:{id:random(),name:'Meu dia',displayName:'Meu dia'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required'},timeout:60000}}) as PublicKeyCredential
 if(!cred)throw Error()
 localStorage.setItem(lockKey(),cred.id)
}
async function verify(){
 const id=localStorage.getItem(lockKey())!
 const bytes=Uint8Array.from(atob(id.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
 const result=await navigator.credentials.get({publicKey:{challenge:random(),allowCredentials:[{id:bytes,type:'public-key'}],userVerification:'required',timeout:60000}})
 if(!result||result.id!==id)throw Error()
}
export function DeviceGate({children}:{children:React.ReactNode}){
 const [locked,set]=useState(()=>!!session()&&!!localStorage.getItem(lockKey()))
 useEffect(()=>{
  const check=()=>{if(document.hidden&&session()&&localStorage.getItem(lockKey())){
   document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d=>d.close())
   set(true)
  }}
  document.addEventListener('visibilitychange',check)
  return ()=>document.removeEventListener('visibilitychange',check)
 },[])
 return <><div hidden={locked}>{children}</div>{locked&&<div className="fixed inset-0 z-[100] bg-slate-950 text-white grid place-content-center gap-5">
 <b>Meu dia · Bloqueado</b><button className="btn btn-primary p-4" onClick={()=>verify().then(()=>set(false)).catch(()=>alert('Confirme sua identidade no aparelho.'))}>Desbloquear</button>
 <button onClick={()=>{api.removeToken();location.assign('/auth')}}>Sair da conta</button></div>}</>
}
export function Tools(){
 const [hide,mask]=useState(()=>localStorage.getItem(prefix()+'mask')==='1')
 const [q,set]=useState('')
 const [open,toggle]=useState(false)
 const [items,update]=useState<[string,string][]>([])
 useEffect(()=>{
  document.body.classList.toggle('private-money',hide)
  return ()=>document.body.classList.remove('private-money')
 },[hide])
 useEffect(()=>{
  if(!open)return
  let live=true
  const modules={...defaultModules,...read<Modules>('modules')[0]}
  const allowed=(url:string)=>{const area=moduleForPath(url);return !area||enabled(modules,area)}
  const list:[string,string][]=[['Trader','/trader'],['Planejamento e cartões','/planejamento'],['Preferências e avisos','/preferencias'],['Saúde e sono','/saude'],['Treinos','/treinos'],['Nutrição e água','/nutricao'],['Sincronização','/sync'],['Gastos','/expenses'],['Rendas','/income'],['Investimentos','/investments'],['Semana','/semana']]
  for(const [key,url] of Object.entries({notes:'/notas',agenda:'/agenda',appointments:'/meu-dia',habits:'/meu-dia',goals:'/metas',assets:'/patrimonio',recipes:'/nutricao',financeBills:'/planejamento',favorites:'/nutricao'})){
   for(const r of read<Record<string,string>>(key)){
    const name=r.title||r.text||r.name||r.bank
    if(name)list.push([name,url])
   }
  }
  for(const k of keys()){
   const key=k.slice(prefix().length)
   if(!/^(nutrition|workout)\.\d/.test(key))continue
   for(const r of read<{name:string}>(key))if(r.name)list.push([r.name+' · '+key.slice(-10),key.startsWith('nutrition')?'/nutricao':'/treinos'])
  }
  update(list.filter(([,url])=>allowed(url)))
  if(enabled(modules,'finance'))void Promise.allSettled([api.getExpenses(),api.getInvestments(),api.getUserIncomes()]).then(results=>{
   if(!live)return
   results.forEach((res,i)=>{if(res.status==='fulfilled')for(const row of res.value.value){
    list.push([(('description' in row&&row.description)||['Gasto','Investimento','Renda'][i])+' · '+row.date.slice(0,10),['/expenses','/investments','/income'][i]])
   }})
   update(list.filter(([,url])=>allowed(url)))
  })
  return ()=>{live=false}
 },[open])
 return <><button className="p-2" aria-label="Buscar no app" onClick={()=>toggle(!open)}><Search size={18}/></button>
 <button className="p-2" aria-label={hide?'Exibir valores':'Ocultar valores'} onClick={()=>{localStorage.setItem(prefix()+'mask',hide?'0':'1');mask(!hide)}}>{hide?<EyeOff size={18}/>:<Eye size={18}/>}</button>
 {open&&<div className="fixed inset-0 z-50 bg-black/40 p-4" onClick={()=>toggle(false)}><section className="bg-white rounded-2xl max-w-lg mx-auto p-4 max-h-[75dvh] overflow-auto" onClick={e=>e.stopPropagation()}>
 <div className="flex gap-2"><input autoFocus className="input flex-1 min-w-0" placeholder="Buscar registros e telas" value={q} onChange={e=>set(e.target.value)}/><button onClick={()=>toggle(false)}>Fechar</button></div>
 {items.filter(([s])=>norm(s).includes(norm(q))).slice(0,40).map(([s,url],i)=><Link className="block break-words border-b py-3" key={i} to={url} onClick={()=>toggle(false)}>{s} →</Link>)}</section></div>}</>
}
export default function Preferences(){
 const [rows,save]=useRows<Settings>('notices')
 const p={...defaults,...rows[0]}
 const [order,reorder]=useRows<string>('preferences')
 const [moduleRows,saveModules]=useRows<Modules>('modules')
 const [,saveSyncSettings]=useRows<SyncSettings>('syncSettings')
 const automatic=automaticSync()
 const modules={...defaultModules,...moduleRows[0]}
 const all=[...new Set([...order,...cards])].filter(x=>cards.includes(x))
 const [dark,setDark]=useState(document.documentElement.classList.contains('night'))
 const [lock,setLock]=useState(!!localStorage.getItem(lockKey()))
 return <div className="max-w-xl mx-auto space-y-4">
 <h1 className="font-bold text-2xl">Preferências e avisos</h1>
 <Sessions/>
 <TwoFactor/>
 <section className="card p-4 space-y-3"><h2 className="font-semibold">Sincronização</h2>
  <label className="flex justify-between items-center gap-3 text-sm"><span>Sincronizar automaticamente</span><input type="checkbox" aria-label="Sincronizar automaticamente" checked={automatic} onChange={e=>{if(saveSyncSettings([{automatic:e.target.checked}]))window.dispatchEvent(new Event('auto-sync-change'))}}/></label>
  <p className="text-sm text-slate-600">Com o app aberto, verifica alterações a cada 10 segundos. Sem conexão, elas ficam na fila e serão enviadas quando a conexão voltar. O botão Sincronizar continua disponível para atualização manual.</p>
 </section>
 <section className="card p-4 space-y-3"><h2 className="font-semibold">Meus módulos</h2><p className="text-sm text-slate-600">Escolha as áreas que aparecem e podem ser abertas nesta conta. Os dados continuam guardados e voltam ao reativar. Hoje, Ajustes e Sincronização ficam sempre disponíveis. Esta escolha não altera permissões de outras pessoas.</p>
  {(Object.keys(moduleNames) as ModuleId[]).map(id=><label key={id} className="flex justify-between items-center gap-3 border-t pt-3 text-sm"><span>{moduleNames[id]}</span><input type="checkbox" aria-label={'Ativar '+moduleNames[id]} checked={modules[id]} onChange={e=>{if(saveModules([{...modules,[id]:e.target.checked}]))window.dispatchEvent(new Event('personal-refresh'))}}/></label>)}
 </section>
 <section className="card p-4 space-y-3">
 <button className="btn btn-secondary p-3" onClick={()=>{localStorage.setItem('appearance',dark?'day':'night');document.documentElement.classList.toggle('night',!dark);setDark(!dark)}}>{dark?'Usar tema claro':'Usar tema escuro'}</button>
 <button className="block p-3 border rounded-xl" onClick={async()=>{try{
 if(lock){await verify();localStorage.removeItem(lockKey())}else await enroll()
 setLock(!lock)
 }catch{alert('Verificação cancelada ou indisponível. Use HTTPS e configure uma chave de acesso no aparelho.')}}}>{lock?'Desativar':'Ativar'} bloqueio neste aparelho</button>
 <p className="text-sm">Ao voltar ao app, use biometria ou PIN do aparelho. O bloqueio protege a tela e não criptografa os registros locais.</p></section>
 <section className="card p-4 space-y-3"><b>Ordem dos cartões em Mais detalhes de Hoje</b>{all.map((label,i)=><div key={label} className="flex items-center gap-2"><span className="flex-1">{label}</span>{[-1,1].map(d=><button key={d} disabled={!all[i+d]} className="p-2 rounded border disabled:opacity-30" aria-label={(d<0?'Subir ':'Descer ')+label} onClick={()=>{const copy=[...all];copy.splice(i,1);copy.splice(i+d,0,label);reorder(copy)}}>{d<0?'↑':'↓'}</button>)}</div>)}</section>
 <Link className="block card p-4 underline" to="/avisos">Histórico de avisos e adiamento</Link>
 <TelegramWeekly/>
 <section className="card p-4 space-y-3"><b>Avisos</b><p className="text-sm">Ative o push e sincronize o diário em <Link className="underline" to="/sync">Sincronização</Link>. Escolha Vencimentos para receber avisos de contas em aberto no horário da manhã. Na agenda, a antecedência é definida em cada compromisso. Hábitos e balanços são avisados à noite.</p>
 {Object.entries({...labels,quiet:'Horário de silêncio'}).map(([key,label])=><label className="flex justify-between" key={key}>{label}<input type="checkbox" checked={Boolean(p[key as keyof Settings])} onChange={e=>save([{...p,[key]:e.target.checked}])}/></label>)}
 <label className="flex justify-between gap-3">Avisar contas com antecedência de<input aria-label="Dias de antecedência das contas" className="input w-24" type="number" min={0} max={30} value={p.billDays} onChange={e=>save([{...p,billDays:Math.max(0,Math.min(30,Number(e.target.value)||0))}])}/></label><p className="text-sm">Dias antes do vencimento, incluindo o próprio dia. Contas quitadas deixam de gerar avisos após sincronizar. Avisos com o app fechado precisam de push ativado neste aparelho e servidor ligado.</p>{Object.entries({am:'Manhã',pm:'Noite',start:'Silenciar a partir de',end:'Voltar a avisar às'}).map(([k,label])=><label className="flex justify-between" key={k}>{label}<input type="time" value={String(p[k as keyof Settings])} onChange={e=>e.target.value&&save([{...p,[k]:e.target.value}])}/></label>)}</section>
 </div>
}
