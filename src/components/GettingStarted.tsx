import {useState} from 'react'
import {Link} from 'react-router-dom'
import {session} from '../services/expenseQueue'

const steps=[
  {label:'Escolher os módulos que você vai usar',to:'/preferencias',hint:'Deixe o menu com as áreas que fazem sentido para você.'},
  {label:'Conferir a sincronização',to:'/sync',hint:'Veja pendências e confirme que seus dados chegaram ao servidor.'},
  {label:'Cadastrar categoria e conta para gastos',to:'/expense-categories',hint:'Depois, cadastre a conta em Debitado.'},
  {label:'Adicionar o primeiro compromisso',to:'/agenda',hint:'Ele aparecerá em Hoje e em Próximas ações.'}
]

export default function GettingStarted(){
  const owner=session()?.owner
  const key='gettingStarted.v1.'+(owner??'guest')
  const [done,setDone]=useState<number[]>(()=>{
    try {const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value.filter((n):n is number=>Number.isInteger(n)&&n>=0&&n<steps.length):[]}
    catch{return []}
  })
  const [hidden,hide]=useState(()=>localStorage.getItem(key+'.hidden')==='yes')
  if(hidden||!owner)return null
  const mark=(index:number)=>{
    const next=done.includes(index)?done.filter(n=>n!==index):[...done,index]
    try{localStorage.setItem(key,JSON.stringify(next));setDone(next)}catch{/* Keep the guide usable when storage is full. */}
  }
  return <section className="rounded-2xl border border-teal-200 bg-teal-50 p-4 sm:p-5 space-y-3" aria-label="Primeiros passos">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-teal-950">Primeiros passos</h2><p className="text-sm text-teal-900">Configure o essencial no seu ritmo · {done.length} de {steps.length} concluídos</p></div>
      <button className="text-sm text-teal-900 underline shrink-0" onClick={()=>{try{localStorage.setItem(key+'.hidden','yes')}catch{/* Local preference only. */}hide(true)}}>Dispensar</button>
    </div>
    <ol className="grid gap-2 sm:grid-cols-2">{steps.map((step,index)=><li key={step.to} className="bg-white rounded-xl p-3 flex gap-2 items-start">
      <input type="checkbox" aria-label={'Concluído: '+step.label} checked={done.includes(index)} onChange={()=>mark(index)} className="mt-1 w-5 h-5 accent-teal-700"/>
      <div><Link className="font-medium text-teal-900 underline" to={step.to}>{step.label}</Link><p className="text-xs text-slate-600 mt-1">{step.hint}</p></div>
    </li>)}</ol>
    <p className="text-xs text-teal-900">Marque cada passo depois de conferir. Este guia é salvo apenas neste aparelho.</p>
  </section>
}
