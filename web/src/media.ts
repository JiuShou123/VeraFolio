import { fileLabel } from './filePrivacy.ts'

export const maxRecordingBytes = 128 * 1024**2
export type Cue = { start:number; end:number; text:string }
export type Note = { time:number; page:number; text:string }
export type Track = { source:string; start:number; times:number[][] }
export type Transcript = { name:string; cues:(Cue & {page:number})[]; notes:Note[]; source:string; start:number; limited:boolean }

export function clock(seconds:number) {
  return [Math.floor(seconds/3600), Math.floor(seconds/60)%60, Math.floor(seconds)%60]
    .map(n=>String(n).padStart(2,'0')).join(':')
}

export function subtitles(raw:string) {
  function time(stamp:string) {
    if (!/^(?:\d{2}:)?[0-5]\d:[0-5]\d[.,]\d{3}$/.test(stamp)) throw new Error('Invalid timestamp')
    return stamp.replace(',','.').split(':').reduce((s,n)=>s*60+Number(n),0)
  }
  const cues:Cue[] = []
  for (const block of raw.trim().replaceAll('\r','').split(/\n[ \t]*\n+/)) {
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(block)) continue
    const lines = block.split('\n')
    if (!lines[0].includes('-->')) lines.shift()
    const [from, arrow, to] = lines.shift()!.trim().split(/\s+/)
    const start = time(from)
    const end = time(to)
    const text = lines.join('\n')
      .replace(/<\/?(?:b|i|u|font|c|v|lang|ruby|rt)(?:[. \t][^>\r\n]*)?>|<(?:\d\d:)?\d\d:\d\d\.\d{3}>/gi,'')
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&').trim()
    if (arrow !== '-->' || start >= end || (cues.length && start < cues.at(-1)!.start)
        || !text || text.length > 2000 || text.includes('\0')) throw new Error('Invalid caption')
    cues.push({start,end,text})
  }
  if (!cues.length || cues.length > 10000) throw new Error('Invalid transcript')
  return cues
}

export function validTrack(track:Track, count:number) {
  return Object.keys(track).length === 3 && typeof track.source === 'string' &&
    /^(local|youtube:[\w-]{11}|bili:BV[A-Za-z0-9]{10}:[1-9]\d{0,3})$/.test(track.source)
    && Number.isFinite(track.start) && track.start >= 0 && track.start < 360000 &&
    Array.isArray(track.times) && track.times.length === count && count > 0 && count <= 10000 &&
    track.times.every((pair,i) => Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)
      && pair[0] >= (i ? track.times[i-1][0] : 0) && pair[0] < pair[1] && pair[1] <= 360000)
}

export function mediaUpload(body:FormData) {
  const file = body.get('file')
  const {name:original,source,start,cues} = JSON.parse(String(body.get('media'))) as {name:string;source:string;start:number;cues:Cue[]}
  const name = source === 'local' ? fileLabel(original) : original
  const track = {source,start,times:cues.map(c=>[c.start,c.end])}
  if (!validTrack(track,cues.length) || !name.trim() || name.length > 255 || /[\x00-\x1f\x7f]/.test(name) ||
      (source === 'local' ? !(file instanceof File) || !file.size || file.size > maxRecordingBytes : file !== null))
    throw new Error('Invalid media')
  const consent = body.get('embedding_consent')
  const approval = {embedding_consent:consent === null ? undefined : JSON.parse(String(consent))}
  return { name,track,approval,file:file as File|null,units:cues.map(({text,start}) => {
    if (!text.trim() || text.length > 2000 || text.includes('\0')) throw new Error('Invalid caption')
    return {label:clock(start),text,figures:[]}
  }) }
}

export function remoteSource(value:string) {
  if (/^BV[A-Za-z0-9]{10}$/.test(value)) return {name:value,source:'bili:'+value+':1',start:0}
  const url=new URL(value)
  const host=url.hostname
  if (url.protocol!=='https:' || url.username || url.password || url.port) throw new Error('Invalid link')
  const key=url.searchParams.get('t') ?? url.searchParams.get('start') ?? '0'
  const parts=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(key)
  if (!key || !parts) throw new Error('Invalid time')
  const start=Number(parts[1]??0)*3600+Number(parts[2]??0)*60+Number(parts[3]??0)
  if (start>=360000) throw new Error('Invalid time')
  const video=url.pathname.split('/').filter(Boolean)
  if (['www.bilibili.com','m.bilibili.com','bilibili.com'].includes(host) && video[0]==='video' && /^BV[A-Za-z0-9]{10}$/.test(video[1])) {
    const page=url.searchParams.get('p') ?? '1'
    if (/^[1-9]\d{0,3}$/.test(page)) return {name:video[1],source:'bili:'+video[1]+':'+page,start}
  }
  const id=host==='youtu.be' ? video[0] : ['www.youtube.com','m.youtube.com','youtube.com'].includes(host) ?
    video[0]==='watch' ? url.searchParams.get('v') : ['shorts','embed','live'].includes(video[0]) ? video[1] : null : null
  if (id && /^[\w-]{11}$/.test(id)) return {name:'YouTube · '+id,source:'youtube:'+id,start}
  throw new Error('Invalid video')
}
