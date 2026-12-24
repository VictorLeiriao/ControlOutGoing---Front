import {summary,day} from '../services/pocket'
import {useAssets} from '../components/Portfolio'
import {water,Entry} from '../components/Diary'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Check, ChevronRight, Landmark, Plus, Sunrise, Sun, Moon } from 'lucide-react'
import api from '../services/ApiService'
import { Task, money, useRows } from '../services/personal'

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
  const [food,addFood]=useRows<Entry>('nutrition.'+dateKey(now))
  const drinks=food.filter(r=>r.name==='Água bebida').reduce((sum,r)=>sum+r.grams,0)
  const intake=(i:number)=>Math.round(food.reduce((s,r)=>s+(r.v[i]??0)*r.grams/100,0))
  const [agenda] = useRows<Task>('agenda')
  const [done, save] = useRows<string>('done.' + dateKey(now))
  const tasks = agenda.filter(task => task.day === now.getDay()).sort(byTime)
  const pending = tasks.filter(task => !done.includes(task.id))
  const clock = pad(now.getHours()) + ':' + pad(now.getMinutes())
  const next = pending.find(task => task.time >= clock)
  const hour = now.getHours()
  const Icon = hour < 12 ? Sunrise : hour < 18 ? Sun : Moon
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const completed = tasks.length - pending.length
  const month = dateKey(now).slice(0,7)
  return <div className="max-w-5xl mx-auto space-y-5 text-slate-900">
    <header className="rounded-2xl bg-gradient-to-br from-blue-950 to-blue-800 text-white p-5 sm:p-7">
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
      <div className="flex gap-2 flex-wrap mt-5 text-sm font-medium">
        <Link to="/expenses" className="inline-flex gap-1 items-center rounded-xl px-3 py-3 bg-white text-blue-900"><Plus size={17}/>Lançar gasto</Link>
        <Link to="/agenda" className="inline-flex gap-2 items-center rounded-xl px-3 py-3 bg-white/15"><CalendarDays size={17}/>Cronograma</Link>
      </div>
    </header>
    <div className="grid grid-cols-3 gap-2 text-sm font-medium">
     <Link className="bg-teal-50 text-teal-900 p-3 rounded-xl" to="/metas">Metas</Link>
     <Link className="bg-teal-50 text-teal-900 p-3 rounded-xl" to="/semana">{now.getDay()===0?'Fechamento semanal':'Minha semana'}</Link>
     <Link className="bg-teal-50 text-teal-900 p-3 rounded-xl" to="/notas">Anotações</Link>
    </div>
    {now.getDay()===0&&<section className={section}>
     <h2 className="font-semibold">Seu domingo · balanço da semana</h2>
     {summary(day(now)).slice(0,4).map(([title,body])=><p key={title} className="mt-2 text-sm"><b>{title}</b> · {body}</p>)}
     <Link to="/semana" className={link}>Ver finanças, medidas e metas →</Link>
    </section>}
    <div className="grid gap-5 md:grid-cols-2 items-start">
      <section className={section}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-lg">Agenda de hoje</h2>
          <Link className={link} to="/agenda">Editar <ChevronRight size={16}/></Link>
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
          <p className="text-xs text-slate-500 mt-2">Sincronize pelo Cronograma para levar suas conclusões a outro aparelho.</p>
        </> : <>
          <p className="mt-4 text-slate-600">Inclua uma atividade na rotina semanal para vê-la aqui no dia escolhido.</p>
          <Link className={link+' mt-2'} to="/agenda">Criar atividade <ArrowRight size={16}/></Link>
        </>}
      </section>
      <div className="space-y-5 min-w-0">
        <section className="rounded-2xl bg-teal-800 text-white p-5 space-y-3">
          <Link to="/nutricao" className="block font-semibold">Nutrição e água →</Link>
          <p>{intake(0)} kcal · {intake(1)} g de proteína</p>
          <div className="flex flex-wrap items-center justify-between gap-2"><span>{drinks} ml bebidos</span>
          <button className="btn bg-white text-teal-900 p-3" onClick={()=>addFood([...food,water(300)])}>+ 300 ml</button></div>
          <div className="flex gap-3 flex-wrap">
            <Link to="/treinos" className="btn bg-white text-teal-900 p-3">Meus treinos</Link>
            <Link to="/nutricao" className="py-3 text-sm underline">Refeição e peso</Link>
          </div>
        </section>
          <Finances month={month}/>
        <Wealth month={month}/>
      </div>
    </div>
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
      <p className="text-sm mt-3 text-slate-600">Saldo registrado neste aparelho · {latest.split('-').reverse().join('/')}</p>
      <strong className="text-2xl">{money(current)}</strong>
      {start>0 && <p className="text-sm text-slate-600">{(current/start-1).toLocaleString('pt-BR',{style:'percent', maximumFractionDigits:2, signDisplay:'exceptZero'})} desde janeiro</p>}
    </> : <p className="mt-3 text-slate-600">Nenhum saldo informado até este mês.</p>}
    <Link className={link+' mt-2'} to="/patrimonio">{latest?'Distribuição de ativos':'Cadastrar saldo'} <ArrowRight size={16}/></Link>
  </section>
}
