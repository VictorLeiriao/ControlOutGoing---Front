import api from './ApiService'
import {session} from './expenseQueue'

const empty='00000000-0000-0000-0000-000000000000'
type Photo={id:string,revision?:string,base?:string} & (
 {deleted?:false,salt:Uint8Array,iv:Uint8Array,data:ArrayBuffer} | {deleted:true}
)
type Remote={date:string,revision:string,deleted:boolean}
type Payload={revision:string,salt:string,iv:string,ciphertext:string}
export type Conflict={date:string,revision:string,local:string,deleted:boolean,localDeleted:boolean}
export type Archive={date:string,revision:string,archivedAt:string}
export const syncEnabled=(owner:string)=>!!localStorage.getItem('personal.v1.'+owner+'.sync')
const key=(date:string,owner:string)=>{
 if(!owner||session()?.owner!==owner)throw Error()
 return owner+'/'+date
}
async function db<T>(operation:(store:IDBObjectStore)=>IDBRequest<T>,update?:(row:T)=>Photo):Promise<T>{
 const database=await new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('health-photos-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'id'})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 try{
  return await new Promise<T>((resolve,reject)=>{
   const tx=database.transaction('photos','readwrite')
   const request=operation(tx.objectStore('photos'))
   let result:T
   request.onsuccess=()=>{
    result=request.result
    if(update){
     try{tx.objectStore('photos').put(update(result))}
     catch{tx.abort()}
    }
   }
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
   tx.onerror=()=>reject(tx.error)
  })
 }finally{database.close()}
}
async function photoKey(pass:string,salt:Uint8Array){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export const photoDates=async(owner:string)=>{
 const base=key('',owner)
 const dates:string[]=[]
 for(const k of (await db(s=>s.getAllKeys(IDBKeyRange.bound(base,base+'~')))).reverse()){
  const item=await db<Photo|undefined>(s=>s.get(k))
  if(item&&!item.deleted)dates.push(String(k).slice(base.length))
 }
 key('',owner)
 return dates
}
export const removePhoto=(date:string,owner:string)=>db<Photo|undefined>(s=>s.get(key(date,owner)),row=>{
 if(!row||row.deleted)throw Error()
 return {id:key(date,owner),deleted:true,revision:crypto.randomUUID(),base:row.base||empty}
})
export async function savePhoto(file:File,date:string,owner:string,pass:string){
 const id=key(date,owner)
 if(pass.length<12||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error()
 const encoded=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(file)
 })
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(id)},await photoKey(pass,salt),new TextEncoder().encode(encoded))
 await db<Photo|undefined>(s=>s.get(key(date,owner)),row=>{
  if(row&&!row.deleted)throw Error()
  return {id:key(date,owner),salt,iv,data,revision:crypto.randomUUID(),base:row?.base||empty}
 })
}
export async function photo(date:string,owner:string,pass:string){
 const id=key(date,owner)
 const value:Photo=await db(s=>s.get(id))
 if(value.deleted)throw Error()
 return decrypt(value,id,pass,owner)
}
async function decrypt(value:Extract<Photo,{deleted?:false}>,id:string,pass:string,owner:string){
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(value.iv),additionalData:new TextEncoder().encode(id)},await photoKey(pass,value.salt),value.data)
 key('',owner)
 return new TextDecoder().decode(data)
}

function encode(bytes:Uint8Array){
 const chunks:string[]=[]
 for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))))
 return chunks.join('')
}
function decode(encoded:string){
 const binary=atob(encoded)
 const value=new Uint8Array(binary.length)
 for(let i=0;i<binary.length;i++)value[i]=binary.charCodeAt(i)
 return value
}
function request<T>(owner:string,route:string,options?:RequestInit){
 key('',owner)
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),120000)
 return api.authenticatedRequest<T>('/health-photos'+route,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer))
}
const revisionId=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
async function download(owner:string,remote:Remote,archive=false):Promise<Photo>{
 const id=key(remote.date,owner)
 const metadata={id,revision:remote.revision,base:remote.revision}
 if(remote.deleted)return {...metadata,deleted:true} as const
 const data=await request<Payload>(owner,'/'+remote.date+(archive?'/archive/'+remote.revision:''))
 if(data.revision!==remote.revision||!data.ciphertext)throw Error()
 const salt=decode(data.salt),iv=decode(data.iv),bytes=decode(data.ciphertext)
 if(salt.length!==16||iv.length!==12||bytes.length<17||bytes.length>20000128)throw Error()
 return {...metadata,salt,iv,data:bytes.buffer}
}
export async function archivedPhoto(owner:string,entry:Archive,pass:string){
 const row=await download(owner,{...entry,deleted:false},true)
 if(row.deleted)throw Error()
 return decrypt(row,row.id,pass,owner)
}
function payload(row:Photo){
 return row.deleted?{}:{salt:encode(row.salt),iv:encode(row.iv),ciphertext:encode(new Uint8Array(row.data))}
}
export type Status={owner:string,conflicts:Conflict[],archive:Archive[]}
let jobs:Promise<unknown>=Promise.resolve()
export async function syncPhotoBackup(owner:string){
 const result=await syncPhotos(owner)
 return result.conflicts.length
}
export function syncPhotos(owner:string,resolve?:{conflict:Conflict,keep:'local'|'remote'}){
 const job=jobs.then(()=>exchange(owner,resolve))
 jobs=job.catch(()=>{})
 return job
}
async function exchange(owner:string,resolve?:{conflict:Conflict,keep:'local'|'remote'}){
 const base=key('',owner)
 const {photos,archive}=await request<{photos:Remote[],archive:Archive[]}>(owner,'')
 let modified=false
 if(!Array.isArray(photos)||photos.some(r=>!/^\d{4}-\d\d-\d\d$/.test(r.date)||!revisionId.test(r.revision)||typeof r.deleted!=='boolean'))throw Error()
 const index=new Map(photos.map(r=>[r.date,r]))
 const dates=new Set([...index.keys(),...(await db(s=>s.getAllKeys(IDBKeyRange.bound(base,base+'~')))).map(k=>String(k).slice(base.length))])
 const conflicts:Conflict[]=[]
 for(const date of dates){
  const id=key(date,owner)
  const remote=index.get(date)
  const version=remote?.revision||empty
  let row=await db<Photo|undefined>(s=>s.get(id))
  // Older local photos predate revision tracking. Preserve their exact encrypted bytes.
  if(row&&!row.revision){
   await db<Photo|undefined>(s=>s.get(id),old=>{
    key('',owner)
    if(!old)throw Error()
    return old.revision?old:{...old,revision:crypto.randomUUID(),base:empty}
   })
   row=await db<Photo|undefined>(s=>s.get(id))
  }
  const local=row?.revision
  const replace=(next:Photo)=>db<Photo|undefined>(s=>s.get(id),current=>{
   key('',owner)
   if(current?.revision!==local||Boolean(current)!==Boolean(row))throw Error()
   return next
  })
  if(row&&row.revision===version){
   if(row.base!==version)await replace({...row,base:version})
   continue
  }
  if(row?.deleted&&(!remote||remote.deleted)){
   if(remote)await replace({id,revision:version,base:version,deleted:true})
   continue
  }
  const choice=resolve&&resolve.conflict.date===date&&resolve.conflict.revision===version&&resolve.conflict.local===local?resolve.keep:null
  if(!row||choice==='remote'||(!choice&&row.base===row.revision&&remote)){
   if(row&&!row.deleted){
    const saved=await request<{revision:string}>(owner,'/'+date+'/archive',{method:'POST',body:JSON.stringify({...payload(row),expected:empty,revision:row.revision})})
    if(saved.revision!==row.revision)throw Error()
    modified=true
   }
   if(remote)await replace(await download(owner,remote))
   continue
  }
  if(row.base!==version&&!choice){
   if(!row.deleted&&!archive.some((a:Archive)=>a.date===date&&a.revision===local)){
    const copy=await request<{revision:string}>(owner,'/'+date+'/archive',{method:'POST',body:JSON.stringify({...payload(row),expected:empty,revision:row.revision})})
    if(copy.revision!==row.revision)throw Error()
    modified=true
   }
   conflicts.push({date,revision:version,local:local!,deleted:!!remote?.deleted,localDeleted:!!row.deleted})
   continue
  }
  // A new revision prevents a resolved conflict from reusing an old server generation.
  if(choice==='local'){
   const next={...row,base:version,revision:crypto.randomUUID()}
   await replace(next)
   row=next
  }
  modified=true
  const result=await request<{revision:string}>(owner,'/'+date,{method:'POST',body:JSON.stringify({...payload(row),expected:version,revision:row.revision})})
  if(result.revision!==row.revision)throw Error()
  const uploaded=row
  await db<Photo|undefined>(s=>s.get(id),current=>{
   key('',owner)
   if(current?.revision!==uploaded.revision)throw Error()
   return {...uploaded,base:uploaded.revision}
  })
 }
 key('',owner)
 const history=modified?(await request<{archive:Archive[]}>(owner,'')).archive:archive
 key('',owner)
 if(!Array.isArray(history))throw Error()
 const result={owner,conflicts,archive:history}
 window.dispatchEvent(new CustomEvent<Status>('photo-synced',{detail:result}))
 return result
}
