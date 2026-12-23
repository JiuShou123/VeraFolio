import { useLanguage, type Translate } from './language'
import { choiceKeys, type Action, type Attempt, type Grade } from './api'

function outcome(t: Translate, attempt: Attempt, grade: Grade) {
  if (grade.disputed) return t('异议处理中，暂不计分', 'Disputed · Scoring paused')
  if (attempt.solution_viewed && attempt.verification_status !== 'user_confirmed') return t('已查看解析', 'Solution viewed')
  if (attempt.confidence === 'unknown') return t('不会', 'Unsure how')
  if (attempt.confidence === 'self_skipped') return t('跳过', 'Skipped')
  if (attempt.confidence === 'unanswered') return t('未答', 'Unanswered')
  if (!grade.correct) return t('答错', 'Incorrect')
  return attempt.confidence === 'uncertain' ? t('答对（不确定）', 'Correct (unsure)') : t('答对', 'Correct')
}

export function AttemptGrade({
  attempt,
  grade,
  options,
  paused,
  pending,
  study,
}: {
  attempt: Attempt
  grade: Grade | null
  options: string[]
  paused: string
  pending: boolean
  study: (action: Action) => void
}) {
  const { t } = useLanguage()
  const { batch_token, question_id, choice, correct } = attempt
  const keys = choiceKeys(options)
  const option = (key: string) => keys === '√×' ? key : key + ' · ' + options[keys.indexOf(key)]
  if (attempt.verification_status === 'unverified')
    return (
      <div className="detail wrap-anywhere">
        <strong role="status">{t('仅供练习，不计分', 'Practice only · Ungraded')}</strong>
        {choice && <p>{t('所选答案', 'Your answer')} {option(choice)}</p>}
        {grade && <p>{t('参考答案', 'Suggested answer')} {option(grade.answer)}</p>}
      </div>
    )
  return (
    <div className="detail wrap-anywhere">
      <strong aria-live="polite">{grade ? outcome(t, attempt, grade) : paused + t('，暂停计分', ' · Scoring paused')}</strong>
      {choice && <p>{t('所选答案', 'Your answer')} {option(choice)}</p>}
      {grade && <p>{t('标准答案', 'Answer key')} {option(grade.answer)}</p>}
      {choice && grade && (
        <>
          {(correct !== grade.correct || grade.corrections.length > 0) && (
            <p>{t('交卷时', 'On submission · ')}{correct === null ? t('未判分', 'Ungraded') : correct ? t('判为答对', 'Correct') : t('判为答错', 'Incorrect')}</p>
          )}
          {grade.corrections.length > 0 && <p>{t('答案更正记录', 'Answer corrections')} {grade.corrections.join(' → ')}</p>}
          <button
            disabled={pending}
            onClick={() => study({ batch_token, question_id, disputed: !grade.disputed })}
          >
            {grade.disputed ? t('撤回异议', 'Withdraw dispute') : t('提出异议', 'Dispute answer')}
          </button>
          {grade.disputed && (
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault()
                const corrected_answer = String(new FormData(event.currentTarget).get('answer'))
                study({ batch_token, question_id, disputed: false, corrected_answer })
              }}
            >
              <label>
                {t('更正答案', 'Correct answer key')}
                <select
                  className="mt-2 block min-h-[44px] w-full rounded-lg border bg-white px-2"
                  name="answer"
                  defaultValue=""
                  disabled={pending}
                  required
                >
                  <option value="" disabled>
                    {t('选择核对后的答案', 'Choose the verified answer')}
                  </option>
                  {[...keys]
                    .filter((key) => key !== grade.answer)
                    .map((key) => (
                      <option key={key} value={key}>
                        {option(key)}
                      </option>
                    ))}
                </select>
              </label>
              <p>{t('仅对当前学习空间内同一约定下的本题重新判分，原始作答记录保留。', 'Only this question will be regraded in this space under the same convention. Original attempts are preserved.')}</p>
              <button className="primary" disabled={pending}>
                {t('确认更正', 'Confirm correction')}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
