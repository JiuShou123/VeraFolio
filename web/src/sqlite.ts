import { invoke, isTauri } from '@tauri-apps/api/core'
import Database from '@tauri-apps/plugin-sql'
import { VaultError } from './persistence'

type Args = (string | number)[]

export interface LocalVaultPort {
  execute(sql: string, args?: Args): Promise<number>
  select<T>(sql: string, args?: Args): Promise<T[]>
}

export async function openSQLite(): Promise<LocalVaultPort> {
  if (isTauri()) {
    // SQLx enables foreign keys on every pooled connection. Each write is one atomic statement.
    await invoke('connect_vault').catch(reason => { throw VaultError.fromCode(reason) })
    const db = Database.get('sqlite:verafolio.db')
    return {
      execute: async (sql, args) => (await db.execute(sql, args)).rowsAffected,
      select: <T>(sql: string, args?: Args) => db.select<T[]>(sql, args),
    }
  }

  const worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), { type: 'module' })
  // Asyncify cannot re-enter a suspended SQLite call. Serialize reads and writes across tabs.
  function query<T>(select: boolean, sql: string, args?: Args) {
    return navigator.locks.request('verafolio:sqlite', () => new Promise<T>((resolve, reject) => {
      worker.onmessage = ({ data }) => 'error' in data ? reject(VaultError.fromCode(data.error)) : resolve(data.result)
      worker.onerror = () => reject(new VaultError('unavailable'))
      worker.postMessage({ select, sql, args })
    }))
  }
  return {
    execute: (sql, args) => query<number>(false, sql, args),
    select: <T>(sql: string, args?: Args) => query<T[]>(true, sql, args),
  }
}
