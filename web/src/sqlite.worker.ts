import { Factory } from 'wa-sqlite'
import SQLiteModule from 'wa-sqlite/dist/wa-sqlite-async.mjs'
import wasm from 'wa-sqlite/dist/wa-sqlite-async.wasm?url'
import { OriginPrivateFileSystemVFS } from 'wa-sqlite/src/examples/OriginPrivateFileSystemVFS.js'
import { IDBBatchAtomicVFS } from 'wa-sqlite/src/examples/IDBBatchAtomicVFS.js'

async function open() {
  const sqlite = Factory(await SQLiteModule({ locateFile: () => wasm }))
  const name = 'openmind.db'
  // Keep an existing IndexedDB vault visible when a browser gains OPFS support.
  const useIDB = !('FileSystemFileHandle' in self) || !('createSyncAccessHandle' in FileSystemFileHandle.prototype)
    || !('databases' in indexedDB) || (await indexedDB.databases()).some(db => db.name === name)
  const vfs = useIDB ? new IDBBatchAtomicVFS(name, { durability: 'strict' }) : new OriginPrivateFileSystemVFS()
  sqlite.vfs_register(vfs, true)
  const db = await sqlite.open_v2(name)
  return { sqlite, db }
}

const connection = open()

async function query({ select, sql, args }: { select: boolean, sql: string, args?: (string | number)[] }) {
  const { sqlite, db } = await connection
  if (!select) {
    await sqlite.run(db, sql, args)
    return sqlite.changes(db)
  }
  const { rows, columns } = await sqlite.execWithParams(db, sql, args)
  return rows.map(row => Object.fromEntries(columns.map((column, i) => [column, row[i]])))
}

self.onmessage = event => {
  query(event.data).then(result => self.postMessage({ result }), error => self.postMessage({ error }))
}
