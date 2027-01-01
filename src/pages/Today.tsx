import {scheduled,Appointment} from '../services/schedule'
import {targets,total,Profile} from '../services/nutrients'
import {cards} from './Preferences'
import DayPlan from '../components/DayPlan'
import {FinanceToday} from './Planning'
import Habits from '../components/Habits'
import {Goal,progress,read,summary,day} from '../services/pocket'
import {useAssets} from '../components/Portfolio'
import {water,Entry} from '../components/Diary'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Check, ChevronRight, Landmark, Target, BookOpen, BarChart3, Plus, Sunrise, Sun, Moon } from 'lucide-react'
import api from '../services/ApiService'
import { Task, money, useRows } from '../services/personal'
import WeatherCard from '../components/WeatherCard'
import {DailyPulse,WeeklyDecisions} from '../components/DailyPulse'
import NextActions from '../components/NextActions'
import GettingStarted from '../components/GettingStarted'
import {defaultModules,enabled,Modules,moduleForPath} from '../services/modules'

const pad = (n: number) => String(n).padStart(2, '0')
const dateKey = (now: Date) => [now.getFullYear(), pad(now.getMonth()+1), pad(now.getDate())].join('-')
const byTime = (a: Task, b: Task) => a.time.localeCompare(b.time)
const section = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'
const link = 'inline-flex items-center gap-1 text-sm font-medium text-primary-700 py-2'

export default function Today() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = setInterval(refresh, 15000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return <Day key={dateKey(now)} now={now} />
}

function Day({ now }: {now: Date}) {
  const [moduleRows]=useRows<Modules>('modules')
  const modules={...defaultModules,...moduleRows[0]}
  const [food,addFood]=useRows<Entry>('nutrition.'+dateKey(now))
  const drinks=food.filter(r=>r.name==='Água bebida').reduce((sum,r)=>sum+r.grams,0)
  const intake=(i:number)=>Math.round(food.reduce((s,r)=>s+(r.v[i]??0)*r.grams/100,0))
  const [agenda] = useRows<Task>('agenda')
  const [done, save] = useRows<string>('done.' + dateKey(now))
  const [profiles]=useRows<Profile>('nutrition.profile')
  const references=profiles[0]?targets(profiles[0]).values:[]
  const [appointments]=useRows<Appointment>('appointments')
  const tasks = enabled(modules,'agenda')?scheduled(agenda,appointments,dateKey(now)).sort(byTime):[]
  const pending = tasks.filter(task => !done.includes(task.id))
  const clock = pad(now.getHours()) + ':' + pad(now.getMinutes())
  const next = pending.find(task => task.time >= clock)
  const late=pending.filter(t=>t.time<clock)
  const [order]=useRows<string>('preferences')
  const sorted=[...new Set([...order,...cards])]
  const pos=(i:number)=>({order:sorted.indexOf(cards[i])})
  const goals=read<Goal>('goals')
  const hour = now.getHours()
  const Icon = hour < 12 ? Sunrise : hour < 18 ? Sun : Moon
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const completed = tasks.length - pending.length
  const month = dateKey(now).slice(0,7)
  return <div className="max-w-5xl mx-auto space-y-5 text-slate-900">
    <header className="rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-teal-800 text-white p-5 sm:p-7">
      <div className="flex gap-2 items-center text-sm text-blue-100">
        <Icon size={20} className="text-yellow-300" />
        {now.toLocaleDateString('pt-BR', {weekday:'long', day:'numeric', month:'long'})}
      </div>
      <h1 className="text-3xl font-semibold tracking-tight mt-3">{greeting}!</h1>
      <p className="mt-1 text-blue-100">
        {next ? 'A seguir às ' + next.time + ' · ' + next.title :
          !tasks.length ? 'Hoje você tem a agenda livre.' :
          pending.length ? 'Confira as atividades que ficaram pendentes.' : 'Tudo concluído por hoje!'}
      </p>
      <div className="mt-4 text-sm text-teal-100">
        {hour<12?'Planeje sua manhã':hour<18?'Progresso da tarde':'Fechamento do dia'} · {completed}/{tasks.length} atividades
        <div className="h-1.5 rounded-full bg-white/20 my-2"><div className="rounded-full bg-teal-300 h-full" style={{width:(tasks.length?100*completed/tasks.length:0)+'%'}}/></div>
        {late.length>0&&<Link to={'/agenda?dia='+dateKey(now)} className="text-amber-200 underline">{late.length} em atraso · {late[0].title}</Link>}
      </div>
      <div className="flex gap-2 flex-wrap mt-5 text-sm font-medium">
        {enabled(modules,'finance')&&<Link to="/expenses" className="inline-flex gap-1 items-center rounded-xl px-3 py-3 bg-white text-blue-900"><Plus size={17}/>Lançar gasto</Link>}
        <a href="#proximas-acoes" className="inline-flex gap-1 items-center rounded-xl px-3 py-3 bg-white/15">Próximas ações</a>
        {enabled(modules,'agenda')&&<Link to="/agenda" className="inline-flex gap-2 items-center rounded-xl px-3 py-3 bg-white/15"><CalendarDays size={17}/>Cronograma</Link>}
      </div>
    </header>
    <GettingStarted/>
    <NextActions modules={modules}/>
    <WeatherCard/>
    {enabled(modules,'finance')&&<FinanceToday/>}
    <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <summary className="cursor-pointer font-semibold text-teal-900 text-lg">Mais detalhes do meu dia <span className="block text-sm font-normal text-slate-600">Agenda completa, hábitos, alimentação, metas e patrimônio</span></summary>
      <div className="space-y-4 pt-4">
    {enabled(modules,'agenda')&&enabled(modules,'health')&&<DailyPulse/>}
    {enabled(modules,'finance')&&enabled(modules,'health')&&<WeeklyDecisions/>}
    <div className="grid grid-cols-3 gap-2 text-xs sm:text-sm font-medium">
      {[
        {to:'/semana',label:'Minha semana',icon:BarChart3},
        {to:'/notas',label:'Anotações',icon:BookOpen},
        {to:'/metas',label:'Metas',icon:Target}
      ].filter(({to})=>{const module=moduleForPath(to);return !module||enabled(modules,module)}).map(({to,label,icon:Symbol})=>
        <Link key={to} to={to} className="flex flex-col sm:flex-row items-center justify-center text-center gap-2 rounded-2xl border border-slate-200 bg-white py-3 text-slate-800 hover:border-teal-500">
          <Symbol className="text-teal-700" size={19}/>{label}
        </Link>)}
    </div>
    <div className="flex flex-col gap-4">
    {enabled(modules,'agenda')&&<div style={pos(0)}><DayPlan/></div>}
    {enabled(modules,'health')&&<div style={pos(2)}><Habits key={dateKey(now)}/></div>}
    {enabled(modules,'goals')&&goals.length>0&&<section style={pos(3)} className={section}>
      <Link to="/metas" className={link}>Progresso das metas →</Link>
      <div className="grid sm:grid-cols-2 gap-4 mt-2">{goals.map(g=>{
        const value=progress(g)
        return <div key={g.id} className="text-sm break-words"><b>{g.title}</b> · {value?.toLocaleString('pt-BR')??'—'} / {g.target.toLocaleString('pt-BR')} {g.unit}
          <progress aria-label={g.title} className="block w-full h-2 mt-2 accent-teal-700" max={g.target} value={value??0}/>
        </div>
      })}</div>
    </section>}
    {enabled(modules,'goals')&&now.getDay()===0&&<section style={pos(4)} className={section}>
     <h2 className="font-semibold">Seu domingo · balanço da semana</h2>
     {summary(day(now)).slice(0,4).map(([title,body])=><p key={title} className="mt-2 text-sm"><b>{title}</b> · {body}</p>)}
     <Link to="/semana" className={link}>Ver finanças, medidas e metas →</Link>
    </section>}
    <div style={pos(5)} className="grid gap-5 md:grid-cols-2 items-start">
      {enabled(modules,'agenda')&&<section id="rotina" className={section}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-lg">Agenda de hoje</h2>
          <Link className={link} to={'/agenda?dia='+dateKey(now)}>Abrir este dia <ChevronRight size={16}/></Link>
        </div>
        {tasks.length ? <>
          <p className="text-sm text-slate-600">{completed} de {tasks.length} concluídas</p>
          <div className="h-1.5 mt-2 mb-4 rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{width:completed/tasks.length*100+'%'}}/>
          </div>
          <ul className="divide-y">
            {tasks.map(task => {
              const checked = done.includes(task.id)
              return <li key={task.id}>
                <button role="checkbox" aria-checked={checked} className="flex w-full items-center text-left gap-3 py-4"
                  onClick={() => {
                    const current = new Date()
                    if (dateKey(current) !== dateKey(now)) return
                    save(checked ? done.filter(id => id !== task.id) : [...done, task.id])
                  }}>
                  <span className={'rounded-full shrink-0 w-6 h-6 border grid place-items-center '+(checked?'bg-emerald-600 border-emerald-600 text-white':'border-slate-400')}>
                    {checked && <Check size={16}/>}
                  </span>
                  <time className="text-sm tabular-nums text-slate-600">{task.time}</time>
                  <span className={'min-w-0 break-words '+(checked?'line-through text-slate-500':task===next?'font-semibold text-blue-700':'')}>{task.title}</span>
                </button>
              </li>
            })}
          </ul>
          <p className="text-xs text-slate-500 mt-2">Use Ajustes → Sincronização para atualizar o diário em outro aparelho.</p>
        </> : <>
          <p className="mt-4 text-slate-600">Inclua uma atividade na rotina semanal para vê-la aqui no dia escolhido.</p>
          <Link className={link+' mt-2'} to="/agenda">Criar atividade <ArrowRight size={16}/></Link>
        </>}
      </section>}
      <div className="contents">
        {enabled(modules,'health')&&<section className="rounded-2xl bg-teal-800 text-white p-5 space-y-3">
          <Link to="/nutricao" className="block font-semibold">Nutrição e água →</Link>
          <p>{intake(0)} kcal · {intake(1)} g de proteína</p>
          {food.some(r=>r.name!=='Água bebida')&&<div className="rounded-xl bg-black/15 p-3 text-sm space-y-2">
           <p className="font-semibold">Açúcares do dia</p>
           {['Totais','Adicionados','Livres'].map((title,k)=>{
             const {value,missing}=total(food,k+9)
             const limit=references[k+9]
             return <div key={title} className="flex justify-between gap-2">
              <span>{title}</span>
              <span className={value!=null&&limit&&value>=limit?'text-amber-200 font-bold':''}>
               {value==null?'Sem dados':value.toLocaleString('pt-BR',{maximumFractionDigits:1})+' g'+(missing?' · parcial':'')}
               {limit!=null&&' · limite '+limit.toLocaleString('pt-BR',{maximumFractionDigits:1})+' g'}
              </span>
             </div>
           })}
           <p className="text-xs text-teal-100">Os tipos se sobrepõem. Não some as linhas.</p>
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-2"><span>{drinks} ml bebidos</span>
          <button className="btn bg-white text-teal-900 p-3" onClick={()=>addFood([...food,water(300)])}>+ 300 ml</button></div>
          <div className="flex gap-3 flex-wrap">
            <Link to="/treinos" className="btn bg-white text-teal-900 p-3">Meus treinos</Link>
            <Link to="/nutricao" className="py-3 text-sm underline">Refeição e peso</Link>
          </div>
        </section>}
        {enabled(modules,'finance')&&<Finances month={month}/>}
        {enabled(modules,'finance')&&<Wealth month={month}/>}
      </div>
      </div>
    </div>
      </div>
    </details>
  </div>
}

type RecordValue = {value: number}
const cents = (rows: RecordValue[]) => rows.reduce((sum,row) => sum+Math.round(row.value*100),0)
function Finances({month}: {month:string}) {
  const [summary, setSummary] = useState<{income:number, expenses:number} | 'error'>()
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let active = true
    const reload = () => refresh(n => n+1)
    const events = ['expenses-synced','api-connectivity','refresh-ledger']
    events.forEach(event => window.addEventListener(event, reload))
    const empty = (err:{status?:number}) => {
      if (err.status === 404) return {value:[]}
      throw err
    }
    const date = month+'-01'
    setSummary(undefined)
    Promise.all([api.getExpenses(date).catch(empty), api.getUserIncomes(date).catch(empty)])
      .then(([expenses,income]) => {
        if (active) setSummary({income:cents(income.value), expenses:cents(expenses.value)})
      })
      .catch(() => { if (active) setSummary('error') })
    return () => {
      active = false
      events.forEach(event => window.removeEventListener(event, reload))
    }
  }, [month,revision])
  return <section className={section}>
    <div className="flex justify-between items-center gap-2">
      <h2 className="font-semibold text-lg">Finanças do mês</h2>
      <Link className={link} to="/dashboard">Detalhes <ChevronRight size={16}/></Link>
    </div>
    {!summary ? <p role="status">Carregando valores…</p> :
      summary === 'error' ? <p>Resumo indisponível. <button className={link} onClick={()=>refresh(n=>n+1)}>Tentar de novo</button></p> :
      <>
        <p className="text-sm text-slate-600 mt-3">Rendas menos gastos</p>
        <strong className={'text-2xl tabular-nums '+(summary.income<summary.expenses?'text-rose-700':'text-slate-900')}>{money(summary.income-summary.expenses)}</strong>
        <div className="grid grid-cols-2 gap-2 my-4">
          <Link to="/income" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">
            <p className="text-sm">Rendas</p><strong>{money(summary.income)}</strong>
          </Link>
          <Link to="/expenses" className="rounded-xl bg-rose-50 p-3 text-rose-800">
            <p className="text-sm">Gastos</p><strong>{money(summary.expenses)}</strong>
          </Link>
        </div>
        <p className="text-xs text-slate-500">Valores da última consulta. Alterações pendentes não entram no cálculo.</p>
      </>}
  </section>
}

function Wealth({month}: {month:string}) {
  const [rows] = useAssets()
  const latest = rows.reduce((last,row)=>row.month<=month && row.month>last ? row.month : last,'')
  const total = (key:string) => rows.filter(r=>r.month===key).reduce((sum,r)=>sum+r.cents,0)
  const start = total(latest.slice(0,4)+'-01')
  const current = total(latest)
  return <section className={section}>
    <h2 className="flex items-center gap-2 font-semibold text-lg"><Landmark size={19}/>Patrimônio</h2>
    {latest ? <>
      <p className="text-sm mt-3 text-slate-600">Último saldo disponível · {latest.split('-').reverse().join('/')}</p>
      <strong className="text-2xl">{money(current)}</strong>
      {start>0 && <p className="text-sm text-slate-600">{(current/start-1).toLocaleString('pt-BR',{style:'percent', maximumFractionDigits:2, signDisplay:'exceptZero'})} desde janeiro</p>}
    </> : <p className="mt-3 text-slate-600">Nenhum saldo informado até este mês.</p>}
    <Link className={link+' mt-2'} to="/patrimonio">{latest?'Distribuição de ativos':'Cadastrar saldo'} <ArrowRight size={16}/></Link>
  </section>
}
