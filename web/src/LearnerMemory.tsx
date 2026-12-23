import { preferenceKey } from './persistence'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request, type Workbench } from './api'
import { useLanguage } from './language'
import { proactiveBrief } from './ledger'
import type { LearnerMemory } from './memory'

const preference = preferenceKey('briefs')

function subscribe(update:()=>void) {
  window.addEventListener(preference,update)
  window.addEventListener('storage',update)
  return () => {
    window.removeEventListener(preference,update)
    window.removeEventListener('storage',update)
  }
}

function useMemory(id:string, editor:boolean) {
  const enabled = useSyncExternalStore(subscribe, () => localStorage.getItem(preference) === 'on')
  const client = useQueryClient()
  const revision = client.getQueryState(['space',id])!.dataUpdatedAt
  const path = '/' + id + '/memory'
  const query = useQuery({
    queryKey:['memory',id,revision], queryFn:() => request<LearnerMemory>(path),
    enabled:editor || enabled, gcTime:0, networkMode:'always', staleTime:Infinity,
  })
  return {enabled, path, client, ...query}
}

export function MemoryEditor({space}:{space:Workbench}) {
  const {t} = useLanguage()
  const {enabled,path,client,data,error} = useMemory(space.id,true)
  const prefix = useId()
  const [clear,setClear] = useState<'space'|'all'>()
  const save = useMutation({
    networkMode:'always', gcTime:0,
    mutationFn:(change:{markdown:string}|{muted:boolean}|'space'|'all') => typeof change === 'string'
      ? request(change === 'all' ? '/memory' : path, 'DELETE',{confirm:true})
      : request(path,'PUT',change),
    onSuccess:async () => {
      setClear(undefined)
      await client.invalidateQueries({queryKey:['memory']})
    },
  })
  if (error) return <p role="alert">{error.message}</p>
  if (!data) return null
  const {profile,traces,facts} = data
  const byId = new Map(traces.map(a => [a.id,a]))
  const recent = facts.slice().reverse()
  const uncertain = recent.find(f=>f.uncertain > 0)
  const focus = uncertain?.attempts.map(id=>byId.get(id)!).find(a=>a.confidence === 'uncertain')
  const surface = {quiz:t('测验','Quiz'), practice:t('变式练习','Practice'), visual:t('识图练习','Visual practice')}
  return <section className="om-panel-card" aria-label={t('学习记忆','Learner memory')}>
    <h2>{t('学习记忆','Learner memory')}</h2>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={enabled} onChange={event => {
        localStorage.setItem(preference,event.target.checked ? 'on':'off')
        window.dispatchEvent(new Event(preference))
      }}/>{t('启用主动督学（此设备）','Enable briefs on this device')}
    </label>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" key={String(data.muted)+save.isError} defaultChecked={data.muted} disabled={save.isPending}
        onChange={e=>save.mutate({muted:e.target.checked})}/>{t('暂停本空间简报','Mute briefs in this space')}
    </label>
    <form className="grid gap-2" onSubmit={e=>{
      e.preventDefault()
      save.mutate({markdown:String(new FormData(e.currentTarget).get('markdown'))})
    }}>
      <label>L3 · LearnerProfile.md
        <textarea name="markdown" key={profile.markdown} defaultValue={profile.markdown} rows={4}
          onChange={()=>save.reset()} disabled={save.isPending}
          className="mt-1 block w-full rounded-lg border border-[var(--border-strong)] p-2"/>
      </label>
      <p className="om-muted-note">{t('档案随空间同步。写入 #scratchpad 可优先使用草稿纸。','Your profile syncs with this space. Add #scratchpad to prefer the scratchpad.')}</p>
      <button disabled={save.isPending}>{t('保存档案','Save profile')}</button>
      {save.isSuccess && typeof save.variables === 'object' && 'markdown' in save.variables &&
        <p role="status">{t('档案已保存','Profile saved')}</p>}
    </form>
    {space.quiz_pending ? <p>{t('交卷后可查看记忆证据。','Evidence is available after submission.')}</p> : <>
      <p>{t(`档案依据 · ${facts.length} 次学习，${traces.length} 次作答`,
        `Profile evidence · ${facts.length} sessions, ${traces.length} attempts`)}</p>
      {uncertain && focus && <a className="min-h-11 content-center text-[var(--accent)] underline" href={'#'+prefix+uncertain.id}
        onClick={e=>{
          e.preventDefault()
          const fact = document.getElementById(prefix+uncertain.id) as HTMLDetailsElement
          fact.open = true
          fact.focus()
          fact.scrollIntoView({block:'nearest'})
        }}>{focus.topic} · {t('最近一次不确定，查看作答','Most recent uncertainty, review attempt')}</a>}
      {recent.map(f=><details key={f.id} id={prefix+f.id} tabIndex={-1}>
        <summary className="min-h-11 cursor-pointer content-center">L2 · {surface[f.surface]} · {f.attempts.length}
          {t(` 题，不确定 ${f.uncertain}，借助提示或解析 ${f.aided}`,
            ` questions, ${f.uncertain} unsure, ${f.aided} aided`)}</summary>
        <p className="om-muted-note">{t('会话','Session')} · {f.session}</p>
        {f.attempts.map(id=>{
          const a = byId.get(id)!
          return <div key={id} className="mt-2 border-l-2 border-[var(--accent)] pl-2">
            <strong>L1 · {a.topic}</strong>
            <p>{a.choice ?? t('未选','No choice')}{a.confidence === 'uncertain' && '?'} · {new Date(a.at).toLocaleString()}</p>
            <p className="om-muted-note">{t('作答','Attempt')} · {id}</p>
          </div>
        })}
      </details>)}
    </>}
    {save.error && <p role="alert">{save.error.message}</p>}
    {clear ? <>
      <p>{clear === 'all' ? t('清除所有空间的记忆与档案？','Clear memory and profiles in all spaces?') :
        t('清除此空间的记忆与档案？','Clear memory and profile in this space?')}
        {t('本机立即清除，其他设备同步后清除。原始作答、已有备份和 WebDAV/S3 历史文件保留。',' Clears locally now and on other devices after sync. Ledger attempts, existing backups and WebDAV/S3 history remain.')}</p>
      <button disabled={save.isPending} onClick={()=>save.mutate(clear)}>{t('确认清除','Confirm clear')}</button>
      <button disabled={save.isPending} onClick={()=>setClear(undefined)}>{t('取消','Cancel')}</button>
    </> : <div className="flex flex-wrap gap-2">
      <button onClick={()=>setClear('space')}>{t('清除此空间记忆','Clear space memory')}</button>
      <button onClick={()=>setClear('all')}>{t('清除全部记忆','Clear all memory')}</button>
    </div>}
  </section>
}

export function Brief({space,hint,pending}:{space:Workbench;hint?:()=>void;pending?:boolean}) {
  const {t} = useLanguage()
  const {data,enabled,error} = useMemory(space.id,false)
  const [dismissed,setDismissed] = useState(false)
  const [elapsed,setElapsed] = useState(0)
  const marker = useRef<HTMLElement>(null)
  const card = space.practice
  const active = enabled && !dismissed && !error && !!data?.evidence && !space.quiz_pending
  const waiting = active && !!card && !card.attempt && !card.sheet && !card.hints.length
  useEffect(()=>{
    if (!waiting) return
    let timer:number
    let visible = false
    function reset() {
      clearTimeout(timer)
      setElapsed(0)
      if (!document.hidden && visible)
        timer = window.setTimeout(()=>setElapsed(180),180000)
    }
    const observer = new IntersectionObserver(([entry])=>{
      visible = entry.isIntersecting
      reset()
    })
    observer.observe(marker.current!.parentElement!)
    document.addEventListener('visibilitychange',reset)
    return ()=>{
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange',reset)
    }
  },[waiting])
  if (!active || !data.evidence || card && !waiting) return null
  const brief = proactiveBrief({...data.evidence,enabled,
    practice:card ? {topic:card.topic,session:card.batch_token,seconds:elapsed} : null})
  const labels = {
    needs_remediation:t('待补','Needs review'), needs_verification:t('待独立验证','Needs an independent retest'),
    drift:t('汇总出处有变','Summary source changed'), due:t('错题闪卡已满一天，待复习','Mistake card due after one day'),
    repeat:t('连续两次答错','Two incorrect attempts in a row'), stall:t('本题已思考 3 分钟','Three minutes on this question'),
    mastered:t('暂时掌握','Provisional mastery'),
  }
  if (!brief) return waiting ? <section aria-hidden ref={marker} /> : null
  const [first,second] = brief.reasons
  const scratch = data.profile.markdown.split(/\s+/).includes('#scratchpad')
  return <section ref={marker} className="om-panel-card" aria-label={t('主动督学简报','Study brief')}>
    <div className="om-section-header">
      <h2>{brief.kind === 'opening' ? t('3 分钟复习','Three-minute review') :
        brief.kind === 'synthesis' ? t('串联考点','Connect topics') : t('换个思路','Try another approach')}</h2>
      <button onClick={()=>setDismissed(true)}>{t('关闭简报','Dismiss brief')}</button>
    </div>
    {brief.kind === 'synthesis' ? <p>{t(`想一个同时用到「${first.topic}」和「${second.topic}」的例子。两者分别起什么作用？`,
      `Find an example that uses both ${first.topic} and ${second.topic}. What does each contribute?`)}</p> :
      <p>{first.topic} · {labels[first.reason]}</p>}
    {card && (scratch ? <a className="underline min-h-11" href="#practice-scratchpad">
      {t('打开草稿纸，写下关键步骤后可选择诊断','Go to the scratchpad for optional step diagnosis')}</a> :
      <button className="self-start" disabled={pending} onClick={hint}>{t('查看第一步提示','Show the first hint')}</button>)}
    <details>
      <summary className="min-h-11 cursor-pointer content-center">{t('查看依据','View evidence')} · {brief.reasons.length}</summary>
      {brief.reasons.map(({topic,reason,ids})=><p key={reason+topic+ids.join()} className="om-muted-note">
        {topic} · {labels[reason]} · {ids.join(' · ')}
      </p>)}
    </details>
  </section>
}
