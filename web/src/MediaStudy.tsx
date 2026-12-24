import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Captions, ChevronDown, Search } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { server } from './storage'
import { fileLabel } from './filePrivacy'
import { EmbeddingApproval, request, type SourceDocument } from './api'
import { useLanguage } from './language'
import { remoteSource, clock, subtitles, maxRecordingBytes, type Transcript, type Note } from './media'
import './media.css'

export function MediaImport({space, added, approve}:{
  space: string
  added: (doc:string)=>Promise<void>
  approve: (request:{preview:EmbeddingApproval['preview']; confirm:()=>void})=>void
}) {
  const { t } = useLanguage()
  const [link,setLink] = useState('')
  const short = /^https:\/\/b23\.tv\/[a-zA-Z0-9_-]{1,48}$/.test(link.trim())
  const panel = useRef<HTMLDetailsElement>(null)
  async function prepare(form: FormData) {
    const file = form.get('file') as File
    const captions = form.get('captions') as File
    if (Boolean(file.size)===Boolean(link.trim()) || file.size > maxRecordingBytes || captions.size > 4_000_000)
      throw new Error('Invalid media')
    const cues = subtitles(await captions.text())
    const url=link.trim()
    let address=url
    if (short) {
      if (!form.has('approved')) throw new Error('Not approved')
      if (server) address=await request<string>('/'+space+'/media/resolve','POST',{url,approved:url})
      else {
        const signal = AbortSignal.timeout(5000)
        const response = isTauri()
          ? await (await import('@tauri-apps/plugin-http')).fetch(url,{maxRedirections:0,signal})
          : await fetch(url,{redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal})
        const destination = response.headers.get('location')
        if (!destination || !/^https:\/\/(www\.|m\.)?bilibili\.com\//.test(destination)) throw new Error('Invalid link')
        address = destination
      }
    }
    const info = url ? remoteSource(address) : {name:fileLabel(file.name),source:'local',start:0}
    form.delete('captions')
    form.delete('approved')
    if (!file.size) form.delete('file')
    else form.set('file', file, info.name)
    form.set('media',JSON.stringify({...info,cues}))
  }
  const add = useMutation({
    mutationKey:['media-import',space], networkMode:'always', gcTime:0,
    mutationFn:async (form:FormData) => {
      if (!form.has('media')) await prepare(form)
      return request<SourceDocument>('/'+space+'/media','POST',form)
    },
    onError: (error,form) => {
      if (error instanceof EmbeddingApproval) approve({preview:error.preview, confirm:()=>{
        form.set('embedding_consent', JSON.stringify(error.preview))
        add.mutate(form)
      }})
    },
    onSuccess:async doc => {
      if (!panel.current) return
      panel.current.querySelector('form')!.reset()
      panel.current.open = false
      setLink('')
      await added(doc.id)
    },
  })
  return <details ref={panel} className="media-tools">
    <summary><Captions aria-hidden />{t('音视频与字幕','Audio, video and subtitles')}<ChevronDown aria-hidden /></summary>
    <form onSubmit={e=>{e.preventDefault(); add.mutate(new FormData(e.currentTarget))}}>
      <label>{t('本地音视频','Local recording')}<input name="file" type="file" accept="audio/*,video/*" /></label>
      <label>{t('或视频链接 / BV 号','Or video link / BV ID')}<input value={link} onChange={e=>setLink(e.target.value)} placeholder="YouTube / Bilibili"/></label>
      {short && <label key={link}><input type="checkbox" name="approved" required/>
        {t('允许解析短链接','Allow short link lookup')} {link}</label>}
      <label>{t('字幕文件','Caption file')}<input name="captions" type="file" accept=".vtt,.srt" required /></label>
      <p className="om-muted-note">{t('音视频上限 128 MB，字幕支持 VTT 或 SRT。','Use a recording up to 128 MB and VTT or SRT captions.')}</p>
      <button className="primary">{add.isPending ? t('正在导入字幕…','Importing transcript…') : t('导入字幕','Import transcript')}</button>
      {add.error && !(add.error instanceof EmbeddingApproval) && <p role="alert">{short ? t('浏览器可能阻止短链接，请改用 BV 号。','The browser may block short links. Use a BV ID.') : t('请检查媒体大小、字幕格式和时间顺序后重试。','Check file size, caption format and timestamps.')}</p>}
    </form>
  </details>
}

export function MediaStudy({path,close}:{path:string;close:()=>void}) {
  const { t } = useLanguage()
  const query = useQuery({queryKey:['media',path],queryFn:()=>request<Transcript>(path),gcTime:0,networkMode:'always'})
  return <section aria-label={t('字幕学习','Transcript study')} className="media-study">
    <div className="om-section-header"><h1>{query.data?.name}</h1>
      <button onClick={close}>{t('返回本章','Return to chapter')}</button></div>
    {query.error ? <p role="alert">{t('无法读取字幕。','Unable to read captions.')}</p>
      : query.data && <Player path={path} data={query.data}/>}
  </section>
}

function Player({path,data}:{path:string;data:Transcript}) {
  const {t} = useLanguage()
  const [time,setTime] = useState(data.start)
  const [filter,setFilter] = useState('')
  const searchLabel = t('搜索字幕','Search transcript')
  const [note,setNote] = useState<Note>()
  const [failed,setFailed] = useState(false)
  const [allowed,setAllowed] = useState(false)
  const [entry,setEntry] = useState(data.start)
  const [platform,id,part] = data.source.split(':')
  const youtube = platform==='youtube'
  const host = youtube ? 'https://www.youtube-nocookie.com' : 'https://player.bilibili.com'
  const player = youtube ? host+'/embed/'+id+'?enablejsapi=1&start='+Math.floor(entry)+'&origin='+encodeURIComponent(location.origin)
    : host+'/player.html?bvid='+id+'&p='+part+'&autoplay=0&t='+Math.floor(entry)
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(()=>{
    if (!allowed || !youtube) return
    function listen(e:MessageEvent) {
      if (e.source!==frame.current?.contentWindow || e.origin!==host || typeof e.data!=='string') return
      let payload
      try { payload=JSON.parse(e.data) } catch(error) { if (error instanceof SyntaxError) return; throw error }
      if (payload?.event==='infoDelivery' && Number.isFinite(payload.info?.currentTime)) setTime(payload.info.currentTime)
    }
    window.addEventListener('message',listen)
    return ()=>window.removeEventListener('message',listen)
  },[allowed,youtube,host])
  const video = useRef<HTMLVideoElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const cache = useQueryClient()
  const recording = useQuery({
    queryKey:['recording',path], networkMode:'always',gcTime:0,staleTime:Infinity,
    queryFn:()=>request<Uint8Array<ArrayBuffer>>(path+'/recording'),enabled:!data.limited && data.source==='local',
  })
  useEffect(()=>{
    if (!recording.data) return
    const url=URL.createObjectURL(new Blob([recording.data]))
    video.current!.src=url
    return ()=>URL.revokeObjectURL(url)
  },[recording.data])
  let current: Transcript['cues'][number] | undefined
  for (const cue of data.cues) {
    if (cue.start > time) break
    if (time < cue.end) current = cue
  }
  useEffect(()=>{
    const box=list.current!
    const row=box.querySelector<HTMLElement>('[aria-current=time]')
    if (row && !filter) box.scrollTop=row.offsetTop-(box.clientHeight-row.clientHeight)/2
  },[current?.page,filter])
  function seek(seconds:number) {
    setTime(seconds)
    if (video.current) video.current.currentTime=seconds
    else if (youtube && allowed) frame.current!.contentWindow!.postMessage(JSON.stringify({event:'command',func:'seekTo',args:[seconds,true]}),host)
    else setEntry(seconds)
  }
  const save = useMutation({
    networkMode:'always',mutationFn:(value:Note)=>request<Transcript>(path,'POST',value),
    onSuccess:result=>{cache.setQueryData(['media',path],result);setNote(undefined)},
  })
  return <>
    {data.limited ? <p>{t('部分字幕已排除，整段播放已停用。','Playback is off while captions are excluded.')}</p>
      : data.source!=='local' ? <>
        {allowed ? <iframe title={data.name} ref={frame} src={player} allowFullScreen referrerPolicy="strict-origin"
          onLoad={()=>{if(youtube) frame.current!.contentWindow!.postMessage(JSON.stringify({event:'listening'}),host)}}/>
          : <button onClick={()=>setAllowed(true)}>{t('允许加载','Allow player from')} {host} · {id}</button>}
        {!youtube && <p>{t('选择字幕可在本集内跳转。笔记记录所选字幕的时间。','Select a cue to seek within this part. Notes use the selected cue’s time.')}</p>}
      </> : <video onLoadedMetadata={e=>e.currentTarget.classList.toggle('audio-only',!e.currentTarget.videoWidth)} ref={video} aria-label={data.name} controls playsInline onError={()=>setFailed(true)}
          onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} />}
    {(recording.error || failed) && <p role="alert">{t('无法播放此格式，可继续阅读字幕。','Playback unavailable. The transcript is still readable.')}</p>}
    <label className="media-search">
      <Search aria-hidden />
      <input type="search" aria-label={searchLabel} placeholder={searchLabel}
        value={filter} onChange={e=>setFilter(e.target.value)}/>
    </label>
    <div ref={list} className="media-cues">
      {data.cues.filter(c=>c.text.toLowerCase().includes(filter.trim().toLowerCase())).map(c=>
        <button key={c.page} aria-current={current===c?'time':undefined} onClick={()=>seek(c.start)}>
          <time>{clock(c.start)}</time><span>{c.text}</span></button>)}
    </div>
    <form onSubmit={e=>{e.preventDefault(); if(note) save.mutate({...note,text:note.text.trim()})}}>
      <label>{t('时间笔记','Timestamped note')}<input placeholder={t('记录这一刻的想法','Add a thought at this point')}
        disabled={save.isPending || !current && !note} required maxLength={2000} value={note?.text ?? ''} onChange={e=>{
          const text = e.target.value
          setNote(text ? {time:note?.time ?? time, page:note?.page ?? current!.page, text} : undefined)
        }}/></label>
      <button disabled={save.isPending || !note?.text.trim()}>{t('保存笔记','Save note')} <time>{clock(note?.time ?? time)}</time></button>
    </form>
    {save.error && <p role="alert">{t('请重新选择字幕。','Select a cue again.')}</p>}
    {data.notes.map((n,i)=><button key={i} className="media-note" onClick={()=>seek(n.time)}>
      <time>{clock(n.time)}</time><span>{n.text}</span>
    </button>)}
  </>
}
