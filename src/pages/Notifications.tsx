import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import api from '../services/ApiService'
import {prefix} from '../services/diarySync'
type Notice={id:string,device:string,body:string,url:string,createdUtc:string,dueUtc:string,state:string,parentId?:string}
type Device={device:string,zone:string,lastMinute?:number,testAt?:string}
const status:Record<string,string>={pending:'Adiado',sending:'Envio em andamento',accepted:'Aceito pelo serviço push',failed:'Falha no envio',unknown:'Resultado incerto',cancelled:'Adiamento cancelado'}
const date=(value:string)=>new Date(value.endsWith('Z')?value:value+'Z').toLocaleString('pt-BR')
export default function Notifications(){
 const [rows,setRows]=useState<Notice[]>([]),[devices,setDevices]=useState<Device[]>([]),[msg,message]=useState(''),[busy,setBusy]=useState(false)
 async function load(){const data=await api.authenticatedRequest<{rows:Notice[],devices:Device[]}>('/notifications');setRows(data.rows);setDevices(data.devices)}
 useEffect(()=>{void load().catch(()=>message('Não foi possível carregar os avisos. Verifique a conexão.'))},[])
 async function act(job:()=>Promise<unknown>,success:string){setBusy(true);message('');try{await job();await load();message(success)}catch{message('Não foi possível concluir. Confira a conexão, o cadastro push e se o aviso já foi adiado.')}finally{setBusy(false)}}
 const local=localStorage.getItem(prefix()+'device')
 const allowed=['/meu-dia','/agenda','/planejamento','/trader']
 const [group,chooseGroup]=useState<'today'|'soon'|'resolved'>('today')
 const visible=rows.filter(row=>{const pending=row.state==='pending';const today=new Date().toDateString()===new Date(row.dueUtc+'Z').toDateString();return group==='today'?pending&&today:group==='soon'?pending&&!today:!pending})
 return <div className="max-w-2xl mx-auto space-y-4"><h1 className="text-2xl font-bold">Histórico de avisos</h1>
 <nav aria-label="Organizar avisos" className="grid grid-cols-3 gap-2">{([['today','Hoje'],['soon','Em breve'],['resolved','Histórico']] as const).map(([key,title])=><button key={key} aria-pressed={group===key} className={'rounded-xl p-3 '+(group===key?'bg-teal-800 text-white':'bg-white')} onClick={()=>chooseGroup(key)}>{title}</button>)}</nav>
 <section className="card p-4 space-y-2"><p>Mostra as últimas 100 tentativas de envio do servidor nos últimos 90 dias. Aceito pelo serviço push significa que o provedor recebeu o pedido. A exibição na tela depende do aparelho.</p>
 <p>O adiamento envia novamente o conteúdo deste aviso ao mesmo aparelho. Respeita o horário de silêncio e pode chegar após o horário escolhido se o servidor ficar desligado.</p>
 <Link className="underline" to="/sync">Configurar e testar notificações</Link>
 <p>{'Notification' in window?'Permissão neste navegador · '+({granted:'permitida',denied:'bloqueada',default:'ainda não solicitada'}[Notification.permission]):'Notificações indisponíveis neste navegador.'}</p>
 {devices.length===0?<p>Nenhum aparelho cadastrado para push.</p>:devices.map((d,i)=><div className="border rounded p-2" key={d.device}><b>{d.device===local?'Este aparelho':'Aparelho '+(i+1)}</b><p>{d.zone} · Última verificação do servidor {d.lastMinute?new Date(d.lastMinute*60000).toLocaleString('pt-BR'):'ainda sem registro'}</p></div>)}
 <button className="btn btn-secondary p-2" disabled={busy} onClick={()=>act(load,'Histórico atualizado.')}>Atualizar histórico</button></section>
 <p role="status">{msg}</p>
 {rows.length===0&&<p>Nenhuma tentativa de envio registrada nesta versão.</p>}
 {visible.map(row=><article className="card p-4 space-y-2" key={row.id}><p className="font-semibold break-words">{row.body}</p><p className="text-sm">{status[row.state]||row.state} · {date(row.createdUtc)} · {row.device===local?'este aparelho':'outro aparelho'}</p>
 {row.state==='pending'&&<p>Programado para {date(row.dueUtc)}</p>}
 <div className="flex flex-wrap gap-2"><Link className="btn btn-secondary p-2" to={allowed.includes(row.url)?row.url:'/meu-dia'}>Abrir</Link>
 {['accepted','failed','unknown'].includes(row.state)&&[10,30].map(minutes=><button className="btn btn-secondary p-2" key={minutes} disabled={busy||rows.some(n=>n.parentId===row.id&&n.state==='pending')} onClick={()=>act(()=>api.authenticatedRequest('/notifications/'+row.id+'/snooze',{method:'POST',body:JSON.stringify({minutes})}),'Aviso adiado por '+minutes+' minutos.')}>Adiar {minutes} min</button>)}
 {row.state==='pending'&&<button className="btn btn-secondary p-2" disabled={busy} onClick={()=>act(()=>api.authenticatedRequest('/notifications/'+row.id,{method:'DELETE'}),'Adiamento cancelado.')}>Cancelar adiamento</button>}</div></article>)}
 </div>
}
