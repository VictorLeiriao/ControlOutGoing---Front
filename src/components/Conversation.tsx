import {useEffect,useRef,useState} from 'react'
import api from '../services/ApiService'
import {prefix} from '../services/diarySync'
import {offlineIdea,snapshot} from '../services/conversation'

type Turn={question:string,reply:string,local?:boolean}
export default function Conversation(){
 const [draft,write]=useState('')
 const [turns,show]=useState<Turn[]>([])
 const [summary,include]=useState(false)
 const [waiting,set]=useState('')
 const scroll=useRef<HTMLDivElement>(null)
 const active=useRef<AbortController>()
 useEffect(()=>()=>active.current?.abort(),[])
 useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[turns,waiting])
 async function ask(text:string){
  const question=text.trim()
  if(!question||active.current)return
  const owner=prefix()
  const controller=new AbortController()
  active.current=controller
  const timeout=setTimeout(()=>controller.abort(),50000)
  set(question)
  write('')
  try{
   if(!navigator.onLine)throw Error()
   const history=turns.filter(t=>!t.local).slice(-2).map(t=>({question:t.question.slice(0,400),reply:t.reply.slice(0,600)}))
   const result=await api.authenticatedRequest<{reply:string}>('/assistant',{
    method:'POST',signal:controller.signal,
    body:JSON.stringify({question,history,summary:summary?snapshot():undefined})
   })
   if(!result?.reply?.trim())throw Error()
   if(prefix()===owner&&controller===active.current)show(rows=>[...rows.slice(-11),{question,reply:result.reply}])
  }catch(error){
   if(prefix()!==owner||active.current!==controller)return
   const status=(error as {status?:number}).status
   const reason=status===429?'IA ocupada.':status===401||status===403?'Renove sua sessão para usar a IA.':'IA indisponível.'
   show(rows=>[...rows.slice(-11),{question,reply:reason+' Sugestão do aplicativo\n'+offlineIdea(question),local:true}])
  }finally{
   clearTimeout(timeout)
   if(active.current===controller){active.current=undefined;set('')}
  }
 }
 return <>
  <div className="bg-teal-50 px-4 py-2 text-sm text-teal-900">
   <p>IA no seu PC · somente leitura. Revise as sugestões. A conversa usa as duas últimas trocas e é limpa ao sair deste modo.</p>
   <label className="flex gap-2 py-2"><input type="checkbox" disabled={!!waiting} checked={summary} onChange={e=>{include(e.target.checked);show([])}}/>Incluir resumo do dia e reiniciar conversa</label>
   {summary&&<details><summary>Ver dados incluídos</summary><p className="whitespace-pre-wrap">{snapshot()}</p></details>}
  </div>
  <div ref={scroll} className="flex-1 overflow-y-auto min-h-0 p-3 text-sm bg-slate-100">
   {!turns.length&&!waiting&&<div className="space-y-2">
    {['Como organizar meu dia?','Como revisar meus gastos da semana?','Como manter a rotina nos dias corridos?'].map(q=>
     <button className="block p-3 text-left rounded-xl bg-white text-teal-800" key={q} onClick={()=>ask(q)}>{q}</button>)}
   </div>}
   <div role="log" aria-label="Conversa com IA" className="whitespace-pre-wrap break-words">
    {turns.map((t,i)=><div key={i}>
     <p className="bg-teal-700 text-white rounded-xl p-3 ml-6">{t.question}</p>
     <p className="bg-white text-slate-900 rounded-xl p-3 mr-6 my-3">{t.reply}</p>
    </div>)}
    {waiting&&<><p className="bg-teal-700 text-white rounded-xl p-3 ml-6">{waiting}</p><p role="status" className="p-3">Consultando o modelo local…</p></>}
   </div>
  </div>
  <form className="flex gap-2 p-3 border-t" onSubmit={e=>{e.preventDefault();void ask(draft)}}>
   <textarea rows={2} aria-label="Pergunta à IA" placeholder="Converse sobre sua rotina" className="flex-1 min-w-0 p-2 rounded-xl bg-slate-100" maxLength={800} readOnly={!!waiting} value={draft} onChange={e=>write(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();void ask(draft)}}}/>
   <button className="btn btn-primary self-center p-3" disabled={!!waiting||!draft.trim()}>Perguntar</button>
  </form>
 </>
}
