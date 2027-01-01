import api from './ApiService'
import {session} from './expenseQueue'
import {valid} from './diarySync'

export type SyncedDocument={name:string,body:string,revision:number}
export type DiaryArchive={format:'meudia.personal-diary',version:1,owner:string,exportedAt:string,documents:SyncedDocument[]}
export type DiaryArchivePlan={newCount:number,unchangedCount:number,conflicts:string[]}
const magic=new TextEncoder().encode('MDIARY01')
const limit=20*1024*1024
const encoder=new TextEncoder()

function validate(archive:DiaryArchive){
 if(archive?.format!=='meudia.personal-diary'||archive.version!==1||!archive.owner||!Array.isArray(archive.documents))throw Error('Formato de diário não reconhecido.')
 if(archive.owner!==session()?.owner)throw Error('Este diário pertence a outra conta.')
 const names=new Set<string>()
 for(const doc of archive.documents){
  if(!doc||typeof doc.name!=='string'||!valid.test(doc.name)||names.has(doc.name)||typeof doc.body!=='string'||doc.body.length>200000||!Number.isSafeInteger(doc.revision)||doc.revision<1)throw Error('Documento inválido no arquivo.')
  try{if(!Array.isArray(JSON.parse(doc.body)))throw Error()}catch{throw Error('Documento inválido no arquivo.')}
  names.add(doc.name)
 }
 return archive
}
async function fileKey(password:string,salt:Uint8Array){
 if(!crypto.subtle)throw Error('Abra o endereço HTTPS para usar arquivos protegidos.')
 if(password.length<12)throw Error('Use uma senha com pelo menos 12 caracteres.')
 const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function serverDocuments(owner:string){
 const result=await api.authenticatedRequest<{documents:SyncedDocument[]}>('/personal')
 if(session()?.owner!==owner)throw Error('A conta mudou durante a consulta.')
 if(!Array.isArray(result.documents))throw Error('Resposta de diário inválida.')
 return result.documents
}
export async function exportSyncedDiary(password:string){
 const owner=session()?.owner
 if(!owner)throw Error('Entre na sua conta.')
 const documents=await serverDocuments(owner)
 const archive=validate({format:'meudia.personal-diary',version:1,owner,exportedAt:new Date().toISOString(),documents})
 const raw=encoder.encode(JSON.stringify(archive))
 if(raw.length+52>limit)throw Error('O diário sincronizado ultrapassa 20 MB.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},await fileKey(password,salt),raw)
 return new Blob([magic,salt,iv,ciphertext],{type:'application/octet-stream'})
}
export async function readSyncedDiary(file:File,password:string){
 if(file.size<=52||file.size>limit)throw Error('Tamanho inválido para um diário protegido.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!magic.every((byte,i)=>byte===bytes[i]))throw Error('Selecione um arquivo de diário do Meu Dia.')
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36),additionalData:magic},await fileKey(password,bytes.slice(8,24)),bytes.slice(36)).catch(()=>{throw Error('Senha incorreta ou arquivo danificado.')})
 let archive:DiaryArchive
 try{archive=JSON.parse(new TextDecoder().decode(plain))}catch{throw Error('Arquivo de diário danificado.')}
 return validate(archive)
}
export async function planSyncedDiary(archive:DiaryArchive):Promise<DiaryArchivePlan>{
 validate(archive)
 const current=new Map((await serverDocuments(archive.owner)).map(doc=>[doc.name,doc.body]))
 const conflicts:string[]=archive.documents.filter(doc=>current.has(doc.name)&&current.get(doc.name)!==doc.body).map(doc=>doc.name)
 return {newCount:archive.documents.filter(doc=>!current.has(doc.name)).length,unchangedCount:archive.documents.filter(doc=>current.get(doc.name)===doc.body).length,conflicts}
}
export async function restoreSyncedDiary(archive:DiaryArchive){
 const plan=await planSyncedDiary(archive)
 if(plan.conflicts.length)throw Error('Há documentos diferentes no servidor. A restauração foi interrompida; nenhum documento foi alterado.')
 let added=0
 const current=new Map((await serverDocuments(archive.owner)).map(doc=>[doc.name,doc.body]))
 for(const doc of archive.documents){
  if(current.has(doc.name)){
   if(current.get(doc.name)!==doc.body)throw Error(`O servidor mudou durante a restauração. ${added} coleção(ões) já foram adicionadas; revise as versões antes de tentar novamente.`)
   continue
  }
  if(session()?.owner!==archive.owner)throw Error('A conta mudou durante a restauração.')
  try{await api.authenticatedRequest('/personal',{method:'POST',body:JSON.stringify({name:doc.name,body:doc.body,revision:0})})}
  catch{throw Error(`A restauração parou após adicionar ${added} coleção(ões). Sincronize e confira os dados antes de tentar novamente.`)}
  added++
  if(session()?.owner!==archive.owner)throw Error(`A conta mudou durante a restauração. ${added} coleção(ões) podem ter sido adicionadas; entre na conta original e confira.`)
 }
 return {added,unchanged:plan.unchangedCount}
}
