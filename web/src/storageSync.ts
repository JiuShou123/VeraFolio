import { isTauri } from '@tauri-apps/api/core'
import { jianguoyunEndpoint, jianguoyunPath } from './jianguoyun'
import { endpointURL, seal, unseal, type Credential } from './providers'
import { decode, digest, encode, readBlob, mergeArchive, type SyncTransportPort } from './syncVault'
import { compactDocuments, mergeSync, type SyncEnvelope } from './syncEngine'
import { transaction } from './storage'
import { setSyncState } from './syncStatus'

type Target = {endpoint:string} & ({kind:'WebDAV'}|{kind:'S3';region:string})
type Access = Target & {account:string; secret:string}
type Saved = Target & {credential:Credential;revision:string}

export class JianguoyunListLimitError extends Error {}

export const nextcloudFolder = /^(https:\/\/[^/?#@]+(?:\/[^/?#]+)*\/remote\.php\/dav\/files\/[^/?#]+)\/VeraFolio$/

const directories = ['segments/', 'blobs/', 'checkpoints/']
const utf8 = new TextEncoder()

async function request(url:URL, method:string, headers:Headers, body?:Uint8Array<ArrayBuffer>) {
  const init = {method,headers,body,signal:AbortSignal.timeout(60000)}
  const response = isTauri()
    ? await (await import('@tauri-apps/plugin-http')).fetch(url,{...init,maxRedirections:0})
    : await fetch(url,{...init,cache:'no-store',credentials:'omit',redirect:'error',
        referrerPolicy:headers.has('X-VeraFolio-Jianguoyun')?'origin':'no-referrer'})
  if (!response.ok && !(method === 'MKCOL' && response.status === 405))
    throw new Error('Storage HTTP '+response.status)
  return response
}

async function listing(response:Response, root:string) {
  const text = await response.text()
  if (/<!DOCTYPE/i.test(text)) throw new Error('Invalid XML')
  const xml = new DOMParser().parseFromString(text,'application/xml')
  if (xml.documentElement.localName !== root || xml.querySelector('parsererror')) throw new Error('Invalid list')
  return xml
}

function store(input:Access) {
  const {endpoint,account,secret} = input
  const base = new URL(endpointURL(endpoint)+'/')
  if (!account || account.includes(':') || !secret) throw new Error('Missing credentials')
  if (input.kind === 'S3') return bucket(base,account,secret,input.region)
  const jianguoyun = base.href === jianguoyunEndpoint+'/'
  const relay = jianguoyun && import.meta.env.DEV && !isTauri() &&
    ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
  const destination = relay ? new URL(jianguoyunPath,location.origin) : base
  const authorization = 'Basic '+btoa(String.fromCharCode(...utf8.encode(account+':'+secret)))
  function send(method:string, path:string, body?:Uint8Array<ArrayBuffer>) {
    const headers = new Headers({authorization})
    if (relay) headers.set('X-VeraFolio-Jianguoyun','1')
    if (method === 'PROPFIND') headers.set('Depth','1')
    return request(new URL(path,destination), method,headers,body)
  }
  async function list(path:string) {
    const response = await send('PROPFIND',path)
    if (response.status !== 207) throw new Error('Invalid WebDAV list')
    const xml = await listing(response,'multistatus')
    const dir = new URL(path,base)
    const result = []
    const links = xml.querySelectorAll('response > href')
    if (jianguoyun) {
      // Jianguoyun can return a partial directory as a successful multistatus.
      if (links.length >= 750) throw new JianguoyunListLimitError('Incomplete WebDAV list')
      if (!links.length || links.length !== xml.querySelectorAll('response').length)
        throw new Error('Invalid WebDAV list')
    }
    for (const link of links) {
      const url = new URL(link.textContent!,dir)
      if (jianguoyun) {
        const status = link.parentElement!.querySelector(':scope > status')?.textContent
        if (url.origin !== base.origin || status && !/^HTTP\/\S+ 2\d\d\b/.test(status))
          throw new Error('Invalid WebDAV response')
        if (url.pathname.startsWith('/VeraFolio/')) url.pathname = '/dav'+url.pathname
        if (url.pathname === dir.pathname.slice(0,-1)) continue
        if (!url.pathname.startsWith(dir.pathname)) throw new Error('Invalid WebDAV path')
      }
      if (url.pathname.startsWith(dir.pathname) && url.pathname !== dir.pathname)
        result.push(decodeURIComponent(url.pathname.slice(dir.pathname.length)))
    }
    return result
  }
  return {send,list}
}

function escapeS3(value:string) {
  return encodeURIComponent(value).replace(/[!'()*]/g,c => '%'+c.charCodeAt(0).toString(16).toUpperCase())
}

function bucket(base:URL, account:string, secret:string, region:string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(account) || !/^[a-z0-9-]+$/.test(region)) throw new Error('Invalid S3 credentials')
  base.pathname = base.pathname.split('/').map(s => escapeS3(decodeURIComponent(s))).join('/')
  async function send(method:string, path:string, body?:Uint8Array<ArrayBuffer>) {
    const url = new URL(path,base)
    const now = new Date().toISOString().replace(/[-:]|\.\d+/g,'')
    const scope = [now.slice(0,8),region,'s3','aws4_request']
    const hash = await digest(body ?? new Uint8Array())
    const fields = 'host;x-amz-content-sha256;x-amz-date'
    const canonical = [method,url.pathname,url.search.slice(1),'host:'+url.host,'x-amz-content-sha256:'+hash,
      'x-amz-date:'+now,'',fields,hash].join('\n')
    const message = ['AWS4-HMAC-SHA256',now,scope.join('/'),await digest(utf8.encode(canonical))].join('\n')
    let key = utf8.encode('AWS4'+secret)
    for (const part of [...scope,message]) {
      const hmac = await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign'])
      key = new Uint8Array(await crypto.subtle.sign('HMAC',hmac,utf8.encode(part)))
    }
    const signature = Array.from(key,b => b.toString(16).padStart(2,'0')).join('')
    const authorization = 'AWS4-HMAC-SHA256 Credential='+account+'/'+scope.join('/')+
      ', SignedHeaders='+fields+', Signature='+signature
    return request(url,method,new Headers({authorization,'x-amz-date':now,'x-amz-content-sha256':hash}),body)
  }
  async function list(prefix:string) {
    const result:string[] = []
    const seen = new Set<string>()
    let token = ''
    for (;;) {
      const page = token ? 'continuation-token='+escapeS3(token)+'&' : ''
      const response = await send('GET','?'+page+'list-type=2&prefix='+escapeS3(prefix))
      const xml = await listing(response,'ListBucketResult')
      for (const item of xml.querySelectorAll('Contents > Key')) {
        const key = item.textContent!
        if (!key.startsWith(prefix)) throw new Error('Invalid S3 key')
        if (key !== prefix) result.push(key.slice(prefix.length))
      }
      const more = xml.querySelector('IsTruncated')?.textContent
      if (more === 'false') return result
      const next = xml.querySelector('NextContinuationToken')?.textContent
      if (more !== 'true' || !next || seen.has(next)) throw new Error('Invalid S3 page')
      seen.add(next)
      token = next
    }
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
  const {account,secret,...target} = input
  target.endpoint = endpointURL(input.endpoint)
  const {send,list} = store(input)
  if (target.kind === 'WebDAV') {
    if (target.endpoint === jianguoyunEndpoint || nextcloudFolder.test(target.endpoint)) await send('MKCOL','')
    for (const path of directories) await send('MKCOL',path)
  }
  const nonce = crypto.randomUUID()
  const path = 'checkpoints/probe-'+nonce
  await send('PUT',path,utf8.encode(nonce))
  try {
    if ((await (await send('GET',path)).text()) !== nonce || !(await list('checkpoints/')).includes('probe-'+nonce))
      throw new Error('Probe mismatch')
  } finally {
    await send('DELETE',path)
  }
  const settings = {...target,revision:nonce}
  const credential = await seal(JSON.stringify(settings),JSON.stringify([account,secret]))
  await transaction('settings','readwrite',s => s.put({...settings,credential},'sync'))
  setSyncState('pending')
}

type Checkpoint = Map<string,string[]>

export const webDavS3Sync: SyncTransportPort<string> = async (db, revision, repair) => {
  const target = await readTarget()
  if (!target || target.revision !== revision) throw new Error('Sync endpoint changed')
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
  const merged = compactDocuments(mergeSync([...local,...received]))
  const deleted = new Set(merged.filter(e =>
    e.entity_kind === 'spaces' && e.op === 'delete').map(e => e.space_id))
  const active = (e:SyncEnvelope) => !deleted.has(e.space_id) || e.entity_kind === 'spaces' && e.op === 'delete'
  const known = new Set([...checkpoint.values()].flat())
  const outgoing = merged.filter(e => active(e) && !known.has(e.event_id))
  const present = new Set(local.map(e => e.event_id))
  const incoming = merged.filter(e => active(e) && !present.has(e.event_id))
  const stored = new Set((await db.select<{hash:string}>('SELECT hash FROM sync_blobs')).map(b => b.hash))
  const remote = new Set(await list('blobs/'))
  const blobs:Record<string,string> = {}
  for (const hash of new Set(incoming.flatMap(e => e.blob_hashes))) {
    if (!stored.has(hash)) blobs[hash] = await encode(await (await send('GET','blobs/'+hash)).blob())
  }
  if (incoming.length) await mergeArchive(db,{events:incoming,blobs},repair)
  for (const hash of new Set(merged.filter(active).flatMap(e => e.blob_hashes))) {
    if (remote.has(hash)) continue
    const bytes = decode(await readBlob(db, hash))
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
