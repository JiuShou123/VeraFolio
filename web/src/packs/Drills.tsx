import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { request, type Workbench } from '../api'
import { useLanguage } from '../language'
import { InkLayer } from '../Ink'
import { Tutor } from '../Tutor'
import { digest } from '../study'
import { server } from '../storage'
import { importBank, type BankItem } from './examBank'
import type { Drill, View } from './domain'

const examples = import.meta.glob<string>('./*/examples/*.md', { eager: true, query: '?raw', import: 'default' })

async function read(files: Map<string, File>, report?: (count: number,total: number) => void) {
  return {files, ...await importBank(files,report)}
}

export function Bank({space, view}: {space:Workbench; view:View}) {
  const { t } = useLanguage()
  const pack = space.domain.pack
  const demo = useQuery({queryKey:['examples',pack], networkMode:'always', queryFn:() => read(new Map(
    Object.entries(examples).filter(([key]) => key.startsWith('./' + pack + '/'))
      .map(([path, text]) => [path, new File([text],path)])))})
  // shortcut: bank files stay open only for this session, persist handles when all clients support reauthorization.
  const [progress, update] = useState('')
  const opened = useMutation({networkMode:'always', gcTime:0, mutationFn:(files:Map<string,File>) =>
    read(files,(count,total) => update(count + ' / ' + total))})
  const bank = opened.data ?? demo.data
  return <>
    <details>
      <summary className="min-h-11 cursor-pointer">{opened.data
        ? t('已打开本机题库', 'Local bank open') : t('使用示例题 · 打开本机题库', 'Sample items · Open local bank')}</summary>
      {server ? <p>{t('在本地独立模式打开题库。','Open banks in standalone mode.')}</p> : <>
        <p>{t('题库仅在本机读取，含插图时请选择含 _assets 的根目录。下次重选目录可恢复已提交的练习和批注。', 'Files stay local. Choose the root with _assets for figures. Reselect the folder next time to restore submitted work and ink.')}</p>
        <label>Obsidian-v2 / DeepTutor-v2
          <input type="file" className="block max-w-full" {...{webkitdirectory:''}} disabled={opened.isPending}
            onChange={e => {
              const files = Array.from(e.target.files!)
              if (files.length) opened.mutate(new Map(files.map(f => [f.webkitRelativePath, f])))
              e.target.value = ''
            }} />
        </label>
        {(opened.data || opened.error) && <button onClick={opened.reset}>{t('返回示例题','Use examples')}</button>}
      </>}
    </details>
    {bank && bank.skipped.length > 0 && <details>
      <summary>{t(`跳过 ${bank.skipped.length} 张无效题卡`,`Skipped ${bank.skipped.length} invalid cards`)}</summary>
      {bank.skipped.map(path => <p key={path}>{path}</p>)}
    </details>}
    {opened.isPending ? <p role="status">{t('正在读取题卡…','Reading cards…')} {progress}</p> :
      opened.error || demo.error ? <p role="alert">{t('未能读取，请检查题卡和目录格式。','Check the folder and card format.')}</p> :
      bank && <Practice key={view.subject + opened.submittedAt} space={space} view={view}
        items={bank.items.filter(item => item.subject === view.subject)} files={bank.files} />}
  </>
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
  const previous = useQuery({queryKey:['drill',space.id,current?.path], enabled:!!current, gcTime:0, networkMode:'always',
    queryFn:async () => {
      const id = await digest([space.domain.pack,current.subject,current.path.split('/').slice(-2),current.stem,current.material])
      const saved = await request<Drill | null>(path + '/' + id)
      return {id, saved}
    }})
  const budget = view.modules?.find(([name]) => name === module)?.[2]
  return <>
    <div className="flex flex-wrap gap-2 items-center">
      {view.modules && <select className="min-h-11 border rounded-lg px-2 max-w-full"
        aria-label={t('训练模块','Module')} value={module} onChange={e => { choose(e.target.value); move(0) }}>
        {view.modules.map(([name,en]) => <option key={name} value={name}>{t(name,en)}</option>)}
      </select>}
      {!!matches.length && <>
        <button onClick={() => move(index-1)} disabled={!index}>{t('上一题','Previous')}</button>
        <label>{t('题序','Item')} <input type="number" className="min-h-11 w-16 border rounded-lg" min={1}
          max={matches.length} value={index+1} onChange={e => {
            const n = e.target.valueAsNumber
            if (Number.isInteger(n) && n > 0 && n <= matches.length) move(n-1)
          }}/> / {matches.length}</label>
        <button onClick={() => move(index+1)} disabled={index+1 === matches.length}>{t('下一题','Next')}</button>
      </>}
    </div>
    {!current ? <p>{t('本目录没有对应题目。','No matching items in this folder.')}</p> :
      previous.error ? <p role="alert">{previous.error.message}</p> :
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
  return <img src={url} alt={file.name} className="max-w-full"/>
}

function ReadingSense({text}: {text:string}) {
  const {t} = useLanguage()
  const [word, select] = useState('')
  const tokens = text.split(/([a-z]+(?:['’-][a-z]+)*)/i)
  const words = new Set(tokens.filter((_,i) => i%2))
  return <>
    {!!words.size && <label>{t('选择原文词语','Select a word')}
      <select className="min-h-11 border rounded-lg px-2 max-w-full" value={word} onChange={e => select(e.target.value)}>
        <option value="">{t('按出现顺序','In reading order')}</option>
        {[...words].map(w => <option key={w}>{w}</option>)}
      </select>
    </label>}
    <p className="whitespace-pre-wrap leading-7">{tokens.map((s,i) => word && s === word ? <mark key={i}>{s}</mark> : s)}</p>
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
  const prose = <p className="whitespace-pre-wrap leading-7">{item.material}</p>
  const critique = [...view.rubric.map(rule => t(...rule)), answer].join(' ').replace(/[\r\n]+/g,' ')
  return <>
    <div className="flex gap-2 flex-wrap items-center">
      <span className="om-badge om-badge-warn">{item.suspended ? t('待核 · 暂停判分','Suspended · no grading') :
        t('未核验 · 仅练习','Unverified · practice only')}</span>
      <span className="om-muted-note">{item.path.split('/').slice(-2).join('/')}</span>
      {!!item.missingImages && <p>{t('缺少插图，请选择含 _assets 的题库根目录。','Missing figures. Select the bank root including _assets.')}</p>}
      {budget && <>
        <span className="tabular-nums">{elapsed} / {budget} s {elapsed >= budget && t('时间已到','Time up')}</span>
        {!start && <button onClick={() => {tick(0); begin(Date.now()); show(false); setAnswer('')}}>{t('开始计时','Start timer')}</button>}
      </>}
    </div>
    {(!budget || start || review) && <div className={view.mode === 'markup'
      ? 'grid gap-4 min-w-0 xl:grid-cols-2' : 'grid gap-3 min-w-0'}>
      <div className="min-w-0">
        {view.mode === 'sense' ? <ReadingSense text={item.material || item.stem} /> : !!item.material && (view.mode === 'markup'
          ? <InkLayer citation={{document_id:'passage:'+id, document:item.path, page:1, page_text:item.material, passage:item.material}}>{prose}</InkLayer>
          : prose)}
        {(item.material || view.mode !== 'sense') && <p className="whitespace-pre-wrap leading-7">{item.stem}</p>}
        {item.assets.map((asset,i) => <Figure key={i} file={files.get(asset)!}/>)}
      </div>
      <div className="grid content-start gap-3 min-w-0">
        <label>{t('我的作答','My response')}
          <textarea className="block w-full border rounded-lg p-2" rows={budget ? 2 : 5}
            maxLength={16000} readOnly={!!budget && !start} value={answer} onChange={e => {setAnswer(e.target.value); show(false)}} />
        </label>
        {!budget && view.rubric.map((criterion,i) => <label className="flex items-center gap-2 min-h-11" key={i}>
          <input type="checkbox" checked={marked.includes(i)} onChange={e => {
            mark(e.target.checked ? [...marked,i] : marked.filter(n => i !== n))
            show(false)
          }}/>{t(...criterion)}
        </label>)}
        {(!budget || start) && <button onClick={finish} disabled={!answer.trim() || graded.isPending}>
          {budget ? t('结束计时','Finish drill') : t('逐点评议','Review points')}
        </button>}
        {graded.error && <p role="alert">{graded.error.message}</p>}
        {review && <>
          {!budget && !!view.rubric.length && <strong>{t('自查','Self-review')} · {marked.length} / {view.rubric.length}</strong>}
          {view.rubric.map((rule,i) => <p key={i}>{budget ? '' : marked.includes(i) ? t('已核对 · ','Checked · ') :
            t('待补 · ','Revise · ')}{t(...rule)}</p>)}
          {item.suspended ? <p>{t('请核对原卷，已暂停答案对照。','Check the original. Key comparison is suspended.')}</p> :
            <div className="whitespace-pre-wrap"><strong>{t('原题答案','Source key')} · {item.answer}</strong><p>{item.solution}</p></div>}
          {[...new Set(item.links)].map(link => <span key={link}>[[{link}]]</span>)}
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
