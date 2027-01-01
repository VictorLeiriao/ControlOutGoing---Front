import api from './ApiService'
import {session} from './expenseQueue'

const encoder=new TextEncoder(),magic=encoder.encode('MCATE001'),limit=1024*1024
export type CategoryArchive={format:'meudia.expense-categories',version:1,owner:string,exportedAt:string,names:string[]}
export type CategoryPlan={newNames:string[],existingNames:string[]}
function owner(){const value=session()?.owner;if(!value)throw Error('Entre na sua conta.');return value}
function checkOwner(value:string){if(owner()!==value)throw Error('A conta mudou durante a operação.')}
const canonical=(value:string)=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')
function validate(archive:CategoryArchive){
 if(archive?.format!=='meudia.expense-categories'||archive.version!==1||archive.owner!==owner()||!Array.isArray(archive.names)||archive.names.length>1000)throw Error('Arquivo de categorias inválido ou de outra conta.')
 const names=new Set<string>()
 for(const name of archive.names){
  if(typeof name!=='string'||name!==name.trim()||name.length<1||name.length>200||names.has(canonical(name)))throw Error('Categoria inválida no arquivo.')
  names.add(canonical(name))
 }
 return archive
}
async function key(password:string,salt:Uint8Array){
 if(!crypto.subtle)throw Error('Abra o endereço HTTPS para usar arquivos protegidos.')
 if(password.length<12)throw Error('Use uma senha com pelo menos 12 caracteres.')
 const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function current(expected:string){
 const result=await api.getExpenseCategories()
 checkOwner(expected)
 if(!Array.isArray(result.value)||result.value.some(row=>!row||typeof row.name!=='string'))throw Error('Resposta de categorias inválida.')
 return result.value.map(row=>row.name)
}
export async function exportCategories(password:string){
 const expected=owner(),names=await current(expected)
 const archive=validate({format:'meudia.expense-categories',version:1,owner:expected,exportedAt:new Date().toISOString(),names})
 const plain=encoder.encode(JSON.stringify(archive))
 if(plain.length+52>limit)throw Error('As categorias ultrapassam 1 MB.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},await key(password,salt),plain)
 checkOwner(expected)
 return new Blob([magic,salt,iv,ciphertext],{type:'application/octet-stream'})
}
export async function readCategories(file:File,password:string){
 if(file.size<=52||file.size>limit)throw Error('Tamanho inválido para arquivo de categorias.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!magic.every((value,index)=>bytes[index]===value))throw Error('Selecione um arquivo de categorias do Meu Dia.')
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36),additionalData:magic},await key(password,bytes.slice(8,24)),bytes.slice(36)).catch(()=>{throw Error('Senha incorreta ou arquivo danificado.')})
 let archive:CategoryArchive
 try{archive=JSON.parse(new TextDecoder().decode(plain))}catch{throw Error('Arquivo de categorias danificado.')}
 return validate(archive)
}
export async function planCategories(archive:CategoryArchive):Promise<CategoryPlan>{
 validate(archive)
 const present=new Set((await current(archive.owner)).map(canonical))
 return {newNames:archive.names.filter(name=>!present.has(canonical(name))),existingNames:archive.names.filter(name=>present.has(canonical(name)))}
}
export async function restoreCategories(archive:CategoryArchive){
 const plan=await planCategories(archive)
 let added=0
 for(const name of plan.newNames){
  checkOwner(archive.owner)
  const present=new Set((await current(archive.owner)).map(canonical))
  if(present.has(canonical(name)))throw Error(`As categorias mudaram no servidor. ${added} categoria(s) já foram adicionadas; confira antes de tentar novamente.`)
  try{await api.createExpenseCategory({name})}
  catch{throw Error(`A restauração parou após adicionar ${added} categoria(s). Confira os cadastros antes de tentar novamente.`)}
  added++
  if(session()?.owner!==archive.owner)throw Error(`A conta mudou durante a restauração. ${added} categoria(s) podem ter sido adicionadas; entre na conta original e confira.`)
 }
 return {added,existing:plan.existingNames.length}
}
