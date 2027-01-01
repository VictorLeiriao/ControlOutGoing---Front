import {ChevronDown, Landmark, Plus} from 'lucide-react'
import Portfolio,{useAssets} from '../components/Portfolio'
import DiarySync from '../components/DiarySync'
import { AlertButton } from '../components/Reminders'
import { useState } from 'react'
import { Asset, Task, money, useRows } from '../services/personal'
import {Appointment,scheduled} from '../services/schedule'

const panel = 'rounded-xl bg-white shadow-sm p-4 space-y-3'
const field = 'border rounded-lg p-3 w-full min-w-0 bg-white'
const action = 'btn btn-primary p-3'
const note = <p className="text-sm text-gray-600">Salvo neste aparelho. Use Sincronizar diário para manter uma cópia no servidor.</p>

const days = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
const pad = (n:number)=>String(n).padStart(2,'0')
async function calendar(tasks:Task[]) {
  const now = new Date()
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ControlOutGoing//Agenda//PT']
  for(const task of tasks) {
    const start = new Date(now)
    const [h,m] = task.time.split(':').map(Number)
    start.setDate(start.getDate() + (task.day-now.getDay()+7)%7)
    start.setHours(h,m,0,0)
    if(start < now) start.setDate(start.getDate()+7)
    const date = String(start.getFullYear())+pad(start.getMonth()+1)+pad(start.getDate())
    const title = task.title.replace(/([\\,;])/g,'\\$1').replace(/[\r\n]/g,' ')
    lines.push('BEGIN:VEVENT','UID:'+task.id+'@controloutgoing',
      'DTSTAMP:'+now.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',
      'DTSTART:'+date+'T'+pad(h)+pad(m)+'00','DURATION:PT1H','RRULE:FREQ=WEEKLY',
      'SUMMARY:'+title,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,
      'TRIGGER:-PT'+task.minutes+'M','END:VALARM','END:VEVENT')
  }
  lines.push('END:VCALENDAR','')
  const file = new File([lines.join('\r\n')],'cronograma.ics',{type:'text/calendar'})
  if(navigator.canShare?.({files:[file]})) {
    try { await navigator.share({files:[file]}); return }
    catch(e) { if(e instanceof Error && e.name==='AbortError') return }
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file); a.download=file.name; a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

export function Agenda(){
  const [rows,save]=useRows<Task>('agenda')
  const [appointments,saveAppointments]=useRows<Appointment>('appointments')
  const [dateKey,selectDate]=useState(()=>{const query=new URLSearchParams(location.search).get('dia');return /^\d{4}-\d\d-\d\d$/.test(query||'')?query!:new Date().toLocaleDateString('sv-SE')})
  const day=new Date(dateKey+'T12:00:00').getDay()
  const blank={id:'',day,time:'09:00',title:'',minutes:10}
  const [form,set]=useState(blank)
  const list=scheduled(rows,appointments,dateKey).sort((a,b)=>a.time.localeCompare(b.time))
  const cancelled=appointments.filter(a=>a.date===dateKey&&a.cancelled)
  return <section className="max-w-2xl mx-auto space-y-4">
    <h1 className="text-2xl font-bold">Cronograma</h1><DiarySync/><AlertButton/>
    <label className="block">Data do cronograma<input className={field} type="date" aria-label="Data do cronograma" value={dateKey} onChange={e=>e.target.value&&selectDate(e.target.value)}/></label>
    <div className="grid grid-cols-7 gap-1">{days.map((d,i)=>
      <button key={d} aria-pressed={day===i} className={'btn py-3 '+(day===i?'btn-primary':'bg-white')}
        onClick={()=>{const date=new Date(dateKey+'T12:00:00');date.setDate(date.getDate()+i-day);selectDate(date.toLocaleDateString('sv-SE'));set({...blank,day:i})}}>{d}</button>)}</div>
    <form className={panel} onSubmit={e=>{
      e.preventDefault()
      if(!form.title.trim()) return
      if(save([...rows.filter(t=>t.id!==form.id),{...form,id:form.id||crypto.randomUUID()}])) set(blank)
    }}>
      <h2 className="font-semibold">Rotina semanal · {days[day]}</h2>
      <input className={field} required maxLength={60} placeholder="Atividade" aria-label="Atividade" value={form.title} onChange={e=>set({...form,title:e.target.value})}/>
      <div className="grid grid-cols-2 gap-2">
        <label>Início<input className={field} type="time" required value={form.time} onChange={e=>set({...form,time:e.target.value})}/></label>
        <label>Alerta<select className={field} value={form.minutes} onChange={e=>set({...form,minutes:+e.target.value})}>
          {[0,5,10,15,30,60].map(n=><option key={n} value={n}>{n?n+' min antes':'Na hora'}</option>)}</select></label>
      </div>
      <button className={action}>{form.id?'Salvar alterações':'Adicionar atividade'}</button>
      {form.id && <button type="button" className="p-3" onClick={()=>set(blank)}>Cancelar</button>}
    </form>
    {!list.length && <p>Sem atividades neste dia.</p>}
    {list.map(t=><article className={panel} key={t.id}>
      <strong className="break-words">{t.time} · {t.title}</strong>
      <div className="text-sm">Alerta {t.minutes?t.minutes+' min antes':'na hora'}</div>
      <div className="flex gap-5 text-primary-700">
        <button onClick={()=>calendar([t])}>Calendário</button>
        {'date' in t ? <button onClick={()=>saveAppointments(appointments.map(r=>r.id===t.id?{...r,cancelled:true}:r))}>Marcar cancelado</button> : <><button onClick={()=>set(t)}>Editar</button><button onClick={()=>{if(confirm('Excluir da rotina semanal?') && save(rows.filter(r=>r!==t))) set(blank)}}>Excluir</button></>}
      </div>
    </article>)}
    {cancelled.length>0&&<details className={panel}><summary>Cancelados · {cancelled.length}</summary>{cancelled.map(a=><div key={a.id} className="flex justify-between gap-3 border-t py-2">{a.time} · {a.title}<button onClick={()=>saveAppointments(appointments.map(r=>r.id===a.id?{...r,cancelled:false}:r))}>Restaurar</button></div>)}</details>}
    <div className={panel}>
      <button className={action} disabled={!rows.length} onClick={()=>calendar(rows)}>Exportar semana (.ics)</button>
      <p className="text-sm">Importe o arquivo no Calendário e confira os alertas. Os eventos duram uma hora e se repetem semanalmente. Alterações e exclusões aqui não atualizam eventos importados.</p>
    </div>{note}
  </section>
}

export function Assets(){
  const [rows,save]=useAssets()
  const now=new Date()
  const [selected,select]=useState('')
  const month=selected||rows.map(r=>r.month).sort().pop()||now.getFullYear()+'-'+pad(now.getMonth()+1)
  const [registered,saveBanks]=useRows<string>('banks')
  const [creating,create]=useState(false)
  const [name,rename]=useState('')
  const [expanded,expand]=useState('')
  const blank={id:'',title:'',amount:'',bank:''}
  const [form,set]=useState(blank)
  const names=new Map<string,string>()
  for(const bank of [...registered,...rows.map(r=>r.bank)]){
    if(!names.has(bankKey(bank)))names.set(bankKey(bank),clean(bank))
  }
  const normalized=rows.map(r=>({...r,bank:names.get(bankKey(r.bank))!}))
  const list=normalized.filter(r=>r.month===month)
  const total=sum(list)
  const banks=Array.from(names,([key,bank])=>{
    const assets=list.filter(r=>r.bank===bank).sort((a,b)=>b.cents-a.cents)
    return {key,bank,assets,balance:sum(assets)}
  }).sort((a,b)=>b.balance-a.balance||a.bank.localeCompare(b.bank,'pt-BR'))
  const duplicate=names.has(bankKey(name))

  function changeMonth(value:string){
    if(!value)return
    select(value)
    expand('')
    set(blank)
  }
  function register(){
    const bank=clean(name)
    if(!bank||duplicate||!saveBanks([...registered,bank]))return
    create(false)
    rename('')
    expand(bankKey(bank))
    set({...blank,bank})
  }
  function submit(){
    const cents=Math.round(Number(form.amount)*100)
    if(!form.title.trim()||!Number.isSafeInteger(cents)||cents<0)return
    const row={bank:form.bank,title:form.title.trim(),month,id:form.id||crypto.randomUUID(),cents}
    if(save([...rows.filter(r=>r.id!==row.id),row]))set(blank)
  }

  return <section className="max-w-2xl mx-auto space-y-4">
    <h1 className="font-bold text-2xl">Distribuição de ativos</h1>
    <div id="asset-list" className="rounded-2xl bg-gradient-to-br from-slate-950 to-teal-800 text-white p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>Patrimônio total</span>
        <input aria-label="Mês" className="rounded-xl p-2 bg-white text-slate-900 max-w-full" type="month" value={month} onChange={e=>changeMonth(e.target.value)}/>
      </div>
      <strong className="block text-3xl tabular-nums">{list.length?money(total):'Sem registros'}</strong>
      <p className="text-sm text-teal-100">{list.length===1?'1 ativo':list.length+' ativos'} neste mês</p>
    </div>
    <div className="flex justify-between items-center">
      <h2 className="font-semibold text-lg">Meus bancos</h2>
      <button className="btn p-3 bg-teal-700 text-white gap-1 rounded-xl" onClick={()=>{create(true);rename('')}}><Plus size={17}/>Novo banco</button>
    </div>
    {creating && <form className={panel} onSubmit={e=>{e.preventDefault();register()}}>
      <label className="block">Banco<input autoFocus required className={field} placeholder="Ex.: Mercado Pago" value={name} onChange={e=>rename(e.target.value)}/></label>
      {duplicate&&<p role="alert" className="text-amber-800">Banco já cadastrado. Abra o cartão abaixo para incluir um ativo.</p>}
      <button disabled={!clean(name)||duplicate} className={action}>Salvar banco</button>
      <button type="button" className="p-3" onClick={()=>create(false)}>Cancelar</button>
    </form>}
    {!banks.length&&!creating&&<p className={panel}>Cadastre um banco ou corretora para adicionar seus ativos e cofrinhos.</p>}
    {banks.map(({key,bank,assets,balance})=>{
      const percent=total?100*balance/total:0
      const open=expanded===key
      const editing=form.bank===bank
      const titles=[...new Set(normalized.filter(r=>r.bank===bank).map(r=>r.title))]
      return <article key={key} className="rounded-2xl bg-white border shadow-sm">
        <button aria-expanded={open} className="w-full p-4 text-left" onClick={()=>{expand(open?'':key);set(blank)}}>
          <span className="flex gap-3 items-center">
            <span className="rounded-xl bg-teal-50 text-teal-800 p-2.5"><Landmark size={21}/></span>
            <span className="flex-1 min-w-0 break-words">
              <strong>{bank}</strong>
              <span className="block text-slate-500 text-xs">{assets.length===1?'1 ativo':assets.length+' ativos'} · {percent.toFixed(1).replace('.',',')}%</span>
            </span>
            <b className="tabular-nums text-sm sm:text-base">{money(balance)}</b>
            <ChevronDown size={17} className={open?'rotate-180':''}/>
          </span>
          <span className="block rounded-full bg-slate-100 mt-3"><span className="block h-1.5 rounded-full bg-teal-600" style={{width:percent+'%'}}/></span>
        </button>
        {open&&<div className="px-4 pb-4 border-t">
          {assets.map(r=><div key={r.id} className="py-3 border-b">
            <div className="flex justify-between gap-3"><strong className="break-words min-w-0">{r.title}</strong><span>{money(r.cents)}</span></div>
            <div className="flex gap-5 text-sm">
              <button className="py-3 text-teal-800" onClick={()=>set({...r,amount:String(r.cents/100)})}>Editar</button>
              <button className="py-3 text-rose-700" onClick={()=>{if(confirm('Excluir este saldo do mês?')&&save(rows.filter(a=>a.id!==r.id)))set(blank)}}>Excluir</button>
            </div>
          </div>)}
          {editing?<form className="space-y-3 pt-4" onSubmit={e=>{e.preventDefault();submit()}}>
            <label className="block">Ativo<input autoFocus className={field} list="asset-titles" required placeholder="Ex.: Cofrinho de viagem" value={form.title} onChange={e=>set({...form,title:e.target.value})}/></label>
            <datalist id="asset-titles">{titles.map(title=><option key={title} value={title}/>)}</datalist>
            <label className="block">Saldo<input className={field} required placeholder="R$ 0,00" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={e=>set({...form,amount:e.target.value})}/></label>
            <button className={action} disabled={!form.title.trim()}>{form.id?'Salvar saldo':'Adicionar ativo'}</button>
            <button type="button" className="p-3" onClick={()=>set(blank)}>Cancelar</button>
          </form>:<button className="btn w-full rounded-xl mt-3 bg-teal-50 text-teal-800 p-3 gap-2" onClick={()=>set({...blank,bank})}><Plus size={16}/>Novo ativo</button>}
          {!normalized.some(r=>r.bank===bank)&&<button className="text-sm text-rose-700 pt-4" onClick={()=>{
            if(confirm('Remover este banco sem ativos?')&&saveBanks(registered.filter(b=>bankKey(b)!==key))){expand('');set(blank)}
          }}>Remover banco</button>}
        </div>}
      </article>
    })}
    <p className="text-sm text-slate-600">Informe o saldo de cada ativo no mês. Os aportes em Investimentos são registrados separadamente.</p>
    <Portfolio rows={normalized} open={m=>{changeMonth(m);document.getElementById('asset-list')?.scrollIntoView()}}/>
    {note}<DiarySync/>
  </section>
}

const clean=(name:string)=>name.trim().replace(/\s+/g,' ')
const bankKey=(name:string)=>clean(name).toLocaleLowerCase('pt-BR')
const sum=(items:Asset[])=>items.reduce((total,r)=>total+r.cents,0)
