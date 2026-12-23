import type { Pending, Fields, Kind } from './expenseQueue'
import { session } from './expenseQueue'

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
  if (!owner || !rows.length || rows.some(row => row.owner !== owner)) throw Error('Confira a conta e a fila.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const raw = encoder.encode(JSON.stringify({owner,rows}))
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
  const {owner,rows} = JSON.parse(new TextDecoder().decode(plain)) as {owner:string,rows:Pending[]}
  if (!owner || owner !== session()?.owner) throw Error('Este arquivo pertence a outra conta.')
  if (!Array.isArray(rows) || rows.length === 0) throw Error('Arquivo sem operações.')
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
  return rows
}
