// The JWT subject partitions local data. Only the API authenticates requests.
export function tokenSession(token: string | null) {
  if (!token || token !== localStorage.getItem('authToken')) return
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { sub, exp } = JSON.parse(atob(part))
    if (/^[1-9]\d*$/.test(sub) && Number.isFinite(exp))
      return { owner: String(sub), expired: exp * 1000 <= Date.now() }
  } catch { return }
}


export function snapshotKey(token: string | null, endpoint: string, method?: string) {
  const user = tokenSession(token)
  if (!user || method !== 'GET' ||
      !/^\/(Category|Debited|Income|User\/UserIncome|OutGoing|dashboard\/investmentpertype|Investment(?:\/InvestmentType)?)(?:\?|$)/i.test(endpoint))
    return
  return [user.owner, endpoint]
}

// Keep only the latest successful response per account and query (including month).
export function snapshot<T>(key: string[], value?: T): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('finance-history', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('queries')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('queries', value === undefined ? 'readonly' : 'readwrite')
        const table = tx.objectStore('queries')
        const request = value === undefined ? table.get(key) : table.put(value, key)
        tx.oncomplete = () => resolve(value === undefined ? request.result : value)
        tx.onabort = () => reject(tx.error)
      } catch (e) { reject(e) }
      finally { db.close() }
    }
  })
}

let reachable = navigator.onLine
export const isReachable = () => reachable && navigator.onLine
export function setReachable(next: boolean) {
  if (reachable === next) return
  reachable = next
  window.dispatchEvent(new Event('api-connectivity'))
}
