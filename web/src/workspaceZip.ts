import { zipSync, strToU8, strFromU8 } from 'fflate'
import type { LocalVaultPort } from './sqlite'
import { Archive } from './parseDocument'
import { mergeSync, project, type SyncEnvelope } from './syncEngine'
import { decode, digest, encode, mergeArchive } from './syncVault'

const format = 'verafolio-1'

function inventory(events: SyncEnvelope[]) {
  const ids = new Set(events.map(e => e.space_id))
  if (!ids.size) throw new Error('No spaces to archive')
  return Array.from(ids, id => {
    const space = project(events.filter(e => e.space_id === id))
    if (!space) throw new Error('Cannot restore deleted spaces')
    const {subject, chapter, documents} = space
    return {id, subject, chapter, documents: documents.map(({id,name,page_count,source_hash}) =>
      ({id,name,page_count,source_hash}))}
  })
}

export async function backup(db:LocalVaultPort, ids:string[]) {
  const rows = await db.select<{body:string}>(
    'SELECT body FROM sync_envelopes WHERE space_id IN (SELECT value FROM json_each(?))',[JSON.stringify(ids)])
  const events = mergeSync(rows.map(row => JSON.parse(row.body)))
  const spaces = inventory(events)
  if (spaces.length !== ids.length) throw new Error('Invalid selection')
  const history = strToU8(JSON.stringify(events))
  const manifest = strToU8(JSON.stringify({format, spaces, sha256: await digest(history.buffer)}))
  const files: Record<string,Uint8Array> = {
    'manifest.json': manifest, 'manifest.sha256': strToU8(await digest(manifest.buffer)), 'history.json': history,
  }
  let size = history.length + manifest.length + 64
  for (const hash of new Set(events.flatMap(e => e.blob_hashes))) {
    const [row] = await db.select<{data:string}>('SELECT data FROM sync_blobs WHERE hash=?',[hash])
    const bytes = decode(row.data)
    if (await digest(bytes.buffer) !== hash) throw new Error('SHA-256 mismatch')
    files['blobs/'+hash] = bytes
    size += bytes.length
  }
  if (size > 256 * 1024 ** 2) throw new Error('Archive exceeds 256 MB')
  return zipSync(files)
}

export async function restore(db:LocalVaultPort, {file,confirmed}:{file:File;confirmed:string[]},
  repair:Parameters<typeof mergeArchive>[2]) {
  const zip = new Archive(new Uint8Array(await file.arrayBuffer()))
  const manifest = zip.read('manifest.json')
  const history = zip.read('history.json')
  if (await digest(manifest.buffer) !== strFromU8(zip.read('manifest.sha256'))) throw new Error('SHA-256 mismatch')
  const meta = JSON.parse(strFromU8(manifest))
  if (![format, 'openmind-1'].includes(meta.format) || await digest(history.buffer) !== meta.sha256) throw new Error('SHA-256 mismatch')
  const events = mergeSync(JSON.parse(strFromU8(history)))
  const spaces = inventory(events)
  if (JSON.stringify(spaces) !== JSON.stringify(meta.spaces)) throw new Error('Invalid space manifest')
  const hashes = new Set(events.flatMap(e => e.blob_hashes))
  if (Object.keys(zip.files).length !== 3 + hashes.size) throw new Error('Invalid archive contents')
  const blobs: Record<string,string> = {}
  for (const hash of hashes) blobs[hash] = await encode(new Blob([zip.read('blobs/'+hash)]))
  const collisions = await db.select<{space_id:string;tombstone:number}>(
    'SELECT DISTINCT space_id,tombstone FROM sync_envelopes WHERE space_id IN (SELECT value FROM json_each(?))',
    [JSON.stringify(spaces.map(s => s.id))])
  if (collisions.some(c => c.tombstone)) throw new Error('Space deleted on device')
  if (collisions.some(c => !confirmed.includes(c.space_id))) return collisions.map(c => c.space_id)
  await mergeArchive(db,{events,blobs},repair)
  return []
}
