import type { Space, Workbench } from './api'

type LocalDraft = { space: Workbench; pending: boolean }

function drafts(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<LocalDraft | undefined> | undefined,
): Promise<LocalDraft | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('openmind', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drafts')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('drafts', mode)
      const read = run(tx.objectStore('drafts'))
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

export function localDraft(id: string, value?: LocalDraft | null) {
  return drafts(value === undefined ? 'readonly' : 'readwrite', (store) => {
    if (value === undefined) return store.get(id)
    if (value === null) store.delete(id)
    else store.put(value, id)
  })
}

export function removeMissingDrafts(catalog: Space[]) {
  const ids = new Set(catalog.map((space) => space.id))
  return drafts('readwrite', (store) => {
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      for (const key of keys.result) if (!ids.has(String(key))) store.delete(key)
    }
  })
}
