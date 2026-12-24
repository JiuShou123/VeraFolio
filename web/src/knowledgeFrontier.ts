import type { Workbench } from './api'
import { readPublic } from './sources'

export type Gap = {topic:string; reason:'review'|'unverified'}
export type Paper = {url:string; title:string; published:string; abstract:string}
export type SearchPreview = {provider:string; query:string; token:string}
export type SearchGap = {topic:string; query:string; consent?:SearchPreview}
const endpoint = 'https://export.arxiv.org/api/query'
const previews = new Map<string,{topic:string; preview:SearchPreview}>()

export function gaps(state:Workbench): Gap[] {
  const summary = state.result ? state.result.summary : state.personal_summary
  const result = new Map<string,Gap['reason']>()
  for (const card of state.cards) {
    const topics = card.topics?.length ? card.topics : [state.material_space ? state.chapter : card.topic]
    for (const topic of topics) {
      const levels = [card.topic,topic].flatMap(name=>
        summary && Object.hasOwn(summary.mastery,name) ? [summary.mastery[name]] : [])
      if (levels.includes('conflict_suspended') || levels.includes('provisionally_mastered')) continue
      if (levels.includes('needs_remediation') || levels.includes('needs_verification')) result.set(topic,'review')
      else if (!result.has(topic) && topic.length<=500) result.set(topic,'unverified')
    }
  }
  return Array.from(result,([topic,reason])=>({topic,reason})).sort((a,b)=>a.reason.localeCompare(b.reason))
}

function papers(body:string):Paper[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw new TypeError('Invalid feed')
  const feed = new DOMParser().parseFromString(body,'application/xml').documentElement
  const atom = 'http://www.w3.org/2005/Atom'
  if (feed.namespaceURI!==atom || feed.localName!=='feed') throw new TypeError('Invalid feed')
  const now = Date.now()
  return Array.from(feed.getElementsByTagNameNS(atom,'entry')).slice(0,5).flatMap(entry=>{
    function field(name:string) {
      const value = entry.getElementsByTagNameNS(atom,name)[0]?.textContent?.trim()
      if (!value) throw new TypeError('Invalid entry')
      return value.replace(/\s+/g,' ')
    }
    const id = /^https?:\/\/arxiv\.org\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)$/.exec(field('id'))
    const time = field('published')
    const date = Date.parse(time)
    const title = field('title')
    const abstract = field('summary')
    if (!id || !Number.isFinite(date) || !/(?:Z|[+-]\d\d:\d\d)$/.test(time) || title.length>800 || abstract.length>6000)
      throw new TypeError('Invalid entry')
    if (date<now-1096*86400000 || date>now) return []
    return [{url:'https://arxiv.org/abs/'+id[1],published:new Date(date).toISOString().slice(0,10),title,abstract}]
  })
}

export function searchGap(state:Workbench,{topic,query,consent}:SearchGap) {
  if (state.quiz_pending || !gaps(state).some(row=>row.topic===topic) ||
    typeof query!=='string' || !query.trim() || query.length>120 || /["\\\p{Cc}]/u.test(query))
    throw new TypeError('Invalid search')
  if (!consent) {
    const approval = {topic,preview:{provider:endpoint,query,token:crypto.randomUUID()}}
    previews.set(state.id,approval)
    return {preview:approval.preview}
  }
  const match = previews.get(state.id)
  if (!match || match.topic!==topic || match.preview.token!==consent.token ||
    match.preview.query!==query || consent.query!==query || consent.provider!==endpoint)
    throw new TypeError('Preview the search again')
  previews.delete(state.id)
  const reply = navigator.locks.request('verafolio-arxiv',{ifAvailable:true},async lock=>{
    const key = 'verafolio.arxiv.last'
    const now = Date.now()
    if (!lock || now-Number(localStorage.getItem(key))<3000) throw new Error('Search too soon')
    localStorage.setItem(key,String(now))
    const params = new URLSearchParams({search_query:'all:"'+query+'"',max_results:'5',
      sortBy:'submittedDate',sortOrder:'descending'})
    const xml = await readPublic(endpoint+'?'+params,'application/atom+xml',AbortSignal.timeout(12000))
    return {papers:papers(xml)}
  })
  return {reply}
}
