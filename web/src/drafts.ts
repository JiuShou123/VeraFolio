import type { Workbench } from './api'

type LocalDraft = { space: Workbench; pending: boolean }

export function localDraft(id: string, value?: LocalDraft | null): Promise<LocalDraft | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('openmind', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drafts')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('drafts', value === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('drafts')
      const read = value === undefined ? store.get(id) : undefined
      if (value === null) store.delete(id)
      if (value) store.put(value, id)
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}
