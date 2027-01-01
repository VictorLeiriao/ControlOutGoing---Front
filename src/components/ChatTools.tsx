import {useEffect,useRef,useState} from 'react'
import {methods,planFor,invoice,Plan} from '../services/planning'
import {read} from '../services/pocket'
import {Mic,Paperclip,Undo2} from 'lucide-react'
import {catalog,Catalog,enqueue,refreshCatalog,session} from '../services/expenseQueue'
import type {Suggestion} from '../services/documentReader'
import api from '../services/ApiService'

type Speech={
 lang:string,start:()=>void,abort:()=>void,
 onresult:(e:{results:{transcript:string}[][]})=>void,onend:()=>void,onerror:()=>void
}
type Options={dialog:HTMLDialogElement|null,dictate:(s:string)=>void,undo?:()=>void}
type ReceiptReading={text:string,merchant?:string,date?:string,total?:number,source:string}
export default function ChatTools({dialog,dictate,undo}:Options){
 const [info,setInfo]=useState('')
 const [working,wait]=useState(false)
 const [draft,set]=useState<{owner:string,text:string,rows:Suggestion[],options:Catalog}>()
 const [method,methodSet]=useState('')
 const [deadline,limit]=useState('')
 const [category,choose]=useState('')
 const [account,select]=useState('')
 const voice=useRef<Speech>()
 const [listening,listen]=useState(false)
 useEffect(()=>{
  function close(){voice.current?.abort();set(undefined);setInfo('')}
  dialog?.addEventListener('close',close)
  return ()=>{dialog?.removeEventListener('close',close);voice.current?.abort()}
 },[dialog])
 function record(){
  if(listening){voice.current?.abort();return}
  const w=window as Window & {SpeechRecognition?:new()=>Speech,webkitSpeechRecognition?:new()=>Speech}
  const SpeechApi=w.SpeechRecognition||w.webkitSpeechRecognition
  if(!SpeechApi)return setInfo('Use o ditado do teclado. Este navegador não oferece reconhecimento de voz.')
  if(!confirm('O navegador pode processar o áudio em servidores externos. Iniciar ditado? O texto ficará para sua revisão.'))return
  try{
   const r=new SpeechApi()
   voice.current=r
   r.lang='pt-BR'
   r.onresult=e=>{if(dialog?.open){dictate(e.results[0][0].transcript.slice(0,4096));setInfo('Revise a mensagem antes de enviar.')}}
   r.onend=()=>listen(false)
   r.onerror=()=>{listen(false);setInfo('Não foi possível transcrever. Use o ditado do teclado.')}
   r.start();listen(true);setInfo('Ouvindo…')
  }catch{setInfo('Não foi possível iniciar o microfone.')}
 }
 async function load(file:File){
  const owner=session()?.owner
  if(!owner||working)return
  wait(true);set(undefined);methodSet('');limit('');choose('');select('');setInfo(file.type.startsWith('image/')?'Analisando cupom com IA local…':'Lendo no aparelho…')
  try{
   let ai:ReceiptReading|null=null
   if(/^image\/(jpeg|png|webp)$/.test(file.type))try{
    const image=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement('canvas')
    canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);image.close()
    ai=await api.authenticatedRequest<ReceiptReading>('/receipt/read',{method:'POST',body:JSON.stringify({image:canvas.toDataURL('image/jpeg',0.68).split(',')[1]}),signal:AbortSignal.timeout(50000)})
   }catch{/* Fall back to reading the file on this device. */}
   let text=ai?.text||'',rows:Suggestion[]=ai?[{description:ai.merchant||'',date:ai.date||'',value:ai.total?ai.total.toFixed(2):''}]:[]
   if(!ai||!ai.total||!ai.date){const {readDocument}=await import('../services/documentReader');const fallback=await readDocument(file);text=text||fallback.text;rows=rows.length?[{description:rows[0].description||fallback.rows[0]?.description||'',date:rows[0].date||fallback.rows[0]?.date||'',value:rows[0].value||fallback.rows[0]?.value||''}]:fallback.rows}
   const options=await catalog(owner)??await refreshCatalog(owner)
   if(!options||!options.categories.length||!options.accounts.length)throw Error('Cadastre uma categoria e uma conta em Gastos.')
   if(!dialog?.open||owner!==session()?.owner)return
   set({owner,text,rows:rows.length?rows:[{description:'',date:'',value:''}],options})
   setInfo(ai?'IA local sugeriu os dados. Confira estabelecimento, data, valor e duplicidades antes de confirmar.':rows.length?rows.length+' sugestões pelo leitor do aparelho. Confira duplicidades, datas e valores.':'Sem linhas reconhecidas. Preencha o gasto manualmente.')
  }catch(e){
   const msg=(e as Error).message
   setInfo(/^(Escolha|Documento|Cadastre|Modelo)/.test(msg)?msg:'Falha na leitura. Use uma foto nítida ou PDF com texto, sem senha.')
  }finally{wait(false)}
 }
 async function save(){
  if(!draft||working||draft.owner!==session()?.owner)return
  const c=draft.options.categories.find(r=>r.id===+category)
  const a=draft.options.accounts.find(r=>r.id===+account)
  const row=draft.rows[0]
  if(!method||!due||due<row.date||!c||!a||!row.description.trim()||!row.date||!(+row.value>0))return
  wait(true)
  try{
   await enqueue({owner:draft.owner,category:c.name,account:a.name,data:{
    paymentMethod:method,dueDate:due,description:row.description.trim(),date:new Date(row.date).toISOString(),value:+row.value,
    idCategory:c.id,idDebited:a.id,isRecurring:false,installmentCount:1,idSubCategory:null
   }})
   limit('');setInfo('Gasto salvo na fila financeira. Confira em Gastos.')
   set(draft.rows.length>1?{...draft,rows:draft.rows.slice(1)}:undefined)
  }catch{setInfo('Não foi possível salvar. Confira sua sessão.')}
  finally{wait(false)}
 }
 const current=draft?.rows[0]
 const card=method==='card'&&current?.date&&planFor(read<Plan>('financePlan'),current.date.slice(0,7)).cards.find(c=>c.id===+account)
 const due=deadline||(card&&current?invoice(current.date,card).due:current?.date)
 function change(part:Partial<Suggestion>){
  if(draft)set({...draft,rows:[{...draft.rows[0],...part},...draft.rows.slice(1)]})
 }
 const cls='border rounded-lg p-2 w-full min-w-0'
 return <div className="text-sm bg-white border-t px-3 max-h-[42dvh] overflow-auto">
  <div className="flex gap-3 items-center flex-wrap">
   <button disabled={working} onClick={record} className="flex gap-1 py-3 items-center"><Mic size={16}/>{listening?'Parar':'Ditar'}</button>
   <label className="flex gap-1 py-3 items-center cursor-pointer"><Paperclip size={16}/>Cupom ou PDF
    <input type="file" className="sr-only" accept="image/jpeg,image/webp,image/png,application/pdf" disabled={working||listening} onChange={e=>{
     const f=e.target.files?.[0];e.target.value='';if(f)void load(f)
    }}/>
   </label>
   {undo&&<button className="flex gap-1 items-center py-3" onClick={undo}><Undo2 size={16}/>Desfazer diário</button>}
  </div>
 {info&&<p role="status" className="pb-2">{info}</p>}
 {current&&draft&&<form className="grid gap-2 pb-3" onSubmit={e=>{e.preventDefault();void save()}}>
   <details><summary>Texto extraído · {draft.rows.length} para revisar</summary><pre className="whitespace-pre-wrap break-words text-xs">{draft.text||'Sem texto.'}</pre></details>
   <input className={cls} aria-label="Descrição sugerida" placeholder="Descrição" required maxLength={100} value={current.description} onChange={e=>change({description:e.target.value})}/>
   <div className="flex gap-1"><input className={cls} aria-label="Data sugerida" type="date" required value={current.date} onChange={e=>change({date:e.target.value})}/>
    <input className={cls} aria-label="Valor sugerido" type="number" required step=".01" min=".01" max="99999999.99" value={current.value} onChange={e=>change({value:e.target.value})}/></div>
   <select className={cls} required aria-label="Categoria do cupom" value={category} onChange={e=>choose(e.target.value)}><option value="">Categoria</option>{draft.options.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
   <select className={cls} required aria-label="Conta do cupom" value={account} onChange={e=>select(e.target.value)}><option value="">Conta</option>{draft.options.accounts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
   <select className={cls} aria-label="Forma de pagamento" required value={method} onChange={e=>{methodSet(e.target.value);limit('')}}><option value="">Forma de pagamento</option>{Object.entries(methods).filter(([k])=>k!=='legacy').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <label>Data limite de pagamento<input className={cls} required type="date" value={due||''} min={current.date} onChange={e=>limit(e.target.value)}/></label>
   <div className="flex gap-4"><button disabled={working} className="btn btn-primary p-2">Confirmar gasto</button>
    {draft.rows.length>1&&<button disabled={working} type="button" onClick={()=>set({...draft,rows:draft.rows.slice(1)})}>Pular</button>}
    <button type="button" disabled={working} onClick={()=>{set(undefined);setInfo('')}}>Descartar restantes</button>
   </div>
  </form>}
 </div>
}
