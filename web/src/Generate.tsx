import { ListChecks } from 'lucide-react'
import { useState } from 'react'
import type { QuizScope, Workbench } from './api'
import { useLanguage } from './language'
import { useDocuments } from './Materials'

export function Generate({ space, pending, start }: {
  space: Workbench; pending: boolean; start: (scope: QuizScope) => void
}) {
  const { t, output } = useLanguage()
  const [open, setOpen] = useState(false)
  const [excluded, setExcluded] = useState<string[]>([])
  const { data } = useDocuments(space.id)
  if (!data) return null
  const active = Object.values(space.coverage).flat()
  const docs = data.filter(d => active.includes(d.chapter) && d.unit_labels.some((_, i) =>
    !d.excluded_pages.includes(i + 1) && !d.scan_pages.includes(i + 1)))
  if (!docs.length) return null
  const chapters = [...new Set(docs.map(d => d.chapter))]
  const topics = [...new Set(docs.filter(d => !excluded.includes(d.chapter)).flatMap(d => d.topics.length ? d.topics : [d.chapter]))]
  return <section className="om-custom-quiz">
    <button className="om-study-action" aria-expanded={open} onClick={() => setOpen(!open)}><ListChecks aria-hidden /> {t('按需组卷', 'Custom quiz')}</button>
    {open && <form className="grid gap-2" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      start({ chapters: chapters.filter(c => !excluded.includes(c)), topics: data.getAll('topic').map(String),
        count: Number(data.get('count')), output_language: output })
    }}>
      <fieldset><legend>{t('章节', 'Chapters')}</legend>
        {chapters.map(c => <label key={c} className="flex items-center gap-2 min-h-11">
          <input type="checkbox" checked={!excluded.includes(c)} onChange={e =>
            setExcluded(e.target.checked ? excluded.filter(x => x !== c) : [...excluded, c])} />{c}</label>)}
      </fieldset>
      <fieldset><legend>{t('考点', 'Topics')}</legend>
        {topics.map(tag => <label key={tag} className="flex items-center gap-2 min-h-11">
          <input type="checkbox" name="topic" value={tag} defaultChecked />{tag}</label>)}
      </fieldset>
      <label>{t('题数', 'Questions')}<input className="w-full" type="number" name="count" min={1} max={30} required defaultValue={1} /></label>
      <button className="primary" disabled={pending || !topics.length}>{t('生成测验', 'Generate quiz')}</button>
    </form>}
  </section>
}
