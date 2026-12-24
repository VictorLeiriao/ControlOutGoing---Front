import {useState} from 'react'
import api from '../services/ApiService'
import {keys,prefix,sync} from '../services/diarySync'

export default function DiarySync(){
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
   if(push&&(!('PushManager' in window)||await Notification.requestPermission()!=='granted'))throw Error()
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
 <p>Sincronizar envia agenda, metas, anotações, patrimônio e dados de saúde ao seu servidor e ativa o envio de alterações. Repita para receber mudanças de outro aparelho. Ao receber dados novos, a tela recarrega. Nesse caso, toque novamente para ativar push. Push precisa do servidor ligado e pode mostrar atividades na tela bloqueada.</p>
 <div className="flex gap-2 flex-wrap">
 <button disabled={busy} className="btn btn-secondary p-3" onClick={()=>run(false)}>Sincronizar diário</button>
 <button disabled={busy} className="btn btn-primary p-3" onClick={()=>run(true)}>{on?'Desativar push':'Ativar push'}</button>
 {on&&<button disabled={busy} className="btn btn-primary p-3" onClick={testPush}>Testar em 30 segundos</button>}</div>
 <p role="status">{msg|| (keys().some(k=>localStorage.getItem('dirty.'+k))?'Há dados locais pendentes.':'')}</p>
 </div>
}
