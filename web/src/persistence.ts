// Older WebViews cannot list databases. Abort first creation to leave no empty database behind.
function hasDatabase(name: string) {
  return new Promise<boolean>((resolve,reject) => {
    const request = indexedDB.open(name)
    request.onupgradeneeded = () => {
      request.transaction!.abort()
      resolve(false)
    }
    request.onsuccess = () => { request.result.close(); resolve(true) }
    request.onerror = () => reject(request.error)
  })
}

// Use the original database in place so committed writes and recovery journals stay together.
export async function databaseName(suffix: '' | '.db', directory?: FileSystemDirectoryHandle) {
  const current = 'verafolio' + suffix
  const previous = 'openmind' + suffix
  const names = [previous, current]
  const databases = 'databases' in indexedDB
    ? (await indexedDB.databases()).map(entry => entry.name)
    : await Promise.all(names.map(async name => await hasDatabase(name) ? name : undefined))
  const existing = names.filter(name => databases.includes(name))
  if (directory) {
    for (const name of names) {
      try {
        await directory.getFileHandle(name)
        existing.push(name)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error
      }
    }
  }
  if (existing.length > 1) throw new Error('发现多个资料库，请先分别备份。 Multiple databases found. Back up both before retrying.')
  const name = existing.length ? existing[0] : current
  return { name, useIDB: databases.includes(name), storedFile: existing.length === 1 && !databases.includes(name) }
}

export function preferenceKey(key: string) {
  const current = 'verafolio:' + key
  const previous = 'openmind:' + key
  return localStorage.getItem(current) === null && localStorage.getItem(previous) !== null ? previous : current
}
