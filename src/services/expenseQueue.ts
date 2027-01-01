import { tokenSession } from './localData'
import api, { ApiError, ExpenseRequest } from './ApiService'

export interface Catalog {
  categories: { id: number, name: string }[]
  accounts: { id: number, name: string }[]
}

export type Kind = 'expense' | 'income' | 'investment'
export type Fields = { paymentMethod?:string | null, dueDate?:string | null, value: number, date: string, description?: string, isRecurring?: boolean,
  startDate?: string, idIncome?: number, idInvestmentType?: number, idCategory?: number,
  idDebited?: number, idSubCategory?: number | null, installmentCount?: number }
export interface Change {
  kind: Kind
  action: 'create' | 'update' | 'delete'
  id: number
  original?: Fields
  data: Fields
}

export interface Pending {
  change?: Change
  created?: number
  conflict?: boolean
  owner: string
  key: string
  data: Fields
  category: string
  account: string
  rejected?: boolean
}

export const session = () => tokenSession(api.getToken())

function store<T>(name: 'pending' | 'catalog' | 'changes' | 'receipts', mode: IDBTransactionMode,
  work: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(name === 'receipts' ? 'finance-receipts' : name === 'changes' ? 'finance-changes' : 'finance-expenses', 1)
    open.onupgradeneeded = () => {
      if (name === 'changes' || name === 'receipts') {
        open.result.createObjectStore(name, { keyPath: 'key' }).createIndex('owner', 'owner')
        return
      }
      open.result.createObjectStore('catalog')
      open.result.createObjectStore('pending', { keyPath: 'key' }).createIndex('owner', 'owner')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction(name, mode)
        const request = work(tx.objectStore(name))
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(tx.error)
      } catch (error) { reject(error) }
      finally { db.close() }
    }
  })
}

export async function pending(owner: string) {
  const rows = await Promise.all((['pending','changes'] as const).map(name =>
    store<Pending[]>(name, 'readonly', t => t.index('owner').getAll(owner))))
  return rows.flat().sort((a,b) => (a.created ?? 0) - (b.created ?? 0))
}

export async function queueChange(change: Change, category: string) {
  const owner = session()?.owner
  if (!owner) throw new Error('Entre novamente.')
  if (change.id && (await pending(owner)).some(row => row.change?.kind === change.kind && row.change.id === change.id))
    throw new Error('Já há uma alteração pendente para este lançamento. Sincronize antes de alterar novamente.')
  await enqueue({ owner, data: change.data, change, category, account: '' })
}

export const catalog = (owner: string) =>
  store<Catalog | undefined>('catalog', 'readonly', t => t.get(owner))

export async function refreshCatalog(owner: string) {
  if (session()?.owner !== owner) return
  const [categories, accounts] = await Promise.all([api.getExpenseCategories(), api.getDebited()])
  const names = ({ id, name }: { id: number, name: string }) => ({ id, name })
  const data = { categories: categories.value.map(names), accounts: accounts.value.map(names) }
  await store('catalog', 'readwrite', t => t.put(data, owner))
  return data
}

export function notify() { window.dispatchEvent(new Event('expenses-changed')) }

export async function enqueue(item: Omit<Pending, 'key'>) {
  if (session()?.owner !== item.owner) throw new Error('Entre novamente na sua conta.')
  // getRandomValues also works on a local HTTP preview.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const key = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    .replace(/^(........)(....)(....)(....)(.*)$/, '$1-$2-$3-$4-$5')
  await store(item.change ? 'changes' : 'pending', 'readwrite', t => t.add({ ...item, key, created: Date.now() }))
  notify()
}

export async function discard(item: Pending, synced = false) {
  await store(item.change ? 'changes' : 'pending', 'readwrite', t => t.delete(item.key))
  if (synced) window.dispatchEvent(new Event('expenses-synced'))
  else notify()
}

export type Status = 'ready' | 'sending' | 'login' | 'unavailable' | 'storage'
let running = false
let repeat = false
export async function flush() {
  if (running) { repeat = true; return }
  running = true
  try {
    do {
      repeat = false
      const current = session()
      if (!current) return
      for (const item of await pending(current.owner)) {
        if (item.rejected) continue
        const active = session()
        if (!active || active.owner !== item.owner || active.expired || !navigator.onLine) return
        try {
          if (item.change) {
            const receipt = await api.authenticatedRequest<{requestId: string}>(
              '/changes/' + item.owner + '/' + item.key, { method: 'POST', body: JSON.stringify(item.change) })
            if (receipt?.requestId !== item.key) throw new Error('Recibo inválido')
          } else await api.syncExpense(item.owner, item.key, item.data as ExpenseRequest)
        } catch (e) {
          const status = (e as ApiError).status
          if (status === 400 || status === 422 || status === 409) {
            await store(item.change ? 'changes' : 'pending', 'readwrite', t => t.put({ ...item, rejected: true, conflict: status === 409 }))
            notify()
            continue
          }
          throw e
        }
        await store('receipts', 'readwrite', t => t.put({
          key:item.key, owner:item.owner, at:Date.now(), kind:item.change?.kind ?? 'expense',
          action:item.change?.action ?? 'create', label:item.data.description || item.category, value:item.data.value
        }))
        await discard(item, true)
      }
    } while (repeat)
  } finally { running = false }
}

export interface Receipt {
  key:string
  owner:string
  at:number
  kind:Kind
  action:Change['action']
  label:string
  value:number
}

export const receipts = (owner:string) =>
  store<Receipt[]>('receipts','readonly', t => t.index('owner').getAll(owner))
    .then(list => list.sort((a,b) => b.at - a.at))

export async function restoreRows(rows:Pending[]) {
  const owner = session()?.owner
  if (!owner || !rows.every(row => row.owner === owner)) throw new Error('Conta diferente.')
  const existing = await pending(owner)
  const known = new Set([...existing, ...await receipts(owner)].map(row => row.key))
  let added = 0
  try {
    for (const row of rows) {
      if (session()?.owner !== owner) throw new Error('A sessão mudou.')
      if (known.has(row.key)) continue
      if (row.change?.id && existing.some(r => r.change?.kind === row.change?.kind && r.change?.id === row.change?.id))
        throw new Error('Já existe uma alteração para este lançamento. Confira a fila antes de repetir.')
      await store(row.change ? 'changes' : 'pending','readwrite', t => t.add(row))
      known.add(row.key)
      existing.push(row)
      added++
    }
    return added
  } finally { if (added) notify() }
}

export async function confirmExit() {
  const owner = session()?.owner
  if (!owner) return true
  try {
    const rows = await pending(owner)
    return !rows.length || confirm('Há ' + rows.length + ' operação(ões) sem confirmação neste aparelho. A fila será mantida, mas só será enviada quando você entrar na mesma conta. Sair mesmo assim?')
  } catch { return confirm('Não foi possível conferir as pendências. Sair mesmo assim?') }
}
