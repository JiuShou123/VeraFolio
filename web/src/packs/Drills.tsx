import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronDown, FolderInput, FolderOpen } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { request, type Workbench } from '../api'
import { fileLabel } from '../filePrivacy'
import { useLanguage } from '../language'
import { InkLayer } from '../Ink'
import { Tutor } from '../Tutor'
import { digest } from '../study'
import { server } from '../storage'
import { importBank, type BankItem } from './examBank'
import type { Drill, View } from './domain'

export function Bank({space, view, coverage}: {space:Workbench; view:View; coverage:ReactNode}) {
  const { t } = useLanguage()
  // shortcut: bank files stay open only for this session, persist handles when all clients support reauthorization.
  const [progress, update] = useState('')
  const opened = useMutation({networkMode:'always', gcTime:0, mutationFn:async (files:Map<string,File>) => ({
    files, ...await importBank(files,(count,total) => update(count + ' / ' + total)),
  })})
  const bank = opened.data
  return <>
    {coverage && (bank ? <details className="vf-bank">
      <summary>{t('考点覆盖与教材约定','Coverage and conventions')}<ChevronDown aria-hidden /></summary>
      {coverage}
    </details> : coverage)}
    <div className="vf-bank-actions">
      <details className="vf-bank" key={opened.submittedAt}>
        <summary><FolderOpen aria-hidden />{bank
          ? t('更换本机题库', 'Change local bank') : t('打开本机题库', 'Open local bank')}<ChevronDown aria-hidden /></summary>
        {server ? <p>{t('在本地独立模式打开题库。','Open banks in standalone mode.')}</p> : <>
          <p className="om-muted-note">{t('题库仅在本机读取。选择含 _assets 的根目录可显示插图，重选原目录可恢复已提交的作答和批注。', 'Files stay local. Include _assets for figures. Reopen the same folder to restore submitted answers and notes.')}</p>
          <label className="vf-pack-file"><FolderInput aria-hidden />Obsidian-v2 / DeepTutor-v2
            <input type="file" className="sr-only" {...{webkitdirectory:''}} disabled={opened.isPending}
              onChange={e => {
                const files = Array.from(e.target.files!)
                if (files.length) opened.mutate(new Map(files.map(f => [f.webkitRelativePath, f])))
                e.target.value = ''
              }} />
          </label>
        </>}
      </details>
      {bank && <button onClick={opened.reset}>{t('关闭题库','Close bank')}</button>}
    </div>
    {bank && bank.skipped.length > 0 && <details>
      <summary>{t(`跳过 ${bank.skipped.length} 张无效题卡`,`Skipped ${bank.skipped.length} invalid cards`)}</summary>
      {bank.skipped.map(path => <p key={path}>{fileLabel(path)}</p>)}
    </details>}
    {opened.isPending ? <p role="status">{t('正在读取题卡…','Reading cards…')} {progress}</p> :
      opened.error ? <p role="alert">{t('未能读取，请检查题卡和目录格式。','Check the folder and card format.')}</p> :
      bank && <Practice key={view.subject + opened.submittedAt} space={space} view={view}
        items={bank.items.filter(item => item.subject === view.subject)} files={bank.files} />}
  </>
}

export function CardPractice({space, items, close}: {space:Workbench; items:BankItem[]; close:()=>void}) {
  const {t} = useLanguage()
  return <section className="vf-domain" aria-label={t('题卡练习','Question cards')}>
    <button onClick={close}>{t('关闭题卡','Close cards')}</button>
    <Practice space={space} items={items} files={new Map()}
      view={{subject:items[0].subject, title:['题卡','Cards'], mode:'steps', rubric:[]}} />
  </section>
}

function Practice({space, view, items, files}: {
  space: Workbench; view: View; items: BankItem[]; files: Map<string,File>
}) {
  const {t} = useLanguage()
  const [module, choose] = useState(view.modules?.[0][0])
  const [index, move] = useState(0)
  const matches = module ? items.filter(q => q.module.startsWith(module.slice(0,2))) : items
  const current = matches[index]
  const path = '/' + space.id + '/drills'
  const previous = useQuery({queryKey:['drill',space.id,current?.path,current?.stem,current?.material], enabled:!!current, gcTime:0, networkMode:'always',
    queryFn:async () => {
      const id = await digest([space.domain.pack,current.subject,current.path.split('/').slice(-2),current.stem,current.material])
      const saved = await request<Drill | null>(path + '/' + id)
      return {id, saved}
    }})
  const budget = view.modules?.find(([name]) => name === module)?.[2]
  return <>
    {(view.modules || matches.length > 1) && <div className="vf-drill-nav">
      {view.modules && <select
        aria-label={t('训练模块','Module')} value={module} onChange={e => { choose(e.target.value); move(0) }}>
        {view.modules.map(([name,en]) => <option key={name} value={name}>{t(name,en)}</option>)}
      </select>}
      {matches.length > 1 && <div>
        <button onClick={() => move(index-1)} disabled={!index}>{t('上一题','Previous')}</button>
        <label>{t('题序','Item')} <input type="number" min={1}
          max={matches.length} value={index+1} onChange={e => {
            const n = e.target.valueAsNumber
            if (Number.isInteger(n) && n > 0 && n <= matches.length) move(n-1)
          }}/> / {matches.length}</label>
        <button onClick={() => move(index+1)} disabled={index+1 === matches.length}>{t('下一题','Next')}</button>
      </div>}
    </div>}
    {!current ? <p>{t('本目录没有对应题目。','No matching items in this folder.')}</p> :
      previous.error ? <p role="alert">{t('无法读取上次作答。', 'Could not load the last response.')}
        <button disabled={previous.isFetching} onClick={() => previous.refetch()}>{t('重试','Retry')}</button>
      </p> :
      previous.data && <Exercise key={previous.data.id} {...previous.data} path={path} item={current}
        space={space} view={view} files={files} budget={budget} />}
  </>
}

function Figure({file}: {file:File}) {
  const [url, setURL] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setURL(src)
    return () => URL.revokeObjectURL(src)
  },[file])
  return <img src={url} alt={fileLabel(file.name)} className="max-w-full h-auto"/>
}

function ReadingSense({text}: {text:string}) {
  const {t} = useLanguage()
  const [word, select] = useState('')
  const tokens = text.split(/([a-z]+(?:['’-][a-z]+)*)/i)
  const words = new Set(tokens.filter((_,i) => i%2))
  return <>
    {!!words.size && <label className="vf-pack-label">{t('选择原文词语','Select a word')}
      <select value={word} onChange={e => select(e.target.value)}>
        <option value="">{t('按出现顺序','In reading order')}</option>
        {[...words].map(w => <option key={w}>{w}</option>)}
      </select>
    </label>}
    <p className="vf-drill-prose">{tokens.map((s,i) => word && s === word ? <mark key={i}>{s}</mark> : s)}</p>
    {word && <p>{t('写出语境中的词义与判断依据','Explain the meaning in context and cite a clue')} · {word}</p>}
  </>
}

function Exercise({item, id, saved, view, files, budget, path, space}: {
  space:Workbench
  item: BankItem; id:string; saved:Drill|null; view:View; files:Map<string, File>; budget?:number; path:string
}) {
  const {t} = useLanguage()
  const [answer, setAnswer] = useState(saved?.answer ?? '')
  const [marked, mark] = useState(saved?.marked ?? [])
  const [start, begin] = useState<number>()
  const [elapsed, tick] = useState(saved?.seconds ?? 0)
  const [review, show] = useState(!!saved)
  const [shareAnswer, setShareAnswer] = useState(false)
  const graded = useMutation({networkMode:'always', mutationFn:(drill:Drill) => request(path,'PUT',drill)})
  useEffect(() => {
    if (!start) return
    const timer = setInterval(() => tick(Math.floor((Date.now()-start)/1000)), 250)
    return () => clearInterval(timer)
  },[start])
  function finish() {
    begin(undefined)
    show(true)
    graded.mutate({id, answer, marked, seconds:elapsed})
  }
  const prose = <p className="vf-drill-prose">{item.material}</p>
  const critique = [...view.rubric.map(rule => t(...rule)), answer].join(' ').replace(/[\r\n]+/g,' ')
  return <>
    <div className="flex gap-2 flex-wrap items-center om-muted-note">
      <span className={item.suspended ? 'om-badge om-badge-warn' : 'om-badge'}>{item.suspended ? t('待核 · 暂停判分','Suspended · no grading') :
        t('未核验 · 仅练习','Unverified · practice only')}</span>
      <span>{t('来源','Source')} · {fileLabel(item.path).split('/').slice(-2).join('/')}</span>
      {!!item.missingImages && <p>{t('缺少插图，请选择含 _assets 的题库根目录。','Missing figures. Select the bank root including _assets.')}</p>}
      {budget && <>
        <span className="tabular-nums">{elapsed} / {budget} {t('秒','s')} {elapsed >= budget && t('时间已到','Time up')}</span>
        {!start && <button onClick={() => {tick(0); begin(Date.now()); show(false); setAnswer('')}}>{t('开始计时','Start timer')}</button>}
      </>}
    </div>
    {(!budget || start || review) && <div className={view.mode === 'markup'
      ? 'vf-drill-markup grid gap-4 min-w-0' : 'grid gap-3 min-w-0'}>
      <div className="grid gap-3 content-start min-w-0">
        {view.mode === 'sense' ? <ReadingSense text={item.material || item.stem} /> : !!item.material && (view.mode === 'markup'
          ? <InkLayer heading={<h3 className="font-medium">{t('给定材料','Source text')}</h3>}
              citation={{document_id:'passage:'+id, document:item.path, page:1, page_text:item.material, passage:item.material}}>{prose}</InkLayer>
          : prose)}
        {(item.material || view.mode !== 'sense') && <p className="vf-drill-prose">{item.stem}</p>}
        {item.assets.map((asset,i) => <Figure key={i} file={files.get(asset)!}/>)}
      </div>
      <div className="grid content-start gap-2 min-w-0">
        <label className="vf-drill-reply">{t('我的作答','My response')}
          <textarea rows={budget ? 2 : 5}
            maxLength={16000} readOnly={!!budget && !start} value={answer} onChange={e => {setAnswer(e.target.value); setShareAnswer(false); show(false)}} />
        </label>
        {!budget && view.rubric.map((criterion,i) => <label className="flex items-center gap-2 min-h-11" key={i}>
          <input type="checkbox" checked={marked.includes(i)} onChange={e => {
            mark(e.target.checked ? [...marked,i] : marked.filter(n => i !== n))
            show(false)
          }}/>{t(...criterion)}
        </label>)}
        {(!budget || start) && <button className="vf-drill-submit" onClick={finish} disabled={!answer.trim() || graded.isPending}>
          {budget ? t('结束计时','Finish drill') : t('逐点评议','Review points')}
        </button>}
        {review && graded.error && <p role="alert">{t('作答未保存，请保留此页并重试。','Response not saved. Keep this page open and retry.')}
          <button onClick={finish}>{t('重试保存','Retry save')}</button>
        </p>}
        {!budget && space.tutor_available && item.stem && <details>
          <summary className="min-h-11 cursor-pointer">{t('针对整题提问','Ask about this question')}</summary>
          <p>{t('预览后再发送材料、题干和选项。参考答案和解析不随题发送。',
            'Preview the passage, question and options before sending. The answer key and solution are excluded.')}</p>
          {review && <label><input type="checkbox" checked={shareAnswer} onChange={e => setShareAnswer(e.target.checked)} />
            {t('附上我的作答', 'Include my response')}</label>}
          <Tutor space={space} task="question" bankText={[item.material, item.stem,
            review && shareAnswer && t('我的作答', 'My response') + ' · ' + answer].filter(Boolean).join('\n\n')}
            figures={item.assets.map(asset => files.get(asset)!)} />
        </details>}
        {review && <>
          <section className="vf-drill-review" aria-label={t('自查','Self-review')}>
            {!budget && !!view.rubric.length && <strong>{t('自查','Self-review')} · {marked.length} / {view.rubric.length}</strong>}
            {view.rubric.map((rule,i) => <p key={i}>{budget ? '' : marked.includes(i) ? t('已核对 · ','Checked · ') :
              t('待补 · ','Revise · ')}{t(...rule)}</p>)}
            {item.suspended ? <p>{t('请核对原卷，已暂停答案对照。','Check the original. Key comparison is suspended.')}</p> :
              <div className="whitespace-pre-wrap"><strong>{t('原题答案','Source key')} · {item.answer}</strong><p className="vf-drill-prose">{item.solution}</p></div>}
            {[...new Set(item.links)].map(link => <span key={link}>[[{link}]]</span>)}
          </section>
          {space.tutor_available && !item.suspended && !budget && !!view.rubric.length &&
            <details>
              <summary className="min-h-11 cursor-pointer">{t('请模型逐点评议','Ask for a rubric review')}</summary>
              <p>{t('题库原文不随作答发送。','The bank text stays on this device.')}</p>
              {critique.length > 500 && <p>{t('已截取前 500 字，请编辑要评议的部分。','First 500 characters selected. Edit the excerpt before sharing.')}</p>}
              <Tutor space={space} task="rubric" initial={critique.slice(0,500)} />
            </details>}
        </>}
      </div>
    </div>}
  </>
}
