import api from './ApiService'
import {session} from './expenseQueue'

type Doc={name:string,body:string,revision:number}
export const prefix=()=> 'personal.v1.'+session()?.owner+'.'
const valid=/^(agenda|assets|goals|notes|hydration|favorites|nutrition\.profile|(nutrition|weight|workout|done)\.\d{4}-\d\d-\d\d)$/
export const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix())&&valid.test(k.slice(prefix().length)))
const check=(root:string)=>{if(root!==prefix()||!session())throw Error()}
let pending=Promise.resolve()
export function upload(key:string){
 const root=prefix()
 const job=pending.then(async()=>{
  check(root)
  if(localStorage.getItem('rev.'+key)&&!localStorage.getItem('dirty.'+key))return
  const body=localStorage.getItem(key)
  if(!body||!key.startsWith(root)||!valid.test(key.slice(root.length)))return
  const revision=Number(localStorage.getItem('rev.'+key)||0)
  const data=await api.authenticatedRequest<{revision:number}>('/personal',{method:'POST',body:JSON.stringify({name:key.slice(root.length),body,revision})})
  check(root)
  if(data.revision!==revision+1)throw Error()
  localStorage.setItem('rev.'+key,String(data.revision))
  if(localStorage.getItem(key)===body)localStorage.removeItem('dirty.'+key)
 })
 pending=job.catch(()=>{})
 return job
}
export async function sync(){
 const root=prefix()
 await pending
 check(root)
 const {documents}=await api.authenticatedRequest<{documents:Doc[]}>('/personal')
 check(root)
 if(!Array.isArray(documents))throw Error()
 let changed=false
 for(const doc of documents){
  if(!valid.test(doc.name)||!Array.isArray(JSON.parse(doc.body)))throw Error()
  const key=root+doc.name
  const local=localStorage.getItem(key)
  const revision=Number(localStorage.getItem('rev.'+key)||0)
  if(local!==doc.body){
   if(revision===doc.revision&&local&&localStorage.getItem('dirty.'+key))continue
   if(local&&(!revision||localStorage.getItem('dirty.'+key))){
    if(!confirm('Conflito em '+doc.name+'. OK substitui a cópia local pela do servidor. Cancelar preserva ambas e interrompe a sincronização.'))throw Error()
   }
   localStorage.setItem(key,doc.body)
   changed=true
  }
  localStorage.setItem('rev.'+key,String(doc.revision))
  localStorage.removeItem('dirty.'+key)
 }
 for(const key of keys()){
  check(root)
  if(!localStorage.getItem('rev.'+key)||localStorage.getItem('dirty.'+key))await upload(key)
 }
 check(root)
 localStorage.setItem(root+'sync','yes')
 if(changed){location.reload();return false}
 return true
}
