import {useEffect,useState} from 'react'
import api from '../services/ApiService'
import {session} from '../services/expenseQueue'

type State={enabled:boolean,hasConsent:boolean,configured:boolean,destination?:string,confirmation?:string,lastWeek?:string,delivery?:string}
const labels:Record<string,string>={sent:'enviado',sending:'envio iniciado',retry:'nova tentativa pendente',unknown:'sem confirmação, não será reenviado',rejected:'recusado pelo Telegram'}
export default function TelegramWeekly(){
 const owner=session()?.owner
 const [current,show]=useState<State>()
 const [busy,wait]=useState(false)
 const [error,status]=useState('')
 async function load(change?:boolean){
  if(!owner||busy)return
  if(change&&!confirm('Autorizar o envio automático das suas finanças e dos totais de atividades, treinos e alimentação para o Telegram '+current?.destination+'?'))return
  wait(true)
  status('')
  try{
   const response=await api.authenticatedRequest<State>('/weekly-telegram',change===undefined?{method:'GET'}:{
    method:'POST',body:JSON.stringify({enabled:change,confirmation:current?.confirmation})
   })
   if(owner!==session()?.owner||typeof response.enabled!=='boolean')throw Error()
   show(response)
  }catch{
   show(undefined)
   status('Não foi possível confirmar o estado do envio. Reconecte e consulte novamente.')
  }finally{wait(false)}
 }
 useEffect(()=>{void load()},[owner])
 return <section className="card p-4 space-y-3">
  <h2 className="font-semibold">Resumo semanal pelo Telegram</h2>
  <p className="text-sm">Domingo às 20h, horário de Brasília, mesmo com o aplicativo fechado. Se o servidor estiver desligado, envia o resumo mais recente ao voltar.</p>
  <p className="text-sm">Inclui rendas, gastos, saldo, gastos anteriores e contagens de atividades, dias de treino e alimentação sincronizados. Não inclui fotos nem anotações.</p>
  {current?.configured?<><p>Conversa privada · {current.destination} · {current.enabled?'Ativo':'Desativado'}</p>
   <p className="text-sm">Inicie a conversa com o bot no Telegram antes de ativar. Confira os últimos dígitos do seu ID.</p>
   <button disabled={busy} className="btn btn-secondary p-3" onClick={()=>void load(!current.enabled)}>{current.enabled?'Desativar envio semanal':'Autorizar envio semanal'}</button></>:
   current&&<p className="text-sm">Não há um destino privado único configurado para esta conta. Envio indisponível.</p>}
  {current?.hasConsent&&!current.enabled&&<button className="btn btn-secondary p-3" disabled={busy} onClick={()=>void load(false)}>Revogar autorização anterior</button>}
  {current?.lastWeek&&<p className="text-sm">Semana até {current.lastWeek.split('-').reverse().join('/')} · {labels[current.delivery||'']||'sem confirmação'}</p>}
  <p role="status" className="text-sm">{busy?'Consultando o servidor…':error}</p>
  <button className="text-sm underline" disabled={busy} onClick={()=>void load()}>Consultar estado do envio</button>
 </section>
}
