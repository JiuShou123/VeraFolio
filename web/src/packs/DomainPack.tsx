import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { request, type Workbench } from '../api'
import { useLanguage } from '../language'
import { packs, playbook, skill, type Domain } from './domain'
import { Bank } from './Drills'

export function PackPicker({ value, change }: { value?: string; change?: (id: string) => void }) {
  const { t } = useLanguage()
  return <label>{t('学科包', 'Domain pack')}
    <select className="min-h-11 max-w-full rounded-lg border px-2" name="pack" value={value}
      onChange={event => change?.(event.target.value)}>
      <option value="">{t('通用学习', 'General study')}</option>
      {[...packs].map(([id, pack]) => <option key={id} value={id}>{t(...pack.name)}</option>)}
    </select>
  </label>
}

function useMount(space: Workbench) {
  const client = useQueryClient()
  return useMutation({
    networkMode: 'always',
    scope: { id: 'domain/' + space.id },
    mutationFn: async (value: Domain | File[]) => {
      const domain = space.domain
      let updated: Domain
      if (Array.isArray(value)) {
        const files = value.filter(f => f.name === 'SKILL.md')
        if (!files.length || files.length + domain.skills.length > 8 || files.some(f => f.size > 128000))
          throw new Error('Select up to eight SKILL.md files')
        updated = {...domain, skills: domain.skills.concat(await Promise.all(files.map(f => f.text())))}
      } else updated = value
      playbook(updated, 'explanation')
      return request<Workbench>('/' + space.id + '/domain', 'PUT', updated)
    },
    onSuccess: updated => client.setQueryData(['space', space.id], updated),
  })
}

export function DomainSettings({space}: {space: Workbench}) {
  const { t } = useLanguage()
  const save = useMount(space)
  const domain = space.domain
  const pack = packs.get(domain.pack)
  function add(input: HTMLInputElement) {
    save.mutate(Array.from(input.files!))
    input.value = ''
  }
  return <fieldset disabled={save.isPending || space.quiz_pending} className="grid gap-2 my-3 min-w-0">
    <PackPicker value={domain.pack} change={pack => save.mutate({...domain, pack, preset: ''})} />
    <p>{t('仅读取 SKILL.md。技能正文将随外发请求预览。', 'Only SKILL.md is read. Review instructions before sharing.')}</p>
    <label>{t('添加 SKILL.md', 'Add SKILL.md')}
      <input className="block max-w-full" type="file" accept=".md" multiple onChange={e => add(e.currentTarget)} />
    </label>
    <label>{t('导入技能目录', 'Import skill folder')}
      <input className="block max-w-full" type="file" {...{webkitdirectory:''}} onChange={e => add(e.currentTarget)} />
    </label>
    {[...(pack ? pack.skills : []), ...domain.skills].map(raw => {
      const { name, body } = skill(raw)
      return <details key={name}>
        <summary>{name}</summary>
        <p className="whitespace-pre-wrap wrap-anywhere">{body}</p>
        {domain.skills.includes(raw) && <button onClick={() => save.mutate({...domain,
          skills: domain.skills.filter(s => s !== raw)})}>{t('移除技能', 'Remove skill')}</button>}
      </details>
    })}
    {save.error && <p role="alert">{save.error.message}</p>}
  </fieldset>
}

export function DomainPack({space}: {space: Workbench}) {
  const { t } = useLanguage()
  const save = useMount(space)
  const domain = space.domain
  const pack = packs.get(domain.pack)!
  const [index, select] = useState(0)
  const view = pack.views[index]
  const mastery = (space.result?.summary ?? space.personal_summary)?.mastery
  const topics = new Set(space.cards.flatMap(card => card.topics ?? [card.topic]).concat(Object.keys(mastery ?? {})))
  return <section className="om-card grid gap-3 min-w-0 wrap-anywhere" aria-label={t('学科练习', 'Domain practice')}>
    <div className="om-card-header">
      <h2>{t(...pack.name)}</h2>
      <select aria-label={t('专项练习', 'Practice area')} className="min-h-11 max-w-full rounded-lg border px-2"
        value={index} onChange={event => select(Number(event.target.value))}>
        {pack.views.map((v,i) => <option key={v.subject} value={i}>{t(...v.title)}</option>)}
      </select>
    </div>
    {view.mode === 'coverage' && <>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {pack.courses.map(course => {
          const seen = course.topics.filter(term => [...topics].some(topic => topic.includes(term)))
          return <details key={course.id} className="rounded-lg border p-2" style={{background: 'rgba(29,78,216,' + (0.03 + seen.length / course.topics.length * 0.16) + ')'}}>
            <summary className="min-h-11 cursor-pointer"><strong>{course.id}</strong> · {t(...course.title)}
              <p>{t('已覆盖', 'Covered')} {seen.length}/{course.topics.length}</p></summary>
            {course.topics.map(term => <p key={term}>{term} · {seen.includes(term) ? t('已覆盖', 'Covered') : t('待学', 'Open')}</p>)}
          </details>
        })}
      </div>
      <label>{t('教材约定', 'Convention')}
        <select className="max-w-full min-h-11 rounded-lg border px-2" value={domain.preset}
          disabled={save.isPending} onChange={event => save.mutate({...domain, preset: event.target.value})}>
          <option value="">{t('按原文', 'Use source')}</option>
          {Object.entries(pack.conventions).map(([id,label]) => <option key={id} value={id}>{t(...label)}</option>)}
        </select>
      </label>
      {save.error && <p role="alert">{save.error.message}</p>}
    </>}
    <Bank space={space} view={view} />
  </section>
}
