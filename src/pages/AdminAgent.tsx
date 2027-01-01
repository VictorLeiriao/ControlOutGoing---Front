import {useEffect,useState} from 'react'
import {adminRequests,adminState,AdminRequest,AdminState,sendAdminRequest} from '../services/adminAgent'

const labels={queued:'Na fila',running:'Em andamento',completed:'Concluído',failed:'Falhou'}
export default function AdminAgent(){
 const [access,setAccess]=useState<AdminState|null>(null)
 const [rows,setRows]=useState<AdminRequest[]>([])
 const [text,setText]=useState('')
 const [error,setError]=useState('')
 const [sending,setSending]=useState(false)
 useEffect(()=>{
  let active=true
  const refresh=async()=>{
   if(document.hidden)return
   try{
    const state=await adminState()
    if(!active)return
    setAccess(state)
    if(state.admin)setRows(await adminRequests())
   }catch{if(active)setError('Não foi possível consultar o agente no servidor.')}
  }
  void refresh()
  const timer=setInterval(()=>void refresh(),5000)
  return()=>{active=false;clearInterval(timer)}
 },[])
 async function send(){
  if(!text.trim()||sending)return
  setSending(true);setError('')
  try{await sendAdminRequest(text.trim());setText('');setRows(await adminRequests())}
  catch{setError('Não foi possível enviar a mensagem. Tente novamente.')}
  finally{setSending(false)}
 }
 if(access&&!access.admin)return <section className="card p-5"><h1 className="text-xl font-semibold">Acesso administrativo</h1><p>Esta conta não tem acesso ao agente do projeto.</p></section>
 return <div className="max-w-2xl mx-auto space-y-4">
  <header><h1 className="text-2xl font-bold">Agente do projeto</h1><p className="text-sm text-slate-600">Peça melhorias e consulte o andamento das tarefas do ControlOutGoing.</p></header>
  <section className="card p-4 text-sm"><p>{access?.contextUpdatedAt?`Contexto atualizado em ${new Date(access.contextUpdatedAt).toLocaleString('pt-BR')} · ${access.threads} conversas indexadas`:'Preparando contexto das conversas…'}</p><p className="text-slate-600 mt-1">O agente usa uma conversa separada no Codex e consulta o histórico do projeto antes de responder. Pedidos entram na fila do PC; mantenha o servidor ligado.</p></section>
  <form className="card p-4 space-y-3" onSubmit={event=>{event.preventDefault();void send()}}><label className="block font-medium" htmlFor="admin-message">Mensagem para o agente</label><textarea id="admin-message" className="input w-full min-h-32" maxLength={4000} value={text} onChange={event=>setText(event.target.value)} placeholder="Ex.: como está o andamento da correção do clima?"/><button className="btn btn-primary p-3" disabled={!access?.admin||!text.trim()||sending}>{sending?'Enviando…':'Enviar pedido'}</button></form>
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <section className="space-y-3" aria-label="Histórico de pedidos">{rows.map(row=><article className="card p-4 space-y-2" key={row.id}><div className="text-xs text-slate-500">{new Date(row.createdUtc).toLocaleString('pt-BR')} · {labels[row.state]}</div><p className="whitespace-pre-wrap font-medium">{row.body}</p>{row.reply&&<div className="border-t pt-3 whitespace-pre-wrap text-sm">{row.reply}</div>}</article>)}{access?.admin&&!rows.length&&<p className="text-sm text-slate-600">Nenhum pedido ainda.</p>}</section>
 </div>
}
