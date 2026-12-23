import { useEffect, useRef, useState } from 'react'
import { Bot, MessageCircle, Send, X } from 'lucide-react'
import api from '../services/ApiService'

type Choice = { label: string, id: string }
type Reply = { turn: string, messages: string[], buttons: Choice[][], refresh: boolean }
type Line = { text: string, mine?: boolean }

export default function FinanceChat({ onChange }: { onChange: () => void }) {
  const panel = useRef<HTMLDialogElement>(null)
  const feed = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [reply, setReply] = useState<Reply>()
  const [draft, setDraft] = useState('')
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
  }, [lines, busy])

  async function send(text: string, button?: string) {
    if (busy || !text.trim()) return
    setBusy(true)
    if (lines.length) setLines(old => [...old, { text, mine: true }])
    try {
      const result = await api.authenticatedRequest<Reply>('/chat', {
        method: 'POST',
        body: JSON.stringify({ turn: reply?.turn, text: button ? undefined : text, button })
      })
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
        : 'Sem resposta. Verifique a conexão e confira seus registros antes de repetir. Toque em Menu para voltar.'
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
        if (!lines.length) void send('/menu')
        else if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
      }}><MessageCircle /></button>
    <dialog ref={panel} aria-label="Chat financeiro" className="finance-chat backdrop:bg-gray-900/30">
      <header className="flex items-center gap-2 px-4 py-2 bg-gray-800 text-white">
        <Bot className="text-primary-400"/><strong className="flex-1">FinanceApp</strong>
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
        {!busy && reply?.buttons.map((row, i) =>
          <div key={i} className="flex gap-2 mb-2 flex-wrap">
            {row.map(b => <button key={b.id} onClick={() => send(b.label, b.id)}
              className="flex-1 min-w-[5rem] min-h-[44px] break-words rounded-xl border border-primary-200 bg-white text-primary-700 font-medium p-2 hover:bg-primary-50">{b.label}</button>)}
          </div>)}
      </div>
      <form className="flex gap-2 p-3 border-t" onSubmit={e => { e.preventDefault(); void send(draft.trim()) }}>
        <textarea rows={2} maxLength={4096} aria-label="Mensagem" placeholder="Mensagem ou /menu"
          className="min-w-0 flex-1 resize-none rounded-xl bg-gray-100 px-3 py-2 text-base"
          value={draft} readOnly={busy} onChange={e => setDraft(e.target.value)}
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
