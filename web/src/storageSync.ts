import { isTauri } from '@tauri-apps/api/core'
import { endpointURL, seal, unseal, type Credential } from './providers'
import { decode, digest, encode, mergeArchive, type SyncTransportPort } from './syncVault'
import { mergeSync, type SyncEnvelope } from './syncEngine'
import { transaction } from './storage'
import { setSyncState } from './syncStatus'

type Target = {endpoint:string; kind:'WebDAV'}
type Access = Target & {account:string; secret:string}
type Saved = Target & {credential:Credential}

const directories = ['segments/', 'blobs/', 'checkpoints/']
const utf8 = new TextEncoder()

async function request(url:URL, method:string, headers:Headers, body?:Uint8Array<ArrayBuffer>) {
  const init = {method,headers,body,signal:AbortSignal.timeout(60000)}
  const response = isTauri()
    ? await (await import('@tauri-apps/plugin-http')).fetch(url,{...init,maxRedirections:0})
    : await fetch(url,{...init,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
  if (!response.ok && !(method === 'MKCOL' && response.status === 405))
    throw new Error('Storage HTTP '+response.status)
  return response
}

function store({endpoint,account,secret}:Access) {
  const base = new URL(endpointURL(endpoint)+'/')
  if (!account || account.includes(':') || !secret) throw new Error('Missing credentials')
  const authorization = 'Basic '+btoa(String.fromCharCode(...utf8.encode(account+':'+secret)))
  function send(method:string, path:string, body?:Uint8Array<ArrayBuffer>) {
    const headers = new Headers({authorization})
    if (method === 'PROPFIND') headers.set('Depth','1')
    return request(new URL(path,base), method,headers,body)
  }
  async function list(path:string) {
    const response = await send('PROPFIND',path)
    const xml = new DOMParser().parseFromString(await response.text(),'application/xml')
    if (response.status !== 207 || xml.documentElement.localName !== 'multistatus') throw new Error('Invalid WebDAV list')
    const dir = new URL(path,base)
    const result = []
    for (const link of xml.getElementsByTagNameNS('DAV:','href')) {
      const url = new URL(link.textContent!,dir)
      if (url.pathname.startsWith(dir.pathname) && url.pathname !== dir.pathname)
        result.push(decodeURIComponent(url.pathname.slice(dir.pathname.length)))
    }
    return result
  }
  return {send,list}
}

export function readTarget() {
  return transaction<Saved>('settings','readonly',s => s.get('sync'))
}

export async function configure(input:Access|null) {
  if (!input) {
    await transaction('settings','readwrite',s => s.delete('sync'))
    setSyncState(null)
    return
  }
  const target = {endpoint:endpointURL(input.endpoint),kind:input.kind}
  const {send,list} = store(input)
  for (const path of directories) await send('MKCOL',path)
  const nonce = crypto.randomUUID()
  const path = 'checkpoints/probe-'+nonce
  await send('PUT',path,utf8.encode(nonce))
  try {
    if ((await (await send('GET',path)).text()) !== nonce || !(await list('checkpoints/')).includes('probe-'+nonce))
      throw new Error('Probe mismatch')
  } finally {
    await send('DELETE',path)
  }
  const credential = await seal(JSON.stringify(target),JSON.stringify([input.account,input.secret]))
  await transaction('settings','readwrite',s => s.put({...target,credential},'sync'))
  setSyncState('pending')
}

type Checkpoint = Map<string,string[]>

export const webDavS3Sync: SyncTransportPort<void> = async (db, _, repair) => {
  const target = await readTarget()
  if (!target) throw new Error('Missing sync endpoint')
  const {credential,...settings} = target
  const [account,secret] = JSON.parse(await unseal(JSON.stringify(settings),credential))
  const {send,list} = store({...settings,account,secret})
  const [{id}] = await db.select<{id:string}>('SELECT id FROM sync_device')
  const key = ['segments',id,settings.endpoint]
  const previous = await transaction<Checkpoint>('settings','readonly',s => s.get(key))
  const checkpoint:Checkpoint = new Map()
  const received:SyncEnvelope[] = []
  for (const name of await list('segments/')) {
    const match = /^[a-f0-9-]{36}\.([a-f0-9]{64})\.json$/.exec(name)
    if (!match) throw new Error('Invalid segment name')
    const cached = previous?.get(name)
    if (cached) {
      checkpoint.set(name,cached)
      continue
    }
    const bytes = await (await send('GET','segments/'+name)).arrayBuffer()
    if (await digest(bytes) !== match[1]) throw new Error('Invalid segment checksum')
    const events:SyncEnvelope[] = JSON.parse(new TextDecoder().decode(bytes))
    for (const event of events) received.push(event)
    checkpoint.set(name,events.map(e => e.event_id))
  }
  const rows = await db.select<{body:string}>('SELECT body FROM sync_envelopes ORDER BY seq')
  const local:SyncEnvelope[] = rows.map(r => JSON.parse(r.body))
  const deleted = new Set(mergeSync([...local,...received]).filter(e =>
    e.entity_kind === 'spaces' && e.op === 'delete').map(e => e.space_id))
  const active = (e:SyncEnvelope) => !deleted.has(e.space_id) || e.entity_kind === 'spaces' && e.op === 'delete'
  const known = new Set([...checkpoint.values()].flat())
  const outgoing = local.filter(e => active(e) && !known.has(e.event_id))
  const incoming = received.filter(active)
  const stored = new Set((await db.select<{hash:string}>('SELECT hash FROM sync_blobs')).map(b => b.hash))
  const remote = new Set(await list('blobs/'))
  const blobs:Record<string,string> = {}
  for (const hash of new Set(incoming.flatMap(e => e.blob_hashes))) {
    if (!stored.has(hash)) blobs[hash] = await encode(await (await send('GET','blobs/'+hash)).blob())
  }
  if (incoming.length) await mergeArchive(db,{events:incoming,blobs},repair)
  for (const hash of new Set(local.filter(active).flatMap(e => e.blob_hashes))) {
    if (remote.has(hash)) continue
    const [row] = await db.select<{data:string}>('SELECT data FROM sync_blobs WHERE hash=?',[hash])
    const bytes = decode(row.data)
    if (await digest(bytes.buffer) !== hash) throw new Error('Invalid local blob')
    await send('PUT','blobs/'+hash,bytes)
  }
  if (outgoing.length) {
    const bytes = utf8.encode(JSON.stringify(outgoing))
    const name = id+'.'+await digest(bytes.buffer)+'.json'
    await send('PUT','segments/'+name,bytes)
    checkpoint.set(name,outgoing.map(e => e.event_id))
  }
  if (outgoing.length || received.length) {
    const manifest = utf8.encode(JSON.stringify({device:id,segments:[...checkpoint.keys()].sort()}))
    await send('PUT','checkpoints/'+id+'.'+await digest(manifest.buffer)+'.json',manifest)
    await transaction('settings','readwrite',s => s.put(checkpoint,key))
  }
  setSyncState('synced')
  return {sent:outgoing.length,received:incoming.length}
}
