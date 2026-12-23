import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request, type Citation } from './api'
import { useLanguage } from './language'
import { locator } from './Reading'
import { server } from './storage'
import { checkedImage, visualQuestion, type VisualAnswer } from './vision'

export function VisualPractice({ space, path, close }: { space: string; path: string; close: () => void }) {
  const { t } = useLanguage()
  const client = useQueryClient()
  async function check(submission?: VisualAnswer) {
    if (!server) return request<Awaited<ReturnType<typeof visualQuestion>>>(path + '/visual', 'POST', submission)
    const source = await request<Citation>(path)
    return visualQuestion(source, async hash => checkedImage(hash, await request<string>(path + '/figures/' + hash)), submission)
  }
  const question = useQuery({
    queryKey: ['visual', path], queryFn: () => check(), staleTime: Infinity, gcTime: 0, retry: false,
  })
  const grade = useMutation({
    mutationFn: check, networkMode: 'always', gcTime: 0,
    onSuccess: () => client.invalidateQueries({ queryKey: ['space', space] }),
  })
  const card = grade.data || question.data
  const title = t('识图练习', 'Visual practice')
  return <article className="om-card" aria-label={title}>
    <h1>{title}</h1>
    {question.isPending ? <p role="status">{t('核对原图和文字…', 'Checking figures and text…')}</p>
      : !card || grade.error || card.mode === 'ungraded'
        ? <p role="alert">{t('未评分 · 无法核验原图或答案，请重新打开资料。', 'Ungraded · Reopen the source to verify the images and answer.')}</p>
        : <>
          <p>{card.citation.document} · {locator(t, card.citation)}</p>
          {card.images.map((src, i) => <img className="max-w-full" key={i} src={src} alt={t('原图 ', 'Source figure ') + (i + 1)} />)}
          {card.mode === 'guided' ? <p className="scan">{card.revealed
            ? t('引导阅读 · 已看过答案，不重复计分。', 'Guided reading · The answer was revealed. No extra credit.')
            : t('引导阅读 · 包含答案提示，不计掌握证据。', 'Guided reading · Visible answer cues. Excluded from mastery evidence.')}</p>
            : !grade.data ? <>
              <p>{t('独立练习 · 对照原图，判断下述内容与本页首句是否一致。', 'Independent practice · Does this statement match the first sentence accompanying the figure?')}</p>
              {server && <p>{t('服务器模式仅供自测。', 'Self-check only in hub mode.')}</p>}
              <blockquote>{card.claim}</blockquote>
              <div className="flex gap-2">
                {['√', '×'].map(choice => <button key={choice} disabled={grade.isPending}
                  onClick={() => grade.mutate({ card: card.anchor, claim: card.claim, choice, batch: card.batch })}>
                  {choice === '√' ? t('一致', 'Matches') : t('不一致', 'Does not match')}
                </button>)}
              </div>
            </> : <strong role="status">{grade.data.correct ? t('回答正确', 'Correct') : t('回答错误', 'Incorrect')}</strong>}
          {(grade.data || card.mode === 'guided') && <blockquote>{card.citation.page_text}</blockquote>}
        </>}
    <button onClick={close}>{t('返回本章', 'Return to chapter')}</button>
  </article>
}
