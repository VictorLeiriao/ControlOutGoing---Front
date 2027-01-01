import {Tools} from '../pages/Preferences'
import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Plus, Target, BookOpen, Heart, Dumbbell, Utensils, RefreshCw, CalendarDays,
  LayoutDashboard, TrendingUp, DollarSign, Receipt, LogOut, Wallet, Settings,
  Droplets, Scale, ChevronRight, X, SlidersHorizontal, UsersRound, MoreHorizontal
} from 'lucide-react'
import { confirmExit } from '../services/expenseQueue'
import apiService from '../services/ApiService'
import {applyAction} from '../services/assistant'
import {day} from '../services/pocket'
import {prefix} from '../services/diarySync'
import {water} from './Diary'
import {useRows} from '../services/personal'
import {defaultModules,enabled,moduleForPath,moduleNames,Modules} from '../services/modules'
import FinanceChat from './FinanceChat'
import SyncBanner from './SyncBanner'
import {adminState} from '../services/adminAgent'

const settings = [
  ['Categorias de gastos','/expense-categories'], ['Debitado','/debited'],
  ['Tipos de renda','/income-types'], ['Tipos de investimento','/investment-types']
]
const sections = [
  {name:'Dashboard', icon:LayoutDashboard, links:[['Hoje','/meu-dia'],['Buscar','/buscar'],['Família','/familia'],['Trabalho e estudo','/foco'],['Agenda','/agenda'],['Avisos','/avisos'],['Anotações','/notas']]},
  {name:'Financeiro', icon:Wallet, links:[['Resumo','/dashboard'],['Planejamento','/planejamento'],['Trader','/trader'],['Gastos','/expenses'],['Rendas','/income'],['Investimentos','/investments'],['Patrimônio','/patrimonio']]},
  {name:'Saúde', icon:Heart, links:[['Nutrição e água','/nutricao'],['Treinos','/treinos'],['Evolução','/saude']]},
  {name:'Metas', icon:Target, links:[['Minhas metas','/metas'],['Resumo semanal','/semana']]}
]
const groups = [
  {name:'Financeiro', tone:'bg-emerald-50 text-emerald-800', actions:[
    {label:'Gasto',url:'/expenses',icon:Receipt},
    {label:'Renda',url:'/income',icon:DollarSign},
    {label:'Investimento',url:'/investments',icon:TrendingUp}
  ]},
  {name:'Saúde', tone:'bg-sky-50 text-sky-800', actions:[
    {label:'Alimentação',url:'/nutricao?abrir=alimento',icon:Utensils},
    {label:'Água',url:'/nutricao?abrir=agua',icon:Droplets},
    {label:'Treino',url:'/treinos',icon:Dumbbell},
    {label:'Peso',url:'/nutricao?abrir=peso',icon:Scale}
  ]},
  {name:'Rotina', tone:'bg-violet-50 text-violet-800', actions:[
    {label:'Compromisso',url:'/agenda',icon:CalendarDays},
    {label:'Anotação',url:'/notas',icon:BookOpen},
    {label:'Meta',url:'/metas?abrir=nova',icon:Target}
  ]}
]

export default function Layout({children,onLogout}:{children:React.ReactNode,onLogout:()=>void}) {
  const {pathname,search} = useLocation()
  const [moduleRows]=useRows<Modules>('modules')
  const [admin,setAdmin]=React.useState(false)
  React.useEffect(()=>{let active=true;void adminState().then(state=>{if(active)setAdmin(state.admin)}).catch(()=>{});return()=>{active=false}},[])
  const modules={...defaultModules,...moduleRows[0]}
  const allowed=(url:string)=>{const module=moduleForPath(url.split('?')[0]);return !module||enabled(modules,module)}
  const currentModule=moduleForPath(pathname)
  const visibleGroups=groups.map((item,index)=>({...item,index,actions:item.actions.filter(action=>allowed(action.url))})).filter(item=>item.actions.length)
  const [revision,refresh] = React.useReducer(n=>n+1,0)
  const modal = React.useRef<HTMLDialogElement>(null)
  const [panel,setPanel] = React.useState<'Registrar'|'Ajustes'|'Cadastros'|'Mais'>('Registrar')
  React.useEffect(()=>{
    const mark=()=>{
      document.querySelectorAll('main *,dialog *,header *').forEach(el=>{
        const amount=Array.from(el.childNodes).some(n=>n.nodeType===3&&/R\s*\$/.test(n.textContent||''))
        el.classList.toggle('money-private',amount)
      })
    }
    const observer=new MutationObserver(mark)
    observer.observe(document.body,{subtree:true,childList:true,characterData:true})
    mark()
    return ()=>observer.disconnect()
  },[])
  const [note,setNote]=React.useState('')
  const [notice,notify]=React.useState('')
  const [group,setGroup] = React.useState(0)
  const financeSettings = settings.some(([,url])=>url===pathname)
  const active = financeSettings ? sections[1] : sections.find(s=>s.links.some(([,url])=>url===pathname))
  const moreActive = active===sections[3] || (active===sections[0] && !['/meu-dia','/familia'].includes(pathname)) || ['/sync','/preferencias','/agente-admin'].includes(pathname)
  function open(title:typeof panel) {
    notify('')
    setPanel(title)
    setGroup(active===sections[2]?1:active===sections[3]?2:0)
    modal.current?.showModal()
  }
  function quick(kind:'water'|'note'){
    const date=day()
    const key=kind==='water'?'nutrition.'+date:'notes'
    try{
      applyAction({key,root:prefix(),body:kind==='water'?water(300):{id:crypto.randomUUID(),date,text:note.trim()}})
      window.dispatchEvent(new CustomEvent('quick-entry',{detail:key}))
      if(kind==='note')setNote('')
      notify(kind==='water'?'300 ml adicionados ao diário.':'Anotação salva.')
    }catch{notify('Não foi possível registrar. Verifique a sessão e o armazenamento.')}
  }
  async function logout(){
    if (!await confirmExit()) return
    try { await apiService.logout() }
    catch(error) { console.error('Erro no logout:',error) }
    onLogout()
  }
  const tab = ({name,icon:Icon,links}:typeof sections[number],label=name) =>
    <Link key={name} to={links[0][1]} aria-current={(name===sections[0].name?pathname==='/meu-dia':active?.name===name)?'location':undefined}>
      <Icon size={21}/>{label}
    </Link>
  const close = ()=>modal.current?.close()
  return <div className="app-shell flex flex-col bg-slate-50">
    <header className="shrink-0 max-h-[40dvh] overflow-y-auto">
      <div className="flex bg-white border-b items-center pr-2">
        <div className="flex-1 min-w-0"><SyncBanner login={()=>{apiService.removeToken();onLogout()}}/></div>
        <Tools/>
        <Link className="hidden sm:inline-flex items-center rounded-xl px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50" to="/meu-dia#proximas-acoes">Próximas ações</Link>
        <button className="p-3 rounded-xl text-teal-800 hover:bg-teal-50 inline-flex items-center gap-1 font-medium" aria-label="Registrar" onClick={()=>open('Registrar')}><Plus size={21}/><span className="hidden sm:inline text-sm">Registrar</span></button>
        <button className="p-3 rounded-xl text-slate-600 hover:bg-slate-100" aria-label="Ajustes" onClick={()=>open('Ajustes')}><Settings size={20}/></button>
      </div>
    </header>
    <nav aria-label="Navegação principal" className="mobile-nav grid shrink-0 bg-white text-slate-500" style={{gridTemplateColumns:`repeat(${2+Number(enabled(modules,'finance'))+Number(enabled(modules,'health'))+Number(enabled(modules,'family'))},minmax(0,1fr))`}}>
      {tab(sections[0],'Hoje')}
      {enabled(modules,'finance')&&tab(sections[1],'Finanças')}
      {enabled(modules,'health')&&tab(sections[2],'Saúde')}
      {enabled(modules,'family')&&<Link to="/familia" aria-current={pathname==='/familia'?'location':undefined}><UsersRound size={21}/>Família</Link>}
      <button aria-label="Mais áreas" aria-haspopup="dialog" aria-current={moreActive?'location':undefined} onClick={()=>open('Mais')}><MoreHorizontal size={21}/>Mais</button>
    </nav>
    <main key={pathname+search+revision} className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 lg:p-8 !pb-24">
      <div className="max-w-5xl mx-auto">
        {import.meta.env.VITE_DIARY_BETA==='1'&&<p className="mb-3 text-xs rounded-lg p-2 bg-amber-100 text-amber-900">Meu dia · TESTE · Finanças somente para consulta</p>}
        {active && active!==sections[0] && (!currentModule||enabled(modules,currentModule)) &&
          <nav aria-label="Nesta seção" className="section-links">
            {active.links.filter(([,url])=>allowed(url)).map(([label,url])=><Link key={url} to={url} aria-current={pathname===url?'page':undefined}>{label}</Link>)}
            {active===sections[1] && <button onClick={()=>open('Cadastros')} aria-haspopup="dialog" className={financeSettings?'bg-teal-100':''}><SlidersHorizontal size={15}/>Cadastros</button>}
          </nav>}
        {currentModule&&!enabled(modules,currentModule)?<section className="card p-5 space-y-3"><h1 className="text-xl font-semibold">{moduleNames[currentModule]} está desativado</h1><p>Seus registros foram preservados. Ative esta área em Preferências e avisos → Meus módulos.</p><Link className="btn btn-primary p-3" to="/preferencias">Abrir configuração</Link></section>:children}
      </div>
    </main>
    <FinanceChat onChange={refresh}/>
    <dialog ref={modal} aria-label={panel} className="menu-sheet w-full max-w-md rounded-t-3xl sm:rounded-3xl backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm" onClick={e=>{if(e.target===modal.current)close()}}>
      <div className="p-5">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-semibold text-xl text-slate-900">{panel}</h2>
          <button aria-label="Fechar" className="p-3 rounded-full bg-slate-100" onClick={close}><X size={18}/></button>
        </div>
        {panel==='Registrar' ? <>
          <div className="mb-3 rounded-2xl bg-teal-50 p-3 space-y-2">
            <button className="text-teal-900 font-semibold py-2" onClick={()=>quick('water')}>+ 300 ml de água</button>
            <form className="flex gap-2" onSubmit={e=>{e.preventDefault();if(note.trim())quick('note')}}>
              <input className="min-w-0 flex-1 rounded-xl p-2" placeholder="Nota rápida" maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/>
              <button className="btn btn-primary p-2" disabled={!note.trim()}>Anotar</button>
            </form>
            <p role="status" className="text-sm text-teal-900">{notice}</p>
          </div>
          <div className="flex bg-slate-100 rounded-xl p-1 mb-3 text-sm font-medium">
            {visibleGroups.map(({name,index})=><button key={name} aria-pressed={group===index} onClick={()=>setGroup(index)}
              className={'flex-1 rounded-lg py-3 '+(group===index?'bg-white shadow-sm text-teal-800':'text-slate-600')}>{name}</button>)}
          </div>
          {(visibleGroups.find(item=>item.index===group)||visibleGroups[0])?.actions.map(({label,url,icon:Icon})=>
            <Link className="sheet-row" key={url} to={url} onClick={close}>
              <span className={'rounded-xl p-2.5 '+groups[group].tone}><Icon size={20}/></span>
              {label}<ChevronRight size={17} className="ml-auto text-slate-400"/>
            </Link>)}
        </> : panel==='Mais' ? <div className="space-y-1">
          {[...sections[0].links.slice(2),...sections[3].links,...(enabled(modules,'trader')?[['Trader','/trader']]:[]),["Sincronização","/sync"],["Preferências e avisos","/preferencias"],...(admin?[["Agente do projeto","/agente-admin"]]:[])].filter(([,url])=>allowed(url)).map(([label,url])=><Link key={url} className="sheet-row" to={url} onClick={close}>{label}<ChevronRight size={17} className="ml-auto"/></Link>)}
        </div> : panel==='Cadastros' ? settings.map(([label,url])=>
          <Link key={url} className="sheet-row" to={url} onClick={close}>{label}<ChevronRight size={17} className="ml-auto"/></Link>) :
          <>
            <Link className="sheet-row" to="/preferencias" onClick={close}><SlidersHorizontal size={19}/>Preferências e avisos</Link>
            <Link className="sheet-row" to="/sync"  onClick={close}><RefreshCw size={19}/>Sincronização</Link>
            {admin&&<Link className="sheet-row" to="/agente-admin" onClick={close}>Agente do projeto</Link>}
            <button className="sheet-row text-rose-700" onClick={logout}><LogOut size={19}/>Sair</button>
          </>}
      </div>
    </dialog>
  </div>
}
