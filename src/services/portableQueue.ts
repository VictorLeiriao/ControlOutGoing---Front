import {archive,prefix,unsent,valid,versionKeys,Version} from './diarySync'
export type Copy={name:string,body:string,revision:number,history?:boolean}
export function recoverDiary(copies:Copy[],owner:string){
 if(!owner||owner!==session()?.owner)throw Error('Conta diferente.')
 let added=0
 for(const doc of copies){
  if(doc.history){archive(doc.name,doc.body,'import',doc.revision);continue}
  const key=prefix()+doc.name
  if(localStorage.getItem(key)!==null){
   if(localStorage.getItem(key)!==doc.body)archive(doc.name,doc.body,'import',doc.revision)
   continue
  }
  localStorage.setItem('dirty.'+key,'yes')
  localStorage.setItem('rev.'+key,String(doc.revision))
  localStorage.setItem(key,doc.body)
  added++
 }
 window.dispatchEvent(new Event('diary-status'))
 window.dispatchEvent(new Event('personal-refresh'))
 return added
}
import type { Pending, Fields, Kind } from './expenseQueue'
import { session } from './expenseQueue'
import {familyKey,familyQueueItems,FamilyKind} from './familySync'

export type FamilyCopy={space:string,name:FamilyKind,base:{id:string,[key:string]:unknown}[],rows:{id:string,[key:string]:unknown}[]}
const familyKinds:FamilyKind[]=['agenda','tasks','expenses','meals','shopping','houseDocs']
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
function familyRows(rows:unknown):rows is FamilyCopy['rows']{
 return Array.isArray(rows)&&rows.every(row=>row&&typeof row==='object'&&typeof row.id==='string'&&row.id.length>0)&&new Set(rows.map(row=>row.id)).size===rows.length
}
export function familyPendingCopies():FamilyCopy[]{
 const owner=session()?.owner
 if(!owner)return []
 return familyQueueItems().map(({space,name})=>{
  const value=JSON.parse(localStorage.getItem(familyKey(owner,space,name))||'{}')
  const doc=Array.isArray(value)?{base:[],rows:value}:value
  if(!familyRows(doc.base)||!familyRows(doc.rows))throw Error('Fila familiar inválida. Revise-a antes de exportar.')
  return {space,name,base:doc.base,rows:doc.rows}
 })
}
export function recoverFamily(copies:FamilyCopy[],owner:string){
 if(!owner||owner!==session()?.owner)throw Error('Conta diferente.')
 let added=0
 for(const copy of copies){
  const key=familyKey(owner,copy.space,copy.name)
  if(localStorage.getItem(key)!==null)continue
  localStorage.setItem(key,JSON.stringify({base:copy.base,rows:copy.rows}))
  added++
 }
 if(added)window.dispatchEvent(new Event('family-queue-changed'))
 return added
}

const encoder = new TextEncoder()
const magic = encoder.encode('FINPWA01')
const limit = 10 * 1024 * 1024

async function fileKey(password: string, salt: Uint8Array) {
  if (!crypto.subtle) throw Error('Abra o endereço HTTPS para usar arquivos protegidos.')
  if (password.length < 12) throw Error('Use uma senha com pelo menos 12 caracteres.')
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2', salt:new Uint8Array(salt), iterations:600000, hash:'SHA-256'},
    base, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt'])
}

export async function exportQueue(rows: Pending[], password: string) {
  const owner = session()?.owner
  const family=familyPendingCopies()
  const personal:Copy[]=unsent().map(key=>({name:key.slice(prefix().length),body:localStorage.getItem(key)!,revision:Number(localStorage.getItem('rev.'+key)||0)}))
  for(const key of versionKeys()){
   const {name,body,revision}=JSON.parse(localStorage.getItem(key)!) as Version
   personal.push({name,body,revision,history:true})
  }
  if (!owner || (!rows.length&&!personal.length&&!family.length) || rows.some(row => row.owner !== owner)) throw Error('Confira a conta e a fila.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const raw = encoder.encode(JSON.stringify({owner,rows,personal,family}))
  if (raw.length + 52 > limit) throw Error('O arquivo ultrapassa 10 MB.')
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic}, await fileKey(password,salt), raw)
  return new Blob([magic,salt,iv,encrypted], {type:'application/octet-stream'})
}

const id = (n:unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0
function fields(d:Fields, kind:Kind) {
  if (!d || !Number.isFinite(d.value) || d.value <= 0 || typeof d.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}/.test(d.date) || !Number.isFinite(Date.parse(d.date))) return false
  if (kind === 'income') return id(d.idIncome)
  if (typeof d.description !== 'string' || !d.description.trim()) return false
  if (kind === 'investment') return id(d.idInvestmentType)
  return id(d.idCategory) && id(d.idDebited)
}

export async function importQueue(file: File, password:string) {
  if (file.size > limit || file.size <= 52) throw Error('Tamanho inválido.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!magic.every((b,i)=>bytes[i]===b)) throw Error('Selecione um arquivo .finance do aplicativo.')
  const key = await fileKey(password,bytes.slice(8,24))
  const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36),additionalData:magic}, key, bytes.slice(36))
    .catch(()=>{throw Error('Senha incorreta ou arquivo danificado.')})
  const {owner,rows,personal=[],family=[]} = JSON.parse(new TextDecoder().decode(plain)) as {owner:string,rows:Pending[],personal?:Copy[],family?:FamilyCopy[]}
  if (!owner || owner !== session()?.owner) throw Error('Este arquivo pertence a outra conta.')
  if(!Array.isArray(personal)||personal.some(d=>(!valid.test(d.name)&&!(d.history&&/^finance\.(income|expense|investment)$/.test(d.name)))||typeof d.body!=='string'||!Array.isArray(JSON.parse(d.body))||!Number.isSafeInteger(d.revision)||d.revision<0))throw Error('Diário inválido.')
  if(!Array.isArray(family)||family.some(copy=>!copy||!uuid.test(copy.space)||!familyKinds.includes(copy.name)||!familyRows(copy.base)||!familyRows(copy.rows))||new Set(family.map(copy=>copy.space+':'+copy.name)).size!==family.length)throw Error('Fila familiar inválida.')
  if (!Array.isArray(rows) || (!rows.length&&!personal.length&&!family.length)) throw Error('Arquivo sem operações.')
  const keys = new Set<string>()
  for (const row of rows) {
    const op = row?.change
    const kind = op?.kind ?? 'expense'
    if (!row || owner !== row.owner || typeof row.category !== 'string' || typeof row.account !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(row.key) || keys.has(row.key) ||
      !fields(row.data,kind) || (op && (!['expense','income','investment'].includes(kind) ||
        !['create','update','delete'].includes(op.action) || JSON.stringify(op.data)!==JSON.stringify(row.data) ||
        (op.action==='create' ? op.id!==0 || kind==='expense' : !id(op.id) || !op.original || !fields(op.original,kind)))))
      throw Error('Há uma operação inválida no arquivo. Nada foi importado.')
    keys.add(row.key)
  }
  return {rows,personal,family,owner}
}
