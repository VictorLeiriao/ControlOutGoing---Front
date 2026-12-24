import { useEffect, useRef, useState } from 'react'
import { Bot, MessageCircle, Send, X } from 'lucide-react'
import api from '../services/ApiService'

import {answer,Action,applyAction} from '../services/assistant'
import {mealDraft,water,Entry} from './Diary'
import {prefix,upload} from '../services/diarySync'
type Choice = { label: string, id: string }
type Reply = { turn: string, messages: string[], buttons: Choice[][], refresh: boolean }
type Line = { text: string, mine?: boolean }

export default function FinanceChat({ onChange }: { onChange: () => void }) {
  const panel = useRef<HTMLDialogElement>(null)
  const feed = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [reply, setReply] = useState<Reply>()
  const [draft, setDraft] = useState('')
  const [preview,review]=useState<ReturnType<typeof mealDraft>>([])
  const [choices,pick]=useState<number[]>([])
  const [meal,category]=useState('Almoço')
  function confirmMeal(){
    const key=prefix()+'nutrition.'+new Date().toLocaleDateString('sv-SE')
    const entries:Entry[]=preview.map((r,i)=>r.name==='agua'?water(r.grams):{...r.options[choices[i]],grams:r.grams,meal})
    try{
      const rows=JSON.parse(localStorage.getItem(key)||'[]')
      localStorage.setItem(key,JSON.stringify([...rows,...entries]))
      localStorage.setItem('dirty.'+key,'yes')
      if(localStorage.getItem(prefix()+'sync'))void upload(key).catch(()=>{})
      review([]);setDraft('');setLines(old=>[...old,{text:'Registrado no diário de hoje.'}]);onChange()
    }catch{alert('Erro ao registrar a refeição.')}
  }
  const [action,prepare]=useState<Action>()
  const [exercise,remember]=useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = panel.current
    if (!viewport || !dialog) return
    function resize() {
      dialog!.style.setProperty('--visible-height', viewport!.height + 'px')
      dialog!.style.setProperty('--visible-top', viewport!.offsetTop + 'px')
      if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [])

  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [lines, busy,preview,action])

  async function send(text: string, button?: string) {
    if (busy || !text.trim()) return
    prepare(undefined)
    if(!button&&/^(comi|bebi|tomei|refeição|\/comida)\b/i.test(text)){
      const items=mealDraft(text)
      review(items);pick(items.map(item=>item.name==='agua'?0:-1))
      if(!items.length)setLines(old=>[...old,{text:'Exemplo: comi 150 g de arroz e tomei 300 ml de água.'}])
      return
    }
    review([])
    setBusy(true)
    if (lines.length) setLines(old => [...old, { text, mine: true }])
    try {
      if(!button&&text!=='/menu'){
        const local=await answer(text,exercise)
        if(local){
          if(local.exercise)remember(local.exercise)
          prepare(local.action);setDraft('');setReply(undefined)
          setLines(old=>[...old,{text:local.text}].slice(-80))
          return
        }
      }
      const result = await api.authenticatedRequest<Reply>('/chat', {
        method: 'POST',
        body: JSON.stringify({ turn: reply?.turn, text: button ? undefined : text, button })
      })
      if(!Array.isArray(result.messages)||!Array.isArray(result.buttons))throw Error()
      setReply(result)
      setDraft('')
      setLines(old => [...old, ...result.messages.map(text => ({ text }))].slice(-80))
      if (result.refresh) onChange()
    } catch (error) {
      setReply(undefined)
      const status = (error as { status?: number }).status
      const message = status === 409 ? 'Conversa expirada. Toque em Menu para recomeçar.'
        : status === 401 || status === 403 ? 'Sessão inválida. Entre novamente para usar o chat.'
        : status === 400 ? 'Mensagem inválida. Toque em Menu e confira o formato.'
        : status ? `Erro do servidor (HTTP ${status}). Confira seus registros antes de repetir.`
        : 'Chat financeiro indisponível. Para registrar alimentos aqui, digite Comi 150 g de arroz.'
      setLines(old => [...old, { text: message }])
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button aria-label="Abrir chat financeiro" aria-haspopup="dialog"
      className="fixed z-30 right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:right-6 p-4 rounded-full shadow-lg bg-primary-600 hover:bg-primary-700 text-white"
      onClick={() => {
        panel.current?.showModal()
        if (!lines.length) setLines([{text:'Posso consultar seus dados, registrar um treino ou anotar uma ideia. Para gastos e rendas, toque em Menu.'}])
        else if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
      }}><MessageCircle /></button>
    <dialog ref={panel} aria-label="Chat financeiro e pessoal" className="finance-chat backdrop:bg-gray-900/30">
      <header className="flex items-center gap-2 px-4 py-2 bg-gray-800 text-white">
        <Bot className="text-primary-400"/><strong className="flex-1">Assistente</strong>
        <button disabled={busy} className="px-3 h-11 text-sm" onClick={() => send('/menu')}>Menu</button>
        <button aria-label="Fechar chat" className="p-2" onClick={() => panel.current?.close()}><X/></button>
      </header>
      <div ref={feed} className="flex-1 overflow-y-auto overscroll-contain bg-slate-100 p-3 text-sm">
        <div role="log" aria-label="Mensagens">
          {lines.map(({ text, mine }, i) =>
            <div key={i} className={'mb-3 w-fit max-w-[94%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 shadow-sm ' +
              (mine ? 'ml-auto bg-primary-600 text-white rounded-br-sm' : 'bg-white text-gray-800 rounded-bl-sm')}>{text}</div>)}
          {busy && <p role="status">Processando…</p>}
        </div>
        {!busy&&!action&&!preview.length&&<div className="flex flex-wrap gap-2 mb-2">
          {['Minha agenda','Qual treino hoje?','Minhas metas','Resumo semanal','Quanto falta de proteína?','Quanto posso gastar?','Como está meu patrimônio?'].map(q=>
          <button key={q} className="text-primary-800 bg-white rounded-lg border p-2" onClick={()=>send(q)}>{q}</button>)}
        </div>}
        {action&&<div className="flex gap-2">
          <button className="btn btn-primary p-3" onClick={()=>{
            try{
              applyAction(action);prepare(undefined)
              setLines(old=>[...old,{text:'Salvo no diário.'}]);onChange()
            }catch{alert('Falha ao salvar. Confira sua sessão e o espaço disponível.')}
          }}>Confirmar e salvar</button>
          <button className="p-2" onClick={()=>prepare(undefined)}>Cancelar</button>
        </div>}
        {preview.length>0&&<div className="rounded-xl bg-white p-3 space-y-3">
          <strong>Revise os itens identificados para hoje</strong>
          <select className="w-full border p-2" value={meal} onChange={e=>category(e.target.value)}>{['Café da manhã','Almoço','Jantar','Lanche'].map(m=><option key={m}>{m}</option>)}</select>
          {preview.map((r,i)=><div key={i}>{r.grams} {r.liquid?'ml':'g'} · {r.name}
            {r.liquid!==(r.name==='agua')?<p>Use ml para água e g para alimentos.</p>:r.options.length?
            <select className="w-full p-2 border" value={choices[i]} onChange={e=>pick(choices.map((v,j)=>i===j?+e.target.value:v))}>
              <option value="-1">Selecionar alimento</option>
              {r.options.map((f,j)=><option key={j} value={j}>{f.name} · {f.v[0]==null?'sem kcal':Math.round(f.v[0]*r.grams/100)+' kcal'}</option>)}</select>:<p>Não encontrado. Edite a mensagem.</p>}</div>)}
          <button className="btn btn-primary p-3" disabled={preview.some((r,i)=>choices[i]<0||r.liquid!==(r.name==='agua')||r.grams<=0||r.grams>10000)} onClick={confirmMeal}>Confirmar registro</button>
          <button className="p-2" onClick={()=>review([])}>Cancelar</button>
        </div>}
        {!busy && reply?.buttons.map((row, i) =>
          <div key={i} className="flex gap-2 mb-2 flex-wrap">
            {row.map(b => <button key={b.id} onClick={() => send(b.label, b.id)}
              className="flex-1 min-w-[5rem] min-h-[44px] break-words rounded-xl border border-primary-200 bg-white text-primary-700 font-medium p-2 hover:bg-primary-50">{b.label}</button>)}
          </div>)}
      </div>
      <form className="flex gap-2 p-3 border-t" onSubmit={e => { e.preventDefault(); void send(draft.trim()) }}>
        <textarea rows={2} maxLength={4096} aria-label="Mensagem" placeholder="Comi 150 g de arroz ou /menu"
          className="min-w-0 flex-1 resize-none rounded-xl bg-gray-100 px-3 py-2 text-base"
          value={draft} readOnly={busy} onChange={e => {review([]);prepare(undefined);setDraft(e.target.value)}}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer:fine)').matches) {
              e.preventDefault()
              void send(draft.trim())
            }
          }}/>
        <button aria-label="Enviar" disabled={busy || !draft.trim()} className="rounded-full self-center p-3 bg-primary-600 text-white disabled:opacity-40"><Send size={20}/></button>
      </form>
    </dialog>
  </>
}
