import { useMutation, useQuery } from '@tanstack/react-query'
import { request, type Workbench } from './api'
import { useLanguage } from './language'
import { Figures, locator } from './Reading'
import { server } from './storage'
import { saveFile } from './saveFile'
import type { Note } from './deck'

export function Flashcards({ space, close }: { space: Workbench; close: () => void }) {
  const { t, output } = useLanguage()
  const path = '/' + space.id + '/study/deck'
  const { data, error } = useQuery({
    queryKey: ['deck', space.id, space.coverage], queryFn: () => request<Note[]>(path),
    networkMode: 'always', gcTime: 0, refetchOnWindowFocus: false,
  })
  const titles = {
    definition: t('定义 · 问答', 'Definition · Q&A'), formula: t('公式 · 填空', 'Formula · Cloze'),
    selection: t('原文选段', 'Selection'), mistake: t('错题与不确定作答', 'Mistakes and uncertain answers'),
  }
  const download = useMutation({
    networkMode: 'always',
    mutationFn: async ({ fields, format }: { fields: FormData; format: string }) => {
      const selected = data!.filter(n => fields.has(n.guid))
      if (!selected.length) throw new Error(t('请勾选卡片。', 'Select cards to export.'))
      const fresh = await request<Note[]>(path)
      const notes = selected.map(n => {
        if (!fresh.some(current => current.guid === n.guid && current.back === n.back && current.front === n.front &&
          current.citation.page_text === n.citation.page_text && current.citation.passage === n.citation.passage))
          throw new Error(t('来源已变化，请重新生成。', 'Sources changed. Rebuild the deck.'))
        const front = String(fields.get('front' + n.guid)).trim()
        const back = String(fields.get('back' + n.guid)).trim()
        if (!front || !back) throw new Error(t('请补全卡片内容。', 'Fill both sides of the card.'))
        return { ...n, front, back }
      })
      const file = format === 'apkg' && server
        ? await request<Uint8Array<ArrayBuffer>>(path + '.apkg', 'POST',
          notes.map(({ guid, front, back }) => ({ guid, front, back })))
        : await (await import('./anki')).exportNotes(space, notes, format)
      await saveFile('VeraFolio.' + format, file, format === 'tsv' ? 'text/tab-separated-values' : 'application/octet-stream')
    },
  })
  function prompt(note: Note) {
    if (note.track === 'definition') return note.front + (output === 'en-US' ? ' · Recall the definition.' : ' · 核心定义是什么？')
    if (note.track === 'formula') return note.front + (output === 'en-US' ? ' · Complete the formula.' : ' · 请补全公式。')
    return note.front
  }
  return <section className="om-card" id="flashcards" tabIndex={-1} aria-label={t('记忆卡组', 'Flashcard deck')}>
    <div className="om-card-header">
      <h2>{t('记忆卡组', 'Flashcard deck')}</h2>
      <button onClick={close}>{t('收起卡组', 'Close deck')}</button>
    </div>
    {(error || download.error) && <p role="alert">{(error ?? download.error)!.message}</p>}
    {data && !data.length && <p>{t('先按大纲生成汇总，或选择原文转闪卡。错题、提示后作答和不确定作答会自动加入。',
      'Compile a summary or save a passage. Incorrect, hint-assisted and uncertain answers are added automatically.')}</p>}
    {!!data?.length && <form className="materials" onSubmit={event => {
      event.preventDefault()
      const submit = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
      download.mutate({ fields: new FormData(event.currentTarget), format: submit.value })
    }}>
      {data.map((note, i) => <fieldset key={note.guid} className="min-w-0">
        <legend><label className="flex items-center min-h-11 gap-2">
          <input type="checkbox" defaultChecked name={note.guid} />{i + 1} · {titles[note.track]}
        </label></legend>
        <label>{t('正面 ', 'Front ') + (i + 1)}<textarea name={'front' + note.guid} defaultValue={prompt(note)} /></label>
        <label>{t('背面 ', 'Back ') + (i + 1)}<textarea name={'back' + note.guid} defaultValue={note.back} /></label>
        <p className="om-muted-note">{note.citation.document} · {locator(t, note.citation)}</p>
        <blockquote>{note.citation.passage}</blockquote>
        <Figures citation={note.citation} />
      </fieldset>)}
      <p>{t('修改仅用于本次导出。Anki 包含原文插图。', 'Edits apply to this export. Anki packages include source images.')}</p>
      <div className="flex flex-wrap gap-2">
        {['apkg', 'tsv'].map(format => <button key={format} disabled={download.isPending} value={format}>
          {t('导出 .', 'Export .') + format}</button>)}
      </div>
    </form>}
  </section>
}
