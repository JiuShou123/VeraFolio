import type { Workspace } from './localVault'
import type { LocalVaultPort } from './sqlite'
import { indexDocument, purgeSlots, purgeDocument } from './retrieval'
import { revoke } from './providers'
import { forgetFolder } from './folders'
import { tables, start, tick, mergeSync, project, type SyncEnvelope } from './syncEngine'
import { changed } from './syncStatus'

type Writes = Record<string, Record<string, string | null>>
type Edit = { id: string; subject: string; chapter: string; session: string; writes: Writes; replace?: boolean }
type Blobs = Record<string, string>
type Clock = SyncEnvelope['hlc']
export type Archive = { events: SyncEnvelope[]; blobs: Blobs }

export async function installSync(db: LocalVaultPort) {
  await db.execute('CREATE TABLE IF NOT EXISTS sync_device (id TEXT PRIMARY KEY, hlc TEXT NOT NULL)')
  await db.execute("INSERT INTO sync_device SELECT ?, '[0,0]' WHERE NOT EXISTS(SELECT * FROM sync_device)", [crypto.randomUUID()])
  await db.execute(`CREATE TABLE IF NOT EXISTS sync_envelopes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT UNIQUE NOT NULL, space_id TEXT NOT NULL,
    tombstone INTEGER NOT NULL, body TEXT NOT NULL)`)
  await db.execute('CREATE INDEX IF NOT EXISTS sync_scope ON sync_envelopes(space_id)')
  await db.execute('CREATE TABLE IF NOT EXISTS sync_blobs (hash TEXT PRIMARY KEY, data TEXT NOT NULL)')
  await db.execute('CREATE TABLE IF NOT EXISTS sync_cursor (endpoint TEXT PRIMARY KEY, cursor INTEGER NOT NULL, seq INTEGER NOT NULL)')
  await db.execute('CREATE TABLE IF NOT EXISTS sync_commit (data TEXT NOT NULL)')
  await db.execute('DROP TRIGGER IF EXISTS apply_writes')
  await db.execute('DROP TRIGGER IF EXISTS commit_sync')
  // SQLx may route separate statements to different connections. The trigger commits the whole batch.
  await db.execute(`CREATE TRIGGER commit_sync AFTER INSERT ON sync_commit BEGIN
    UPDATE sync_device SET hlc=json_extract(NEW.data,'$.hlc');
    DELETE FROM sync_envelopes WHERE event_id IN (SELECT value FROM json_each(NEW.data,'$.forgotten'));
    DELETE FROM memory WHERE space_id IN
      (SELECT value->>'space_id' FROM json_each(NEW.data,'$.events') WHERE value->>'entity_kind'='memory' AND value->>'op'='delete');
    INSERT INTO sync_envelopes(event_id, space_id, tombstone, body)
      SELECT value->>'event_id', value->>'space_id', value->>'entity_kind'='spaces' AND value->>'op'='delete', value
      FROM json_each(NEW.data,'$.events');
    INSERT OR IGNORE INTO sync_blobs SELECT key, value FROM json_each(NEW.data,'$.blobs');
    INSERT INTO spaces(id,subject,chapter,session)
      SELECT value->>'id',value->>'subject',value->>'chapter',value->>'session'
      FROM json_each(NEW.data,'$.edits') WHERE true
      ON CONFLICT(id) DO UPDATE SET session=excluded.session;
    ${[...tables,'figures'].map(table => `
      DELETE FROM ${table} WHERE space_id IN
        (SELECT value->>'id' FROM json_each(NEW.data,'$.edits') WHERE value->>'replace');
      DELETE FROM ${table} WHERE (space_id,id) IN
        (SELECT e.value->>'id', w.key FROM json_each(NEW.data,'$.edits') e,
          json_each(e.value, '$.writes.${table}') w WHERE w.value IS NULL);
      INSERT INTO ${table} (space_id,id,body)
        SELECT e.value->>'id', w.key, w.value FROM json_each(NEW.data,'$.edits') e,
          json_each(e.value, '$.writes.${table}') w WHERE w.value IS NOT NULL
        ON CONFLICT(space_id,id) DO UPDATE SET body=excluded.body;`).join('')}
    DELETE FROM spaces WHERE id IN (SELECT space_id FROM sync_envelopes WHERE tombstone);
    DELETE FROM sync_envelopes WHERE NOT tombstone AND space_id IN (SELECT space_id FROM sync_envelopes WHERE tombstone);
    DELETE FROM sync_blobs WHERE json_extract(NEW.data,'$.purge') AND hash NOT IN
      (SELECT value FROM sync_envelopes,json_each(body,'$.blob_hashes'));
    INSERT OR REPLACE INTO sync_cursor SELECT value->>'endpoint', value->>'cursor',
      (SELECT MAX(seq) FROM sync_envelopes) FROM json_each(NEW.data,'$.cursors');
    DELETE FROM sync_commit WHERE rowid=NEW.rowid;
  END`)
}

async function write(db: LocalVaultPort, batch: Archive, hlc: Clock, edits: Edit[], cursors: object[] = [], forgotten:string[] = []) {
  const purge = batch.events.some(e => e.entity_kind === 'spaces' && e.op === 'delete')
  await db.execute('INSERT INTO sync_commit VALUES(?)', [JSON.stringify({ ...batch, hlc, edits, purge, cursors, forgotten })])
  if (batch.events.length) changed()
}

export async function digest(bytes: BufferSource) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

export async function encode(file: Blob) {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  return url.slice(url.indexOf(',') + 1)
}

export async function snapshot(db: LocalVaultPort): Promise<Archive> {
  const rows = await db.select<{ body: string }>('SELECT body FROM sync_envelopes ORDER BY seq')
  const blobs = await db.select<{ hash: string; data: string }>('SELECT hash,data FROM sync_blobs')
  return { events: rows.map(r => JSON.parse(r.body)), blobs: Object.fromEntries(blobs.map(b => [b.hash,b.data])) }
}

type Change = Pick<SyncEnvelope, 'entity_kind' | 'entity_id' | 'payload' | 'blob_hashes'>

function facts(space: Workspace) {
  const result = new Map<string, Change>()
  function put(entity_kind: Change['entity_kind'], entity_id: string, payload: object, blob_hashes: string[] = []) {
    result.set(entity_kind + ':' + entity_id, {entity_kind, entity_id, payload: {...payload}, blob_hashes})
  }
  const { id, subject, chapter } = space
  put('spaces', id, {subject, chapter})
  const base = start({[subject]:[chapter]})
  for (const key of Object.keys(base) as (keyof typeof base)[]) {
    const value = space.session[key]
    if (JSON.stringify(value) !== JSON.stringify(base[key])) put('session', key, {value})
  }
  for (const { excluded_pages, ...doc } of space.documents) {
    put('documents', doc.id, doc, doc.source_hash ? [doc.source_hash] : [])
    for (const page of excluded_pages) put('excluded_pages', doc.id + ':' + page, {document_id:doc.id, page})
  }
  for (const { point: _, ...unit } of space.units) put('units', unit.id, unit, unit.figure_hashes)
  for (const { id, batches, corrections } of space.disputes) {
    if (corrections.length) put('disputes', id, {id, corrections})
    for (const batch of batches) put('disputes', id + ':' + batch, {id, batch})
  }
  for (const table of tables) {
    if (table === 'documents' || table === 'units' || table === 'disputes') continue
    for (const row of space[table]) put(table, row.id, row)
  }
  return result
}

type Source = { documentId: string; file: File }

export function editSpace(db: LocalVaultPort, space: Workspace, create = false, current?: {id:string;hlc:string}) {
  const { id, subject, chapter } = space
  const initial = create ? new Map<string, Change>() : structuredClone(facts(space))
  const prior = new Map(tables.map(table => [table, new Map<string,string>(
    create ? [] : space[table].map(row => [row.id, JSON.stringify(row)] as const))]))

  async function commit(figures: Writes[string] = {}, source?: Source, remove = false) {
    const device = current ?? (await db.select<{id:string;hlc:string}>('SELECT * FROM sync_device'))[0]
    let hlc: Clock = JSON.parse(device.hlc)
    const events: SyncEnvelope[] = []
    const blobs: Blobs = {}
    const edits: Edit[] = []
    function emit(change: Change, op: SyncEnvelope['op']) {
      hlc = tick(Date.now(), hlc)
      events.push({ event_id:crypto.randomUUID(), space_id:id, hlc, device_id:device.id, ...change, op })
    }
    if (remove) {
      emit({entity_kind:'spaces',entity_id:id,payload:{},blob_hashes:[]}, 'delete')
    } else {
      if (source) {
        const hash = await digest(await source.file.arrayBuffer())
        blobs[hash] = await encode(source.file)
        const doc = space.documents.find(d => d.id === source.documentId)!
        doc.source_hash = hash
        doc.source_mime = source.file.type
      }
      for (const [hash,url] of Object.entries(figures)) {
        if (url === null) continue
        const [header,data] = url.split(',')
        blobs[hash] = data
        emit({entity_kind:'figures',entity_id:hash,payload:{mime:header.slice(5,-7)},blob_hashes:[hash]}, 'put')
      }
      for (const [key, change] of facts(space)) {
        if (JSON.stringify(change) !== JSON.stringify(initial.get(key))) emit(change, 'put')
        initial.delete(key)
      }
      for (const {entity_kind,entity_id} of initial.values()) emit({entity_kind,entity_id,payload:{},blob_hashes:[]}, 'delete')
      const writes: Writes = {figures}
      for (const table of tables) {
        const changes: Writes[string] = {}
        const before = prior.get(table)!
        for (const row of space[table]) {
          const value = JSON.stringify(row)
          if (value !== before.get(row.id)) changes[row.id] = value
          before.delete(row.id)
        }
        for (const key of before.keys()) changes[key] = null
        if (Object.keys(changes).length) writes[table] = changes
      }
      edits.push({id,subject,chapter,session:JSON.stringify(space.session),writes})
    }
    await write(db, {events,blobs}, hlc, edits)
  }
  return {space, commit}
}

export function decode(base64: string) {
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0))
}

type Repair = (space: Workspace, revision: string) => void
type Cursor = {endpoint: string; cursor: number}

export async function mergeArchive(db: LocalVaultPort, incoming: Archive, repair: Repair, cursor?: Cursor) {
  const { events, blobs } = incoming
  const hashes = new Set(events.flatMap(e => e.blob_hashes))
  for (const [hash,base64] of Object.entries(blobs)) {
    if (!hashes.has(hash) || await digest(decode(base64).buffer) !== hash) throw new Error('SHA-256 mismatch')
  }
  const stored = await db.select<{ hash: string }>('SELECT hash FROM sync_blobs')
  const present = new Set(stored.map(b => b.hash))
  for (const hash of hashes) if (!present.has(hash) && !Object.hasOwn(blobs,hash)) throw new Error('Missing blob')

  const [device] = await db.select<{hlc:string}>('SELECT hlc FROM sync_device')
  let hlc: Clock = JSON.parse(device.hlc)
  const changes: SyncEnvelope[] = []
  const edits: Edit[] = []
  const deleted: string[] = []
  const forgotten:string[] = []
  const pending = mergeSync(events)
  for (const id of new Set(pending.map(e => e.space_id))) {
    const rows = await db.select<{body:string}>('SELECT body FROM sync_envelopes WHERE space_id=?',[id])
    const local: SyncEnvelope[] = rows.map(r => JSON.parse(r.body))
    const known = new Set(local.map(e => e.event_id))
    const union = mergeSync([...local,...pending.filter(e => e.space_id === id)])
    const added = union.filter(e => !known.has(e.event_id))
    if (!added.length) continue
    if (added.some(e => e.entity_kind === 'memory' && e.op === 'delete')) {
      const retained = new Set(union.map(e => e.event_id))
      for (const e of local) if (!retained.has(e.event_id)) forgotten.push(e.event_id)
    }
    const remote = added.at(-1)!.hlc
    if (remote[0] > hlc[0] || (remote[0] === hlc[0] && remote[1] > hlc[1])) hlc = remote
    const space = project(union)
    if (!space) {
      changes.push(...added.filter(e => e.entity_kind === 'spaces' && e.op === 'delete'))
      deleted.push(id)
      continue
    }
    changes.push(...added)
    repair(space, union.at(-1)!.event_id)
    const [previous] = await db.select<{session:string}>('SELECT session FROM spaces WHERE id=?',[id])
    if (previous) {
      space.session.index = JSON.parse(previous.session).index
      const old = await db.select<{body:string}>('SELECT body FROM units WHERE space_id=?',[id])
      const units: Workspace['units'] = old.map(r => JSON.parse(r.body))
      const fresh = new Map(space.units.map(u => [u.id,u]))
      const stale = units.filter(u => fresh.get(u.id)?.text !== u.text)
      for (const doc of new Set(stale.map(u => u.document_id))) await purgeDocument({...space,units:stale},doc)
      for (const u of units) {
        const next = fresh.get(u.id)
        if (next?.text === u.text) next.point = u.point
      }
    }
    if (!space.session.index || (space.session.index.active.provider === 'local' &&
        space.session.index.active.backend === 'sqlite')) {
      for (const doc of space.documents) await indexDocument(db,space,{},doc.id)
    }
    const figures: Writes[string] = {}
    const mime = new Map(union.filter(e => e.entity_kind === 'figures').map(e => [e.entity_id,e.payload.mime]))
    for (const hash of new Set(space.units.flatMap(u => u.figure_hashes))) {
      const data = blobs[hash] ?? (await db.select<{data:string}>('SELECT data FROM sync_blobs WHERE hash=?',[hash]))[0].data
      if (!mime.has(hash)) throw new Error('Missing image type')
      figures[hash] = 'data:' + mime.get(hash) + ';base64,' + data
    }
    const writes: Writes = {figures}
    for (const table of tables) writes[table] = Object.fromEntries(space[table].map(row => [row.id,JSON.stringify(row)]))
    edits.push({id,subject:space.subject,chapter:space.chapter,session:JSON.stringify(space.session),writes,replace:true})
  }
  for (const id of deleted) {
    await purgeSlots(db,id,true)
    await forgetFolder(id)
  }
  const needed = new Set(changes.flatMap(e => e.blob_hashes))
  const additions = Object.fromEntries(Object.entries(blobs).filter(([key]) => needed.has(key)))
  await write(db,{events:changes,blobs:additions},hlc,edits,cursor ? [cursor] : [],forgotten)
  for (const id of deleted) revoke(id)
}

export async function clearMemory(db:LocalVaultPort, space?:string) {
  const [device] = await db.select<{id:string;hlc:string}>('SELECT * FROM sync_device')
  let hlc:Clock = JSON.parse(device.hlc)
  const ids = await db.select<{id:string}>(space === undefined ? 'SELECT id FROM spaces' : 'SELECT id FROM spaces WHERE id=?',
    space === undefined ? [] : [space])
  if (space !== undefined && !ids.length) throw new Error('学习空间不存在')
  const events = ids.map(({id}):SyncEnvelope => ({
    event_id:crypto.randomUUID(), space_id:id, hlc:hlc = tick(Date.now(),hlc), device_id:device.id,
    entity_kind:'memory', entity_id:'*', op:'delete', payload:{}, blob_hashes:[],
  }))
  const old = await db.select<{event_id:string}>(`SELECT event_id FROM sync_envelopes
    WHERE space_id IN (SELECT value->>'id' FROM json_each(?)) AND body->>'entity_kind'='memory'`,[JSON.stringify(ids)])
  await write(db,{events,blobs:{}},hlc,[],[],old.map(e=>e.event_id))
}

export type Hub = {endpoint:string; token:string}
type Delta = {cursor:number; events:SyncEnvelope[]}

export type SyncTransportPort<Config> = (db: LocalVaultPort, config:Config, repair: Repair) =>
  Promise<{sent:number;received:number}>

export const fastApiSync: SyncTransportPort<Hub> = async (db, {endpoint,token}, repair) => {
  const base = endpoint + '/api/sync/'
  async function request(path:string, method:string, body?: BodyInit) {
    const headers = new Headers()
    if (token) headers.set('Authorization','Bearer ' + token)
    if (method === 'POST') headers.set('Content-Type','application/json')
    const response = await fetch(base + path, {method,headers,body,redirect:'error',credentials:'omit',
      cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)})
    if (!response.ok) throw new Error('Sync HTTP ' + response.status)
    return response
  }

  const [checkpoint] = await db.select<{cursor:number;seq:number}>('SELECT * FROM sync_cursor WHERE endpoint=?',[endpoint])
  const rows = await db.select<{body:string}>('SELECT body FROM sync_envelopes WHERE seq>? ORDER BY seq',[checkpoint?.seq ?? 0])
  const local: SyncEnvelope[] = rows.map(row => JSON.parse(row.body))
  const pull = await request('pull','POST',JSON.stringify({
    cursor:checkpoint?.cursor ?? 0, pending:local.map(e => e.event_id), hashes:[...new Set(local.flatMap(e => e.blob_hashes))],
  }))
  const result: Delta & {missing:string[];missing_blobs:string[]} = await pull.json()
  const deleted = new Set(result.events.filter(e => e.entity_kind === 'spaces' && e.op === 'delete').map(e => e.space_id))
  const missing = new Set(result.missing)
  const outgoing = mergeSync([...local,...result.events]).filter(e => missing.has(e.event_id) && !deleted.has(e.space_id))
  const hashes = new Set(outgoing.flatMap(e => e.blob_hashes))
  for (const hash of result.missing_blobs) {
    if (!hashes.has(hash)) continue
    const [row] = await db.select<{data:string}>('SELECT data FROM sync_blobs WHERE hash=?',[hash])
    await request('blobs/'+hash,'PUT',decode(row.data))
  }
  let {cursor,events} = result
  if (outgoing.length) {
    const response = await request('push','POST',JSON.stringify({cursor,events:outgoing}))
    const pushed: Delta = await response.json()
    events = events.concat(pushed.events)
    cursor = pushed.cursor
  }
  if (!Number.isSafeInteger(cursor) || cursor < (checkpoint?.cursor ?? 0)) throw new Error('Invalid sync cursor')
  for (const event of [...local,...events]) {
    if (event.entity_kind === 'spaces' && event.op === 'delete') deleted.add(event.space_id)
  }
  const incoming = mergeSync(events).filter(e => !deleted.has(e.space_id) ||
    (e.entity_kind === 'spaces' && e.op === 'delete'))
  const present = new Set((await db.select<{hash:string}>('SELECT hash FROM sync_blobs')).map(b => b.hash))
  const blobs: Blobs = {}
  for (const hash of new Set(incoming.flatMap(e => e.blob_hashes))) {
    if (!present.has(hash)) blobs[hash] = await encode(await (await request('blobs/'+hash,'GET')).blob())
  }
  await mergeArchive(db,{events:incoming,blobs},repair,{endpoint,cursor})
  return {sent:outgoing.length,received:incoming.length}
}
