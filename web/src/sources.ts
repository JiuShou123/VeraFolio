import type { DefaultTreeAdapterTypes } from 'parse5'
import type { LocalVaultPort } from './sqlite'
import { digest } from './syncVault'

export class PublicSourceError extends Error {
  constructor() { super('无法完整读取公开来源，请核对地址、路径和内容。') }
}

type Entry = { id: string; hash: string; git?: string }
export type LinkedSource = {
  id: string; url: string; count: number; due: string; pending_index_rebuild: boolean; failed: boolean
}
export type LocalLink = LinkedSource & { manifest: Record<string, Entry | null> }
export type Snapshot = { link: LocalLink; files: { name: string; text: string; hash: string; git?: string }[] }

function path(value: string) {
  const name = decodeURIComponent(value)
  if (!name || name.length > 255 || /[:\\%?#\p{Cc}]/u.test(name) ||
    name.split('/').some(part => ['', '.', '..'].includes(part))) throw new PublicSourceError()
  return name
}

export function destination(url: string) {
  if (typeof url !== 'string') return
  const match = /^https:\/\/([A-Za-z0-9.-]+\.[A-Za-z]{2,})(?:\/([^\s?#\\]*))?$/.exec(url)
  if (!match || url.length > 500 || /(?:^|\.)(localhost|local|internal)$/i.test(match[1])) return
  try {
    if (match[2]) path(match[2].replace(/\/$/, ''))
    const site = new URL(url)
    if (site.hostname !== 'github.com') return site.origin
    if (/^\/[\w-]+\/[\w.-]+\/?$/.test(site.pathname)) return 'https://api.github.com'
  } catch (error) {
    if (error instanceof URIError || error instanceof TypeError || error instanceof PublicSourceError) return
    throw error
  }
}

export async function readPublic(url: string, accept: string, signal: AbortSignal) {
  const response = await fetch(url, {
    headers:{Accept:accept}, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', signal,
  })
  if (response.status !== 200 || !response.body) throw new PublicSourceError()
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', {fatal:true})
  let size = 0
  let text = ''
  for (;;) {
    const {value,done} = await reader.read()
    if (done) return text + decoder.decode()
    size += value.length
    if (size > 2_000_000) {
      await reader.cancel()
      throw new PublicSourceError()
    }
    text += decoder.decode(value, {stream:true})
  }
}

async function capture(link: LocalLink, check:()=>Promise<void>): Promise<Snapshot> {
  const signal = AbortSignal.timeout(45000)
  const files: Snapshot['files'] = []
  async function fetchSource(url:string, accept:string) {
    await check()
    return readPublic(url,accept,signal)
  }
  async function add(name: string, text: string, git?: string) {
    if (!text.trim() || files.some(row => row.name === name)) throw new PublicSourceError()
    files.push({name,text,git,hash:await digest(new TextEncoder().encode(text))})
  }
  const site = new URL(link.url)
  if (site.hostname === 'github.com') {
    const api = 'https://api.github.com/repos' + site.pathname.replace(/\/$/, '') + '/git/'
    const data = JSON.parse(await fetchSource(api + 'trees/HEAD?recursive=1', 'application/vnd.github+json'))
    if (data.truncated !== false || !Array.isArray(data.tree)) throw new PublicSourceError()
    for (const item of data.tree) {
      if (typeof item.type !== 'string' || typeof item.path !== 'string') throw new PublicSourceError()
      if (item.type !== 'blob' || !/\.(md|mdx|markdown)$/i.test(item.path)) continue
      const name = path(item.path)
      const prior = Object.hasOwn(link.manifest,name) ? link.manifest[name] : undefined
      if (prior === null) continue
      if (files.some(f=>f.name===name) || files.length >= 40 || typeof item.sha !== 'string' || !/^[a-f0-9]{40}$/.test(item.sha))
        throw new PublicSourceError()
      if (!link.pending_index_rebuild && prior && prior.git === item.sha) files.push({name, text:'', hash:prior.hash, git:item.sha})
      else await add(name, await fetchSource(api + 'blobs/' + item.sha,'application/vnd.github.raw+json'),item.sha)
    }
  } else {
    const {parseFragment} = await import('parse5')
    const prefix = new URL('.', site).href
    const pages = new Set([site.href])
    for (const address of pages) {
      const fragments: string[] = []
      const nodes: DefaultTreeAdapterTypes.ChildNode[] =
        parseFragment(await fetchSource(address, 'text/html')).childNodes.reverse()
      while (nodes.length) {
        const node = nodes.pop()!
        if ('value' in node && node.value.trim()) fragments.push(node.value.trim())
        if (!('tagName' in node) || ['script','style','noscript','template','svg'].includes(node.tagName)) continue
        for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i])
        if (node.tagName !== 'a') continue
        const href = node.attrs.find(a => a.name === 'href')?.value
        if (!href) continue
        const target = new URL(href.split('#')[0],address)
        if (!target.href.startsWith(prefix) || target.search || !/\/[^/.]+$|\/$|\.(?:html?|md)$/i.test(target.pathname)) continue
        if (!destination(target.href)) throw new PublicSourceError()
        pages.add(target.href)
        if (pages.size > 40) throw new PublicSourceError()
      }
      const url = new URL(address)
      await add(path(url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '')),fragments.join('\n'))
    }
  }
  return {link, files}
}

type Stored = {id:string; url:string; manifest:string; due:string; pending_index_rebuild:number; failed:number}
export type Scheduled = {space_id:string; id:string; url:string}
export type SourceApproval = {url:string; approved:string; scheduled?:string}

export async function links(db:LocalVaultPort,space:string) {
  const rows = await db.select<Stored>('SELECT * FROM linked_sources WHERE space_id=? ORDER BY url',[space])
  const documents = new Set((await db.select<{id:string}>('SELECT id FROM documents WHERE space_id=?',[space])).map(row=>row.id))
  return rows.map(({id,url,manifest,due,pending_index_rebuild,failed}):LocalLink=>{
    const entries:LocalLink['manifest'] = JSON.parse(manifest)
    let count = 0
    for (const [name,entry] of Object.entries(entries)) {
      if (entry && documents.has(entry.id)) count++
      else entries[name] = null
    }
    return { id,url,manifest:entries,count,due,
      pending_index_rebuild:!!pending_index_rebuild, failed:!!failed }
  })
}

export async function download(link:LocalLink,check:()=>Promise<void>) {
  try {
    return await capture(link,check)
  } catch (error) {
    if (error instanceof URIError || error instanceof TypeError || error instanceof SyntaxError ||
      error instanceof DOMException) throw new PublicSourceError()
    throw error
  }
}
