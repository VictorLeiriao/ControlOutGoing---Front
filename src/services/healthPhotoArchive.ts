import api from './ApiService'
import {session} from './expenseQueue'

const magic=new TextEncoder().encode('MPHOTO01')
const encoder=new TextEncoder()
const empty='00000000-0000-0000-0000-000000000000'
function validDate(value:string){
 if(!/^\d{4}-\d\d-\d\d$/.test(value))return false
 const [year,month,day]=value.split('-').map(Number)
 const parsed=new Date(Date.UTC(year,month-1,day))
 return year>=1900&&parsed.getUTCFullYear()===year&&parsed.getUTCMonth()+1===month&&parsed.getUTCDate()===day
}
const guid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const base64=/^[A-Za-z0-9+/]+={0,2}$/
const maxBytes=100*1024*1024
export type PhotoRecord={date:string,revision:string,salt:string,iv:string,ciphertext:string}
export type PhotoArchive={format:'meudia.health-photos',version:1,owner:string,exportedAt:string,photos:PhotoRecord[]}
type Remote={date:string,revision:string,deleted:boolean}
export type PhotoPlan={newDates:string[],conflicts:string[]}

function owner(){const value=session()?.owner;if(!value)throw Error('Entre na sua conta.');return value}
function checkOwner(expected:string){if(owner()!==expected)throw Error('A conta mudou durante a operação.')}
function decode(value:string){return Uint8Array.from(atob(value),char=>char.charCodeAt(0))}
function validate(archive:PhotoArchive){
 if(archive?.format!=='meudia.health-photos'||archive.version!==1||archive.owner!==owner()||!Array.isArray(archive.photos)||archive.photos.length>500)throw Error('Arquivo de fotos inválido ou de outra conta.')
 const seen=new Set<string>()
 for(const row of archive.photos){
  if(!row||typeof row.date!=='string'||!validDate(row.date)||!guid.test(row.revision)||seen.has(row.date)||!base64.test(row.salt)||!base64.test(row.iv)||!base64.test(row.ciphertext))throw Error('Foto inválida no arquivo.')
  const salt=decode(row.salt),iv=decode(row.iv),cipher=decode(row.ciphertext)
  if(salt.length!==16||iv.length!==12||cipher.length<17||cipher.length>20000128)throw Error('Foto inválida no arquivo.')
  seen.add(row.date)
 }
 return archive
}
async function key(password:string,salt:Uint8Array){
 if(!crypto.subtle)throw Error('Abra o endereço HTTPS para usar arquivos protegidos.')
 if(password.length<12)throw Error('Use uma senha com pelo menos 12 caracteres.')
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function current(expected:string){
 const result=await api.authenticatedRequest<{photos:Remote[]}>('/health-photos')
 checkOwner(expected)
 if(!Array.isArray(result.photos)||result.photos.some(row=>!validDate(row.date)||!guid.test(row.revision)||typeof row.deleted!=='boolean'))throw Error('Resposta de fotos inválida.')
 return result.photos
}
export async function exportHealthPhotos(password:string){
 const expected=owner(),photos:PhotoRecord[]=[]
 let estimatedBytes=0
 for(const row of await current(expected)){
  if(row.deleted)continue
  if(photos.length>=500)throw Error('Há mais de 500 fotos. Exporte em lotes menores quando disponíveis.')
  const data=await api.authenticatedRequest<Omit<PhotoRecord,'date'>>(`/health-photos/${row.date}`)
  checkOwner(expected)
  if(data.revision!==row.revision)throw Error('Uma foto mudou durante a exportação. Tente novamente.')
  if(typeof data.ciphertext!=='string'||data.ciphertext.length>27_000_000)throw Error('Uma foto excede o limite permitido.')
  estimatedBytes+=data.ciphertext.length+512
  if(estimatedBytes>maxBytes-52)throw Error('O conjunto de fotos ultrapassa 100 MB.')
  photos.push({date:row.date,...data})
 }
 const archive=validate({format:'meudia.health-photos',version:1,owner:expected,exportedAt:new Date().toISOString(),photos})
 const plain=encoder.encode(JSON.stringify(archive))
 if(plain.length+52>maxBytes)throw Error('O conjunto de fotos ultrapassa 100 MB.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},await key(password,salt),plain)
 checkOwner(expected)
 return new Blob([magic,salt,iv,encrypted],{type:'application/octet-stream'})
}
export async function readHealthPhotos(file:File,password:string){
 if(file.size<=52||file.size>maxBytes)throw Error('Tamanho inválido para um arquivo de fotos.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!magic.every((byte,index)=>byte===bytes[index]))throw Error('Selecione um arquivo de fotos do Meu Dia.')
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36),additionalData:magic},await key(password,bytes.slice(8,24)),bytes.slice(36)).catch(()=>{throw Error('Senha incorreta ou arquivo danificado.')})
 let archive:PhotoArchive
 try{archive=JSON.parse(new TextDecoder().decode(plain))}catch{throw Error('Arquivo de fotos danificado.')}
 return validate(archive)
}
export async function planHealthPhotos(archive:PhotoArchive):Promise<PhotoPlan>{
 validate(archive)
 const present=new Set((await current(archive.owner)).map(row=>row.date))
 return {newDates:archive.photos.filter(row=>!present.has(row.date)).map(row=>row.date),conflicts:archive.photos.filter(row=>present.has(row.date)).map(row=>row.date)}
}
export async function restoreHealthPhotos(archive:PhotoArchive){
 const plan=await planHealthPhotos(archive)
 if(plan.conflicts.length)throw Error('Há fotos ou exclusões nessas datas no servidor. Nenhuma foto foi substituída.')
 let added=0
 for(const row of archive.photos){
  checkOwner(archive.owner)
  try{await api.authenticatedRequest(`/health-photos/${row.date}`,{method:'POST',body:JSON.stringify({expected:empty,revision:row.revision,salt:row.salt,iv:row.iv,ciphertext:row.ciphertext})})}
  catch{throw Error(`A restauração parou após adicionar ${added} foto(s). Sincronize e confira as datas antes de tentar novamente.`)}
  added++
  if(session()?.owner!==archive.owner)throw Error(`A conta mudou durante a restauração. ${added} foto(s) podem ter sido adicionadas; entre na conta original e confira.`)
 }
 return {added}
}
