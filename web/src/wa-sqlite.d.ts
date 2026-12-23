declare module 'wa-sqlite/src/examples/OriginPrivateFileSystemVFS.js' {
  export const OriginPrivateFileSystemVFS: new () => SQLiteVFS
}

declare module 'wa-sqlite/src/examples/IDBBatchAtomicVFS.js' {
  export const IDBBatchAtomicVFS: new (name: string, options: { durability: IDBTransactionDurability }) => SQLiteVFS
}
