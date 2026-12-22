import type { Workbench } from './api'

type LocalDraft = { space: Workbench; pending: boolean }

function transaction<T>(
  store: 'drafts' | 'settings',
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('openmind', 2)
    open.onupgradeneeded = (event) => {
      if (!event.oldVersion) open.result.createObjectStore('drafts')
      open.result.createObjectStore('settings')
    }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(store, mode)
      const read = run(tx.objectStore(store))
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

export const webOrigin = location.hostname === 'tauri.localhost' || location.protocol === 'tauri:'
  ? ''
  : location.origin
const saved = await transaction<string>('settings', 'readonly', (store) => store.get('server')).catch(() => null)
export const storageUnavailable = saved === null
export let server = storageUnavailable ? '' : saved ?? webOrigin
let temporaryToken = ''

export function tokenForServer() {
  if (storageUnavailable) return temporaryToken
  try {
    return sessionStorage.getItem('openmind:' + server) ?? ''
  } catch {
    return ''
  }
}

export async function saveConnection(address: string, token: string) {
  // Only set a temporary connection before any workspace has been opened.
  if (!server && storageUnavailable) {
    server = address
    temporaryToken = token
    return
  }
  await transaction('settings', 'readwrite', (store) => store.put(address, 'server'))
  sessionStorage.removeItem('openmind:' + server)
  if (token) sessionStorage.setItem('openmind:' + address, token)
  if (address === server) location.reload()
  else location.replace('/')
}

function draft<T>(key: IDBValidKey, value?: T | null) {
  return transaction<T>('drafts', value === undefined ? 'readonly' : 'readwrite', (store) => {
    if (value === undefined) return store.get(key)
    if (value === null) store.delete(key)
    else store.put(value, key)
  })
}

export function localDraft(id: string, value?: LocalDraft | null) {
  // Same-origin drafts from before connection settings were keyed by Space ID alone.
  return draft(server === webOrigin ? id : [server, id], value)
}

export function practiceSelection(id: string, batch: string, value?: string | null) {
  return draft([server, id, batch], value)
}

export function removeDrafts(matches: (id: string) => boolean) {
  return transaction('drafts', 'readwrite', (store) => {
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      for (const key of keys.result) {
        const [owner, id] = Array.isArray(key) ? key : [webOrigin, key]
        if (owner === server && matches(String(id))) store.delete(key)
      }
    }
  })
}
