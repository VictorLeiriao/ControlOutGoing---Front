import api from './ApiService'
import {session} from './expenseQueue'

type Doc={name:string,body:string,revision:number}
export const prefix=()=> 'personal.v1.'+session()?.owner+'.'
export const valid=/^(focus|trader|preferences|modules|syncSettings|notices|appointments|financePlan|financeBills|billReminders|recipes|habits|agenda|assets|banks|goals|notes|hydration|favorites|nutrition\.profile|(gymdraft|financeReconciliation|weekly|mealPlan|wellness|financePaid|financeImports|habitLog|nutrition|weight|workout|done)\.\d{4}-\d\d-\d\d)$/
export const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix())&&valid.test(k.slice(prefix().length)))
const shareKey=()=>prefix()+'familyShareScopes'
const scopeFor=(name:string)=>name==='goals'?'goals':name==='assets'?'assets':name.startsWith('workout.')?'training':name.startsWith('nutrition.')&&name!=='nutrition.profile'?'nutrition':null
export function enableSharedScopes(scopes:string[]){
 const merged=[...new Set([...JSON.parse(localStorage.getItem(shareKey())||'[]'),...scopes])]
 localStorage.setItem(shareKey(),JSON.stringify(merged))
 for(const key of keys())if(merged.includes(scopeFor(key.slice(prefix().length))||''))void upload(key).catch(()=>{})
}
const check=(root:string)=>{if(root!==prefix()||!session())throw Error()}
let pending:Promise<unknown>=Promise.resolve()
export const unsent=()=>keys().filter(k=>!localStorage.getItem('rev.'+k)||localStorage.getItem('dirty.'+k))
function enqueue<T>(work:()=>Promise<T>){
 const job=pending.then(work)
 pending=job.catch(()=>{}).finally(()=>window.dispatchEvent(new Event('diary-status')))
 return job
}

export type Version={id:string,name:string,body:string,source:'financial'|'conflict'|'pending'|'import',revision:number}
export const versionKeys=()=>Object.keys(localStorage).filter(k=>k.startsWith('version.'+prefix()))
export function archive(name:string,body:string,source:Version['source'],revision=0,id=crypto.randomUUID()){
 const key='version.'+prefix()+id
 if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({id,name,body,source,revision}))
 return key
}
export async function commitVersion(key:string){
 const root=prefix()
 check(root)
 if(!key.startsWith('version.'+root))throw Error()
 const body=localStorage.getItem(key)
 if(!body)return
 const saved=await api.authenticatedRequest<{id:string}>('/versions',{method:'POST',body})
 check(root)
 if(saved.id!==JSON.parse(body).id)throw Error('Falha ao confirmar versão')
 localStorage.removeItem(key)
}
export function saveDocument(key:string,body:string){
 const root=prefix()
 check(root)
 const name=key.slice(root.length)
 if(!key.startsWith(root)||!valid.test(name))throw Error('Coleção desconhecida')
 const previous=localStorage.getItem(key)
 if(previous===body)return
 if(previous&&localStorage.getItem('dirty.'+key)&&!name.startsWith('gymdraft.')){
  archive(name,previous,'pending',Number(localStorage.getItem('rev.'+key)||0))
 }
 localStorage.setItem('dirty.'+key,'yes')
 localStorage.setItem(key,body)
 window.dispatchEvent(new Event('diary-status'))
 if(JSON.parse(localStorage.getItem(shareKey())||'[]').includes(scopeFor(name)))void upload(key).catch(()=>{})
}
export function retryDiary(){
 const root=prefix()
 if(!session())return
 const scopes:string[]=JSON.parse(localStorage.getItem(shareKey())||'[]')
 for(const key of unsent())if(localStorage.getItem(root+'sync')||scopes.includes(scopeFor(key.slice(root.length))||''))void upload(key).catch(()=>{})
}
export function upload(key:string){
 const root=prefix()
 return enqueue(()=>send(root,key))
}
async function send(root:string,key:string){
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
}
export function sync(background=false){
 const root=prefix()
 return enqueue(()=>exchange(root,background))
}
// Never append a second financial charge or a second measurement when the same field diverges.
export function combine(name:string,remote:string,local:string){
 const a=JSON.parse(remote),b=JSON.parse(local)
 if(!Array.isArray(a)||!Array.isArray(b))throw Error()
 if(/^(wellness\.|weight\.|gymdraft\.|weekly\.|nutrition\.profile|notices|preferences|modules|syncSettings|hydration)/.test(name))return remote
 const identity=(x:unknown)=>{
  if(x&&typeof x==='object'){
   if('id' in x&&x.id)return 'id:'+x.id
   if(name==='financePlan'&&'month' in x)return 'month:'+x.month
   if(name==='trader'&&'ticker' in x)return 'ticker:'+x.ticker
  }
  return JSON.stringify(x)
 }
 const seen=new Map<string,number>()
 for(const row of a)seen.set(identity(row),(seen.get(identity(row))||0)+1)
 for(const row of b){
  const id=identity(row),count=seen.get(id)||0
  if(count)seen.set(id,count-1)
  else a.push(row)
 }
 return JSON.stringify(a)
}
async function exchange(root:string,background:boolean){
 check(root)
 let failed=false,changed=false
 for(const key of keys()){
  if(key.startsWith(root+'gymdraft.')){
   const value=JSON.parse(localStorage.getItem(key)||'[]')
   if(!Array.isArray(value)){
    localStorage.setItem(key,JSON.stringify([value]))
    localStorage.setItem('dirty.'+key,'yes')
   }
  }
 }
 const attempts=await Promise.allSettled(versionKeys().map(commitVersion))
 if(attempts.some(x=>x.status==='rejected'))failed=true
 check(root)
 const {documents}=await api.authenticatedRequest<{documents:Doc[]}>('/personal')
 check(root)
 if(!Array.isArray(documents))throw Error()
 const blocked=new Set<string>()
 for(const doc of documents){
  check(root)
  const key=root+doc.name
  try{
   if(!valid.test(doc.name)||!Array.isArray(JSON.parse(doc.body)))throw Error()
   const local=localStorage.getItem(key)
   const revision=Number(localStorage.getItem('rev.'+key)||0)
   if(!Number.isSafeInteger(doc.revision)||doc.revision<1||revision>doc.revision)throw Error('Revisão divergente')
   const dirty=localStorage.getItem('dirty.'+key)
   if(local!==doc.body&&local&&revision===doc.revision&&dirty)continue
   let next=doc.body
   if(local!==doc.body&&local&&(!revision||dirty)){
    const queued=archive(doc.name,local,'conflict',revision)
    await commitVersion(queued)
    check(root)
    if(localStorage.getItem(key)!==local)throw Error('Nova edição pendente')
    next=combine(doc.name,doc.body,local)
    localStorage.setItem('conflict.'+key,doc.revision.toString())
   }
   if(next!==local){
    if(background&&document.hidden)continue
    localStorage.setItem(key,next)
    changed=true
   }
   localStorage.setItem('rev.'+key,String(doc.revision))
   if(next===doc.body)localStorage.removeItem('dirty.'+key)
   else localStorage.setItem('dirty.'+key,'yes')
  }catch{blocked.add(key);failed=true}
 }
 check(root)
 localStorage.setItem(root+'sync','yes')
 for(const key of unsent()){
  if(blocked.has(key))continue
  try{await send(root,key)}catch{failed=true}
 }
 check(root)
 if(changed)window.dispatchEvent(new Event('personal-refresh'))
 if(failed||unsent().length||versionKeys().length)throw Error('Há versões pendentes')
 localStorage.setItem(root+'lastSync',new Date().toISOString())
 return true
}
