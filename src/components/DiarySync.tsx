import {useEffect,useState} from 'react'
import api from '../services/ApiService'
import {unsent,prefix,sync} from '../services/diarySync'

export default function DiarySync(){
 const [,refresh]=useState(0)
 useEffect(()=>{
  const update=()=>refresh(n=>n+1)
  window.addEventListener('diary-status',update)
  window.addEventListener('storage',update)
  return ()=>{window.removeEventListener('diary-status',update);window.removeEventListener('storage',update)}
 },[])
 const last=localStorage.getItem(prefix()+'lastSync')
 const device=prefix()+'device'
 const [on,toggle]=useState(!!localStorage.getItem(device))
 const [busy,wait]=useState(false)
 const [msg,status]=useState('')
 async function testPush(){
  wait(true)
  try{
   const r=await api.authenticatedRequest<{scheduled:boolean}>('/personal/push/'+localStorage.getItem(device)+'/test',{method:'POST'})
   if(!r.scheduled)throw Error()
   status('Agendado! Bloqueie a tela agora. O alerta deve chegar em 30 a 40 segundos.')
  }catch{status('Falha ao agendar. Verifique a sessão e reative o push.')}
  finally{wait(false)}
 }
 async function run(push:boolean){
  wait(true)
  try{
   if(push&&on){
    const worker=await navigator.serviceWorker.ready
    await (await worker.pushManager.getSubscription())?.unsubscribe()
    await api.authenticatedRequest('/personal/push/'+localStorage.getItem(device),{method:'DELETE'})
    localStorage.removeItem(device);toggle(false);status('Push desativado.');return
   }
   if(push&&(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window)||await Notification.requestPermission()!=='granted'))throw Error()
   if(!await sync())return
   if(push){
    const {key}=await api.authenticatedRequest<{key:string}>('/personal/key')
    if(!key||!navigator.serviceWorker.controller)throw Error()
    const worker=await navigator.serviceWorker.ready
    const sub=await worker.pushManager.subscribe({applicationServerKey:key,userVisibleOnly:true})
    const id=crypto.randomUUID()
    const k=sub.toJSON().keys!
    await api.authenticatedRequest('/personal/push',{method:'POST',body:JSON.stringify({device:id,endpoint:sub.endpoint,p256:k.p256dh,auth:k.auth,zone:Intl.DateTimeFormat().resolvedOptions().timeZone})})
    localStorage.setItem(device,id)
    localStorage.removeItem(prefix()+'alerts')
    toggle(true)
   }
   status(push?'Push ativado.':'Diário sincronizado.')
  }catch{status('Não concluído. Confira conexão, sessão, permissão e configuração da API.')}
  finally{wait(false)}
 }
 return <div className="rounded-xl border p-4 bg-white space-y-2 text-sm">
 <b>Diário e notificações</b>
 <p role="status">{!('Notification' in window)||!('PushManager' in window)?'Notificações indisponíveis neste navegador. No iPhone, abra o app instalado pela Tela de Início.':Notification.permission==='denied'?'Notificações bloqueadas. Libere a permissão nos ajustes do navegador ou aparelho.':on&&Notification.permission==='granted'?'Push cadastrado neste aparelho. Use o teste abaixo para conferir a entrega.':'Ative o push neste aparelho para receber avisos com o app fechado.'}</p>
 <p>Sincronizar envia agenda, hábitos, metas, anotações, patrimônio e dados de saúde ao seu servidor e ativa o envio de alterações. O botão também atualiza lançamentos, cartões, ativos e cadastros financeiros. Ao reconectar, o app tenta reenviar pendências. Com a tela aberta, busca novas versões a cada 30 segundos. Para resolver conflitos, sincronize manualmente. O botão do topo inclui fotos criptografadas, sem enviar as senhas. A central mantém versões divergentes. Push precisa do servidor ligado e pode mostrar atividades na tela bloqueada.</p>
 <div className="flex gap-2 flex-wrap">
 <button disabled={busy} className="btn btn-secondary p-3" onClick={()=>{status('');window.dispatchEvent(new Event('sync-now'))}}>Sincronizar tudo</button>
 <button disabled={busy} className="btn btn-primary p-3" onClick={()=>run(true)}>{on?'Desativar push':'Ativar push'}</button>
 {on&&<button disabled={busy} className="btn btn-primary p-3" onClick={testPush}>Testar em 30 segundos</button>}</div>
 <p>Última sincronização do diário · {last?new Date(last).toLocaleString('pt-BR'):'sem registro'}</p>
 <p className="break-words">{unsent().length?'Pendentes no diário · '+unsent().map(k=>k.slice(prefix().length)).join(', '):'Nenhum envio pendente no diário.'}</p>
 <p role="status">{msg}</p>
 </div>
}
