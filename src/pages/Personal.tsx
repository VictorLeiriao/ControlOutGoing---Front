import Portfolio,{useAssets} from '../components/Portfolio'
import DiarySync from '../components/DiarySync'
import { AlertButton } from '../components/Reminders'
import { useState } from 'react'
import { Asset, Task, money, useRows } from '../services/personal'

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
  const [day,select]=useState(new Date().getDay())
  const blank={id:'',day,time:'09:00',title:'',minutes:10}
  const [form,set]=useState(blank)
  const list=rows.filter(t=>t.day===day).sort((a,b)=>a.time.localeCompare(b.time))
  return <section className="max-w-2xl mx-auto space-y-4">
    <h1 className="text-2xl font-bold">Cronograma</h1><DiarySync/><AlertButton/>
    <div className="grid grid-cols-7 gap-1">{days.map((d,i)=>
      <button key={d} aria-pressed={day===i} className={'btn py-3 '+(day===i?'btn-primary':'bg-white')}
        onClick={()=>{select(i);set({...blank,day:i})}}>{d}</button>)}</div>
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
        <button onClick={()=>set(t)}>Editar</button>
        <button onClick={()=>{if(confirm('Excluir da rotina semanal?') && save(rows.filter(r=>r!==t))) set(blank)}}>Excluir</button>
      </div>
    </article>)}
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
  const blank={bank:'',title:'',amount:'',id:''}
  const [form,set]=useState(blank)
  const list=rows.filter(r=>r.month===month).sort((a,b)=>b.cents-a.cents)
  const sum=(items:Asset[])=>items.reduce((s,r)=>s+r.cents,0)
  const total=sum(list)

  return <section className="max-w-2xl mx-auto space-y-4">
    <h1 className="font-bold text-2xl">Distribuição de ativos financeiros</h1>
    <input aria-label="Mês" className={field} type="month" value={month} onChange={e=>{if(e.target.value){select(e.target.value);set(blank)}}}/>
    <div className="rounded-xl bg-primary-700 text-white p-5 space-y-2">
      <p>Saldo de {month.split('-').reverse().join('/')}</p><strong className="text-3xl">{list.length?money(total):'Sem registros'}</strong>
      <div className="flex gap-4"><button onClick={()=>document.getElementById('asset-form')?.scrollIntoView()}>Adicionar saldo ↓</button>
      {!!list.length&&<button onClick={()=>document.getElementById('asset-list')?.scrollIntoView()}>Ver ativos ↓</button>}</div>
    </div>
    <Portfolio rows={rows} open={m=>{select(m);set(blank);document.getElementById('asset-list')?.scrollIntoView()}}/>
    <div id="asset-list" className="font-semibold">Ativos · {month.split('-').reverse().join('/')}</div>
    <form id="asset-form" className={panel} onSubmit={e=>{
      e.preventDefault()
      if(!form.bank.trim() || !form.title.trim()) return
      const row={bank:form.bank.trim(),title:form.title.trim(),month,id:form.id||crypto.randomUUID(),cents:Math.round(Number(form.amount)*100)}
      if(save([...rows.filter(r=>r.id!==row.id),row])) set(blank)
    }}>
      <p>Informe o saldo de cada ativo no mês. Os aportes em Investimentos são registrados separadamente.</p>
      <input className={field} required placeholder="Banco ou corretora" aria-label="Banco" value={form.bank} onChange={e=>set({...form,bank:e.target.value})}/>
      <input className={field} required placeholder="Ativo ou cofrinho" aria-label="Ativo" value={form.title} onChange={e=>set({...form,title:e.target.value})}/>
      <input className={field} required placeholder="Saldo em R$" aria-label="Saldo" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount} onChange={e=>set({...form,amount:e.target.value})}/>
      <button className={action}>{form.id?'Salvar saldo':'Adicionar ativo'}</button>
      {form.id && <button type="button" className="p-3" onClick={()=>set(blank)}>Cancelar</button>}
    </form>
    {list.map(r=>{
      const percent=total?100*r.cents/total:0
      return <article key={r.id} className={panel}>
        <strong className="break-words">{r.bank} · {r.title}</strong>
        <div className="flex justify-between">{money(r.cents)}<span>{percent.toFixed(1).replace('.',',')}%</span></div>
        <div className="rounded-full bg-gray-100"><div className="h-2 rounded-full bg-primary-600" style={{width:percent+'%'}}/></div>
        <div className="flex gap-6 text-primary-700">
          <button onClick={()=>set({...r,amount:String(r.cents/100)})}>Editar</button>
          <button onClick={()=>{if(confirm('Excluir este saldo do mês?') && save(rows.filter(a=>a!==r))) set(blank)}}>Excluir</button>
        </div>
      </article>
    })}{note}<DiarySync/>
  </section>
}
