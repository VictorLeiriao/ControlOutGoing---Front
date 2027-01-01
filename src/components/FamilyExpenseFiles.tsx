import {useState} from 'react'
import api from '../services/ApiService'

type StoredFile={id:string,fileName:string}
const apiBase=import.meta.env.VITE_API_URL||(import.meta.env.DEV?'http://localhost:5057/api/v1':'/api/v1')
export default function FamilyExpenseFiles({spaceId,rowId,canEdit}:{spaceId:string,rowId:string,canEdit:boolean}){
 const [files,setFiles]=useState<StoredFile[]>([]),[open,setOpen]=useState(false),[message,setMessage]=useState('')
 const endpoint=(path:string)=>`${apiBase}/family/${spaceId}/files/${path}`
 const headers=()=>({Authorization:`Bearer ${api.getToken()||''}`})
 const list=async()=>{const response=await fetch(endpoint(rowId),{headers:headers()});if(!response.ok)throw Error('Não foi possível carregar os comprovantes.');setFiles(await response.json());setOpen(true)}
 const upload=async(file:File)=>{if(!navigator.onLine){setMessage('Conecte-se para enviar o comprovante.');return}const data=new FormData();data.append('file',file);const response=await fetch(endpoint(rowId),{method:'POST',headers:headers(),body:data});if(!response.ok){setMessage('Envie PDF ou foto válida de até 5 MB após sincronizar a despesa.');return}await list();setMessage('Comprovante enviado.')}
 const download=async(file:StoredFile)=>{const response=await fetch(endpoint('download/'+file.id),{headers:headers()});if(!response.ok){setMessage('Não foi possível baixar o comprovante.');return}const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=file.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 return <div className="text-sm"><button type="button" className="text-teal-800" onClick={()=>void list().catch(error=>setMessage(error.message))}>Comprovantes</button>{open&&<div className="space-y-2 mt-2">{files.map(file=><div key={file.id} className="flex gap-2"><button type="button" className="text-teal-800" onClick={()=>void download(file)}>{file.fileName}</button>{canEdit&&<button type="button" onClick={()=>{if(!confirm('Excluir este comprovante?'))return;void fetch(endpoint(file.id),{method:'DELETE',headers:headers()}).then(response=>{if(!response.ok)throw Error();return list()}).catch(()=>setMessage('Não foi possível excluir.'))}}>Excluir</button>}</div>)}{!files.length&&<p>Nenhum comprovante.</p>}{canEdit&&<label className="block">Enviar PDF ou foto, até 5 MB<input className="block" type="file" accept="application/pdf,image/*" onChange={event=>{const file=event.target.files?.[0];if(file)void upload(file);event.target.value=''}}/></label>}</div>}{message&&<p role="status">{message}</p>}</div>
}
