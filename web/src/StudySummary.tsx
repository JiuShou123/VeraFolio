import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request, type Workbench } from './api'
import { useLanguage } from './language'
import { locator, Reading } from './Reading'
import { Tutor, WidgetText } from './Tutor'
import type { Heading, StudySummary } from './study'

export function Summary({ space, close }: { space: Workbench; close: () => void }) {
  const { t } = useLanguage()
  const client = useQueryClient()
  const path = '/' + space.id + '/study'
  const queryKey = ['study', space.id, space.coverage]
  const { data, error, isFetching } = useQuery({
    queryKey, queryFn: () => request<StudySummary>(path), gcTime: 0, networkMode: 'always',
  })
  const [editing, setEditing] = useState(false)
  const save = useMutation({
    networkMode: 'always', gcTime: 0,
    mutationFn: (change: { outline: Heading[] } | { id: string }) =>
      request<StudySummary>(path, 'id' in change ? 'PATCH' : 'PUT', change),
    onSuccess: updated => {
      client.setQueryData(queryKey, updated)
      void client.invalidateQueries({queryKey:['memory',space.id]})
      setEditing(false)
    },
  })
  const kinds = {
    definition: t('核心定义', 'Definition'), convention: t('教材约定', 'Convention'),
    formula: t('公式', 'Formula'), pitfall: t('边界易错点', 'Boundary and pitfalls'),
    excerpt: t('原文摘录', 'Excerpt'), widget: t('图示', 'Diagram'),
  }
  return <section className="om-card" aria-label={t('资料信息汇总', 'Study summary')} id="study-summary" tabIndex={-1}>
    <div className="om-card-header">
      <h2>{t('资料信息汇总', 'Study summary')}</h2>
      <button onClick={close}>{t('收起汇总', 'Close summary')}</button>
    </div>
    {(error || save.error) && <p role="alert">{(error ?? save.error)!.message}</p>}
    {isFetching && <p role="status">{t('正在核对出处…', 'Checking sources…')}</p>}
    {data && !error && !isFetching && (editing || !data.sections.length ? <>
      <p>{t('先核对大纲。勾选需要的小节，可修改标题。', 'Review the outline. Select sections and edit their titles.')}</p>
      {!data.outline.length ? <p>{t('请在当前范围内添加资料。', 'Add a source in the current scope.')}</p> :
        <form className="materials" onSubmit={event => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const outline = data.outline.flatMap((item, i) => fields.has('include' + i)
            ? [{ ...item, title: String(fields.get('title' + i)) }] : [])
          save.mutate({ outline })
        }}>
          {data.outline.map((item, i) => {
            const previous = data.sections.find(s => s.document_id === item.document_id && s.unit_index === item.unit_index)
            return <fieldset key={item.document_id + ':' + item.unit_index}>
              <label className="flex items-center gap-2">
                <input type="checkbox" name={'include' + i} defaultChecked={!data.sections.length || !!previous} />
                {item.title}
              </label>
              <input aria-label={t('小节标题 ', 'Section title ') + (i + 1)} required name={'title' + i}
                maxLength={160} defaultValue={previous?.title ?? item.title} />
            </fieldset>
          })}
          <button className="primary" disabled={save.isPending}>{t('按大纲生成', 'Compile summary')}</button>
          {!!data.sections.length && <button type="button" onClick={() => setEditing(false)}>{t('取消编辑', 'Cancel edit')}</button>}
        </form>}
    </> : <>
      <button className="self-start" onClick={() => setEditing(true)}>{t('编辑大纲', 'Edit outline')}</button>
      {space.tutor_available && (space.domain.pack || space.domain.skills.length > 0) &&
        data.sections.some(s => s.citation) && <details>
          <summary className="min-h-11 cursor-pointer">{t('请模型汇总原文','Ask for a source summary')}</summary>
          <Tutor space={space} task="summary" initial={(t('根据原文汇总要点。','Summarize the sources. ') +
            data.sections.filter(s => s.citation).map(s => s.title).join(' · ')).slice(0,500)} />
        </details>}
      {data.sections.map(({ id, title, citation, blocks }) => <section key={id} className="grid gap-3">
        <h3>{title}</h3>
        {!citation ? <div className="flex flex-wrap items-center gap-2">
          <span className="om-badge om-badge-warn">{t('来源已变化', 'Source changed')}</span>
          <p>{t('刷新将更新摘录，移除不在范围内的小节。', 'Refresh to update excerpts or remove this section if out of scope.')}</p>
          <button disabled={save.isPending} onClick={() => save.mutate({ id })}>{t('刷新小节', 'Refresh section')}</button>
        </div> : blocks.map(({ kind, text, start }) => <div key={kind} className="min-w-0">
          <div className="om-muted-note">{kinds[kind]} · {citation.document} · {locator(t, citation)}</div>
          <WidgetText space={space} text={text} citation={citation} offset={start} />
          <Reading citation={{ ...citation, passage: text }} offset={start} />
        </div>)}
      </section>)}
    </>)}
  </section>
}
