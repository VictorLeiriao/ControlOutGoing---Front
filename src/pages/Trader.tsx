import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {ArrowDownRight,ArrowUpRight,RefreshCw} from 'lucide-react'
import api from '../services/ApiService'
import {useRows} from '../services/personal'
import {pretty} from '../services/pocket'

type Watch={ticker:string,code:string,threshold:number,alerts:boolean,ceiling?:number,thesis?:string,review?:string,reviewedAt?:string}
type Filing={title:string,date:string,url:string,reason:string,severity:string}
type Report={status:string,severity:string,items:Filing[],code:string,issuer:string,updatedAt:string}
type Quote={symbol:string,price:number,source:string,at:string,mean:number|null,change:number|null,previous:number|null,distance:number|null,high:number|null,low:number|null,stale:boolean,samples:number,series:number[]}
const panel='bg-white border rounded-2xl p-4 space-y-3 min-w-0'
const field='block rounded-xl w-full p-3 mt-1 border'
const brl=(n:number|null)=>n==null?'—':n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const pct=(n:number|null)=>n==null?'—':n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'})+'%'
const time=(iso:string)=>new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})+' BRT'
const safe=(url:string)=>{try{const u=new URL(url);return u.protocol==='https:'&&u.hostname.endsWith('.cvm.gov.br')}catch{return false}}
function evaluate(q:Quote|null|undefined,c:Report|null|undefined,w:Watch){
 if(c?.severity==='critical')return ['Revisão prioritária','Leia o documento completo e confirme se a continuidade da própria empresa está em risco. Só reavalie a permanência se a ameaça à solvência for confirmada. Uma menção isolada pode tratar de outra empresa ou do fim do processo.']
 if(!q||q.stale||!q.mean||c?.status!=='ok')return ['Aguardar informações','Confira a identificação do emissor, a atualidade da cotação e o histórico de preços antes de avaliar um aporte.']
 if(c.severity==='watch')return ['Revisar comunicados','Verifique o impacto dos documentos sobre caixa e dívida antes de avaliar o próximo aporte.']
 if(w.ceiling&&q.price>w.ceiling)return ['Aguardar · acima do teto','O preço supera o teto de estudo que você definiu.']
 if(q.price<=q.mean)return ['Avaliar aporte','O preço está na média dos últimos 20 fechamentos ou abaixo dela. Confira balanços, preço justo, diversificação e a sua tese antes de decidir.']
 return ['Aguardar · acima da referência','A média de 20 fechamentos ficou abaixo da cotação. Essa diferença não determina valor justo nem sugere venda.']
}
function Chart({values}:{values:number[]}){
 if(values.length<2)return null
 const lo=Math.min(...values),hi=Math.max(...values)
 const coords=values.map((v,i)=>[2+296*i/(values.length-1),hi===lo?28:54-50*(v-lo)/(hi-lo)].join(',')).join(' ')
 return <figure className="text-xs text-slate-500"><svg viewBox="0 0 300 58" className="w-full h-16" preserveAspectRatio="none" aria-label="Evolução dos fechamentos anteriores" role="img">
  <polyline points={coords} fill="none" stroke="#0d9488" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
 </svg><figcaption>{values.length} fechamentos anteriores, do mais antigo ao mais recente</figcaption></figure>
}
function Asset({watch:w,edit,remove}:{watch:Watch,edit:()=>void,remove:()=>void}){
 const [q,quote]=useState<Quote|null>()
 const [c,report]=useState<Report|null>()
 const [refresh,again]=useState(0)
 useEffect(()=>{
  let current=true
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),48000)
  const load=()=>{
   if(document.hidden)return
   void api.authenticatedRequest<Quote>('/trader/'+w.ticker).then(data=>{
    if(current)quote(data?.symbol===w.ticker&&Array.isArray(data.series)?data:null)
   }).catch(()=>{if(current)quote(null)})
   void api.authenticatedRequest<Report>('/cvm/'+w.ticker+(w.code?'?code='+encodeURIComponent(w.code):''),{signal:controller.signal})
    .then(data=>{if(current)report(data?.status&&Array.isArray(data.items)?data:null)}).catch(()=>{if(current)report(null)})
    .finally(()=>clearTimeout(timeout))
  }
  load()
  const repeat=setInterval(()=>{if(!document.hidden)again(n=>n+1)},30*60000)
  document.addEventListener('visibilitychange',load)
  return ()=>{current=false;clearTimeout(timeout);controller.abort();clearInterval(repeat);document.removeEventListener('visibilitychange',load)}
 },[w.ticker,w.code,refresh])
 const [title,reason]=evaluate(q,c,w)
 const critical=c?.severity==='critical'
 const move=q&&!q.stale&&q.change!==null&&Math.abs(q.change)>=w.threshold
 return <article className={panel}>
  <header className="flex justify-between items-center gap-2"><h2 className="font-bold text-xl">{w.ticker}</h2>
   <button aria-label={'Atualizar '+w.ticker} className="p-2" onClick={()=>again(n=>n+1)}><RefreshCw size={17}/></button>
  </header>
  {q===undefined?<p>Consultando mercado…</p>:!q?<p>Sem cotação. Confira o código e a conexão ou tente mais tarde.</p>:<>
   <div className="flex items-center justify-between gap-2 flex-wrap"><strong className="text-2xl">{brl(q.price)}</strong>
    <span className={'flex items-center font-medium '+((q.change??0)<0?'text-rose-600':'text-teal-700')}>
     {q.change!=null&&(q.change>0?<ArrowUpRight/>:q.change<0?<ArrowDownRight/>:null)}{pct(q.change)}
    </span></div>
   <p className="text-xs text-slate-500">{q.source} · {time(q.at)} · pode haver atraso</p>
   {q.stale&&<strong className="block text-amber-700">Cotação com mais de 24 horas</strong>}
   {move&&<p className="bg-amber-50 text-amber-900 p-3 rounded-xl">Variação diária atingiu seu limite de ±{w.threshold}%.</p>}
   <Chart values={q.series}/>
   <dl className="grid grid-cols-2 gap-2 text-sm">
    {Object.entries({'Fechamento anterior':brl(q.previous),'Média de 20 pregões':brl(q.mean),'Menor fechamento':brl(q.low),'Maior fechamento':brl(q.high),'Distância da média':pct(q.distance),'Seu teto de estudo':w.ceiling?brl(w.ceiling):'Livre'}).map(([name,value])=>
     <div key={name} className="rounded-xl p-2 bg-slate-50"><dt className="text-xs">{name}</dt><dd className="font-semibold">{value}</dd></div>)}
   </dl>
  </>}
  <div className={'rounded-xl p-3 text-sm '+(critical?'bg-rose-50 text-rose-900':'bg-teal-50 text-teal-900')}><strong>{title}</strong><p className="mt-1">{reason}</p></div>
  <div className="text-sm space-y-2">
   <h3 className="font-semibold">Documentos da CVM · 90 dias</h3>
   {c===undefined?<p>Verificando publicações…</p>:c?.status!=='ok'?<p>{c?.status==='unmapped'?'Emissor sem correspondência. Confira o código CVM em Editar.':'CVM indisponível. Cobertura de riscos desconhecida.'}</p>:<>
    <p className="break-words">{c.issuer} · CVM {c.code}</p>
    <p className="text-xs text-slate-500">Consulta em {time(c.updatedAt)} · até 8 documentos priorizados.</p>
    {!c.items.length&&<p>Sem publicações localizadas nesse recorte.</p>}
    {c.items.map((f,i)=><details key={i} open={f.severity==='critical'} className="pt-2 border-t break-words">
     <summary className="cursor-pointer">{pretty(f.date)} · {f.title}</summary>
     <p className="my-2">{f.reason}</p>
     {safe(f.url)&&<a className="underline text-teal-800" href={f.url} target="_blank" rel="noopener noreferrer">Ler documento na CVM</a>}
    </details>)}
   </>}
  </div>
  <footer className="flex items-center flex-wrap gap-2 text-sm">
   <span className="flex-1">{w.alerts?'Push solicitado':'Sem push'} · ±{w.threshold}%</span>
   <button className="p-2 border rounded-xl" onClick={edit}>Editar</button><button className="p-2 text-rose-700" onClick={remove}>Remover</button>
  </footer>
  {w.thesis&&<details className="border-t pt-2 text-sm"><summary>Minha tese e última revisão</summary><p className="whitespace-pre-wrap mt-2">{w.thesis}</p>{w.review&&<p className="whitespace-pre-wrap mt-2">Revisão em {w.reviewedAt} · {w.review}</p>}</details>}
 </article>
}
const blank={ticker:'',threshold:5,code:'',alerts:false}
export default function Trader(){
 const [rows,save]=useRows<Watch>('trader')
 const [draft,set]=useState<Watch>(blank)
 const [editing,select]=useState('')
 const [message,status]=useState('')
 const reset=()=>{set(blank);select('')}
 const reviewDue=rows.filter(w=>!w.reviewedAt||w.reviewedAt<new Date(Date.now()-90*86400000).toLocaleDateString('sv-SE'))
 return <div className="max-w-4xl mx-auto space-y-4">
  <header className="rounded-2xl p-5 text-white bg-gradient-to-br from-slate-950 to-teal-900">
   <p className="text-xs uppercase tracking-widest text-teal-200">B3 · longo prazo</p>
   <h1 className="font-bold text-3xl my-2">Trader</h1><p>Acompanhe preço e documentos do emissor. A tela não executa ordens.</p>
  </header>
  {!!rows.length&&<section className={panel}><h2 className="font-semibold">Sua revisão de ativos</h2><p className="text-sm">{rows.length} ativo(s) acompanhados · {rows.filter(w=>w.alerts).length} com push solicitado · {reviewDue.length} tese(s) sem revisão registrada nos últimos 90 dias.</p>{reviewDue.length>0&&<p className="text-sm">Revisar: {reviewDue.map(w=>w.ticker).join(', ')}. Abra o cartão para conferir preço, fonte e comunicados da CVM; depois registre sua conclusão em Editar.</p>}<Link className="text-sm text-teal-800 underline" to="/avisos">Ver histórico de alertas →</Link></section>}
  <form id="trader-form" className={panel} onSubmit={event=>{
   event.preventDefault()
   const ticker=draft.ticker.trim().toUpperCase().replace(/\.SA$/,'')
   if(!/^[A-Z][A-Z0-9]{3}[0-9]{1,2}$/.test(ticker))return status('Informe um código da B3, como PETR4.')
   if(!editing&&rows.some(r=>r.ticker===ticker))return status('Ativo já acompanhado.')
   if(!editing&&rows.length>=20)return status('Limite de 20 ativos.')
   if(save([...rows.filter(r=>r.ticker!==editing),{...draft,ticker,code:draft.code.trim()}])){
    status(ticker+' salvo. '+(draft.alerts?'Sincronize o diário e ative o push para receber alertas.':''))
    reset()
   }
  }}>
   <div className="grid sm:grid-cols-2 gap-3 text-sm">
    <label>Código B3<input aria-label="Código B3" className={field} placeholder="PETR4" required disabled={!!editing} maxLength={9} value={draft.ticker} onChange={e=>set({...draft,ticker:e.target.value.toUpperCase()})}/></label>
    <label>Código CVM (opcional)<input className={field} placeholder="Automático" pattern="[0-9]{1,6}" inputMode="numeric" value={draft.code} onChange={e=>set({...draft,code:e.target.value})}/></label>
    <label>Variação diária em %<input className={field} required type="number" min="0.1" max="99" step="0.1" value={draft.threshold||''} onChange={e=>set({...draft,threshold:+e.target.value})}/></label>
    <label>Teto de estudo em reais (opcional)<input className={field} type="number" min="0.01" max="1000000" step="0.01" value={draft.ceiling??''} onChange={e=>set({...draft,ceiling:e.target.value?+e.target.value:undefined})}/></label>
   </div>
   <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={draft.alerts} onChange={e=>set({...draft,alerts:e.target.checked})}/>Avisar alta, queda, teto de estudo e menções críticas via push</label>
   <label className="block text-sm">Por que mantenho este ativo?<textarea className={field} maxLength={1500} value={draft.thesis||''} onChange={e=>set({...draft,thesis:e.target.value})} placeholder="Minha tese, riscos e fatos que quero acompanhar"/></label>
   {editing&&<label className="block text-sm">O que mudou desde a última revisão?<textarea className={field} maxLength={1500} value={draft.review||''} onChange={e=>set({...draft,review:e.target.value,reviewedAt:new Date().toLocaleDateString('sv-SE')})} placeholder="Resultados, caixa, dívida, dividendos e decisões"/></label>}
   <p className="text-xs text-slate-500">As consultas usam o código do ativo e do emissor. Os avisos podem aparecer na tela bloqueada. <Link className="underline" to="/sync">Configurar sincronização e push</Link></p>
   <div className="flex gap-2"><button className="btn btn-primary p-3">{editing?'Salvar alterações':'Acompanhar ativo'}</button>{editing&&<button type="button" onClick={reset}>Cancelar</button>}</div>
   <p role="status" className="text-sm">{message}</p>
  </form>
  <details className={panel+' text-sm'}>
   <summary className="cursor-pointer font-semibold">Como interpretar o relatório</summary>
   <p>Variação contra o fechamento anterior. Média, mínimo e máximo usam os últimos 20 fechamentos disponíveis antes da data da cotação, sem ajuste adicional pelo app. Confira proventos e desdobramentos antes de interpretar oscilações.</p>
   <p>O preço abaixo da referência é apenas um filtro para estudo. Os alertas da CVM buscam palavras nos títulos e podem errar ou deixar fatos de fora. Confira se o emissor corresponde ao ativo. Falta de alertas não comprova solvência.</p>
   <p>Preços consultados a cada 30 minutos com a página aberta. Com o PC ligado, o servidor verifica avisos a cada 15 minutos e respeita o horário de silêncio. Alta e queda geram no máximo um aviso de cada tipo por dia útil, das 10h às 20h de Brasília, com cotação da data. Se você definir um teto, o app também avisa uma vez por dia quando o preço fica dentro dele e até a média de 20 fechamentos, com consulta CVM disponível e sem menção de risco identificada. Uma menção crítica é avisada uma vez por documento e aparelho.</p>
   <a className="underline" target="_blank" rel="noreferrer" href="https://www.gov.br/investidor/pt-br/investir/cuidados-ao-investir/evitando-problemas">Cuidados ao investir · Portal do Investidor</a>
  </details>
  <details className={panel+' text-sm'}>
   <summary className="cursor-pointer font-semibold">Checklist para manter no longo prazo</summary>
   <ol className="space-y-2 list-decimal pl-5">
    <li>Escreva por que investiu e quais fatos mudariam sua decisão. Compare essas hipóteses com cada resultado trimestral.</li>
    <li>Antes de aumentar a posição, confira a concentração por empresa e setor e o peso de cada ativo na carteira.</li>
    <li>Confira caixa, dívida a vencer e geração de caixa operacional. Investigue ressalvas da auditoria e renegociações recorrentes.</li>
    <li>Confira a origem dos dividendos. Um pagamento extraordinário pode não se repetir.</li>
    <li>Se houver menção a recuperação judicial, identifique a empresa envolvida, a data e a situação do processo. Leia o comunicado original e revise a tese antes de decidir sobre a posição.</li>
   </ol>
   <Link to="/notas" className="inline-block text-teal-800 font-semibold">Registrar minha tese nas anotações →</Link>
  </details>
  <div className="grid md:grid-cols-2 gap-4 items-start">{rows.map(w=><Asset key={w.ticker+'-'+w.code} watch={w} edit={()=>{set(w);select(w.ticker);status('');document.getElementById('trader-form')?.scrollIntoView()}} remove={()=>{
   if(confirm('Remover '+w.ticker+' do acompanhamento?')&&save(rows.filter(r=>r.ticker!==w.ticker))){
    reset();status('Ativo removido. Sincronize para interromper avisos no servidor.')
   }
  }}/>)}</div>
 </div>
}
