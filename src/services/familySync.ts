import api from './ApiService'
import {session} from './expenseQueue'

export type FamilyKind='agenda'|'tasks'|'expenses'|'meals'|'shopping'|'houseDocs'
type Row={id:string,[key:string]:unknown}
type Doc={name:string,body:string,revision:number}
type Pending={base:Row[],rows:Row[]}
const kinds:FamilyKind[]=['agenda','tasks','expenses','meals','shopping','houseDocs']
export const familyKey=(owner:string|number,space:string,name:FamilyKind)=>`family.queue.${owner}.${space}.${name}`
const conflictKey=(owner:string|number,space:string,name:FamilyKind)=>`family.conflict.${owner}.${space}.${name}`
const receiptKey=(owner:string|number,space:string,name:FamilyKind)=>`family.receipt.${owner}.${space}.${name}`
const changed=()=>window.dispatchEvent(new Event('family-queue-changed'))
const parse=(raw:string):Pending=>{const value=JSON.parse(raw);return Array.isArray(value)?{base:[],rows:value}:{base:value.base||[],rows:value.rows||[]}}
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
function indexRows(rows:Row[]){
 if(!Array.isArray(rows))throw Error('Coleção familiar inválida. Revise a cópia antes de sincronizar.')
 const found=new Map<string,Row>()
 for(const row of rows){
  if(!row||typeof row.id!=='string'||!row.id||found.has(row.id))throw Error('Registro familiar sem identificador único. Revise antes de sincronizar.')
  found.set(row.id,row)
 }
 return found
}

export function queuedFamilyRows(owner:string|number,space:string,name:FamilyKind):Row[]|null{
 const raw=localStorage.getItem(familyKey(owner,space,name))
 return raw?parse(raw).rows:null
}
export function queueFamilyRows(owner:string|number,space:string,name:FamilyKind,base:Row[],rows:Row[]){
 const key=familyKey(owner,space,name),previous=localStorage.getItem(key)
 localStorage.setItem(key,JSON.stringify({base:previous?parse(previous).base:base,rows}))
 changed()
}
export function familyQueueItems(){
 const owner=session()?.owner
 if(!owner)return []
 const prefix=`family.queue.${owner}.`
 return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
  const rest=key.slice(prefix.length),dot=rest.lastIndexOf('.'),space=rest.slice(0,dot),name=rest.slice(dot+1) as FamilyKind
  return /^[0-9a-f-]{36}$/i.test(space)&&kinds.includes(name)?[{space,name,conflict:!!localStorage.getItem(conflictKey(owner,space,name))}]:[]
 })
}
export function familyReceipts(){
 const owner=session()?.owner
 if(!owner)return []
 const prefix=`family.receipt.${owner}.`
 return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).flatMap(key=>{
  const rest=key.slice(prefix.length),dot=rest.lastIndexOf('.'),space=rest.slice(0,dot),name=rest.slice(dot+1) as FamilyKind
  if(!/^[0-9a-f-]{36}$/i.test(space)||!kinds.includes(name))return []
  try{const value=JSON.parse(localStorage.getItem(key)||'{}');return typeof value.at==='number'?[{space,name,at:value.at,revision:Number(value.revision)||0}]:[]}catch{return []}
 }).sort((a,b)=>b.at-a.at)
}
export function mergeFamilyRows(base:Row[],local:Row[],remote:Row[]){
 const before=indexRows(base),after=indexRows(local),current=indexRows(remote)
 for(const id of new Set([...before.keys(),...after.keys()])){
  const original=before.get(id),wanted=after.get(id),server=current.get(id)
  if(equal(original,wanted))continue
  if(!equal(server,original)&&!equal(server,wanted))throw Error('Outra pessoa alterou o mesmo registro. Revise as versões antes de escolher qual manter.')
  if(wanted)current.set(id,wanted);else current.delete(id)
 }
 return [...current.values()]
}
export const rebaseFamilyRows=(sent:Row[],latest:Row[],confirmed:Row[])=>mergeFamilyRows(sent,latest,confirmed)
const inFlight=new Map<string,Promise<void>>()
export function flushFamilySpace(space:string){
 const owner=session()?.owner
 if(!owner)return Promise.resolve()
 const key=`${owner}:${space}`
 const active=inFlight.get(key)
 if(active)return active
 const task=sendFamilySpace(space).finally(()=>inFlight.delete(key))
 inFlight.set(key,task)
 return task
}
async function sendFamilySpace(space:string){
 const owner=session()?.owner
 if(!owner)return
 const issues:string[]=[]
 for(const name of kinds){
  const key=familyKey(owner,space,name),raw=localStorage.getItem(key)
  if(!raw)continue
  try{
  const pending=parse(raw)
  const remote=await api.authenticatedRequest<{documents:Doc[]}>(`/family/${space}`)
  if(session()?.owner!==owner)throw Error('A conta mudou.')
  const doc=remote.documents.find(item=>item.name===name),server:Row[]=JSON.parse(doc?.body||'[]')
  let merged:Row[]
  try{merged=mergeFamilyRows(pending.base,pending.rows,server)}
  catch(error){localStorage.setItem(conflictKey(owner,space,name),'yes');changed();throw error}
  const receipt=!equal(merged,server)?await api.authenticatedRequest<{revision:number}>(`/family/${space}/documents`,{method:'PUT',body:JSON.stringify({name,body:JSON.stringify(merged),revision:doc?.revision||0})}):{revision:doc?.revision||0}
  if(session()?.owner!==owner)throw Error('A conta mudou.')
  localStorage.setItem(receiptKey(owner,space,name),JSON.stringify({revision:receipt.revision,at:Date.now()}))
  const latest=localStorage.getItem(key)
  if(latest===raw){localStorage.removeItem(key);localStorage.removeItem(conflictKey(owner,space,name));changed()}
  else if(latest){
   const next=parse(latest)
   try{
    const rebased=rebaseFamilyRows(pending.rows,next.rows,merged)
    localStorage.setItem(key,JSON.stringify({base:merged,rows:rebased}))
    localStorage.removeItem(conflictKey(owner,space,name))
    changed()
   }catch(error){localStorage.setItem(conflictKey(owner,space,name),'yes');changed();throw error}
  }
  }catch(error){issues.push(`${name}: ${error instanceof Error?error.message:'sem conexão'}`)}
 }
 if(issues.length)throw Error(issues.join(' · '))
}
export function discardFamilyQueue(space:string,name:FamilyKind){
 const owner=session()?.owner
 if(!owner)return
 localStorage.removeItem(familyKey(owner,space,name));localStorage.removeItem(conflictKey(owner,space,name));changed()
}
export async function applyFamilyQueueAfterReview(space:string,name:FamilyKind){
 const owner=session()?.owner
 if(!owner)throw Error('Entre novamente.')
 const key=familyKey(owner,space,name),raw=localStorage.getItem(key)
 if(!raw)return
 const pending=parse(raw),remote=await api.authenticatedRequest<{documents:Doc[]}>(`/family/${space}`)
 if(session()?.owner!==owner)throw Error('A conta mudou.')
 const doc=remote.documents.find(item=>item.name===name),server:Row[]=JSON.parse(doc?.body||'[]')
 const before=indexRows(pending.base),after=indexRows(pending.rows),merged=indexRows(server)
 for(const id of new Set([...before.keys(),...after.keys()])){
  const original=before.get(id),wanted=after.get(id)
  if(equal(original,wanted))continue
  if(wanted)merged.set(id,wanted);else merged.delete(id)
 }
 const confirmed=[...merged.values()]
 const receipt=await api.authenticatedRequest<{revision:number}>(`/family/${space}/documents`,{method:'PUT',body:JSON.stringify({name,body:JSON.stringify(confirmed),revision:doc?.revision||0})})
 if(session()?.owner!==owner)throw Error('A conta mudou.')
 localStorage.setItem(receiptKey(owner,space,name),JSON.stringify({revision:receipt.revision,at:Date.now()}))
 const latest=localStorage.getItem(key)
 if(latest===raw){localStorage.removeItem(key);localStorage.removeItem(conflictKey(owner,space,name));changed()}
 else if(latest){
  try{
   const rebased=rebaseFamilyRows(pending.rows,parse(latest).rows,confirmed)
   localStorage.setItem(key,JSON.stringify({base:confirmed,rows:rebased}))
   localStorage.removeItem(conflictKey(owner,space,name));changed()
  }catch(error){localStorage.setItem(conflictKey(owner,space,name),'yes');changed();throw error}
 }
}
export async function flushFamilyQueue(){
 const spaces=[...new Set(familyQueueItems().map(item=>item.space))]
 const issues:string[]=[]
 for(const space of spaces)try{await flushFamilySpace(space)}catch(error){issues.push(error instanceof Error?error.message:'Sem conexão com a família.')}
 if(issues.length)throw Error(issues.join(' · '))
}
