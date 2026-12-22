import { choiceKeys, type Action, type Attempt, type Grade } from './api'

function outcome(attempt: Attempt, grade: Grade) {
  if (grade.disputed) return '异议处理中，暂不计分'
  if (attempt.solution_viewed && attempt.verification_status !== 'user_confirmed') return '已查看解析'
  if (attempt.confidence === 'unknown') return '不会'
  if (attempt.confidence === 'self_skipped') return '跳过'
  if (attempt.confidence === 'unanswered') return '未答'
  if (!grade.correct) return '答错'
  return attempt.confidence === 'uncertain' ? '答对（不确定）' : '答对'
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
  const { batch_token, question_id, choice, correct } = attempt
  const keys = choiceKeys(options)
  const option = (key: string) => keys === '√×' ? key : key + ' · ' + options[keys.indexOf(key)]
  if (attempt.verification_status === 'unverified')
    return (
      <div className="detail wrap-anywhere">
        <strong role="status">仅供练习，不计分</strong>
        {choice && <p>所选答案 {option(choice)}</p>}
        {grade && <p>参考答案 {option(grade.answer)}</p>}
      </div>
    )
  return (
    <div className="detail wrap-anywhere">
      <strong aria-live="polite">{grade ? outcome(attempt, grade) : paused + '，暂停计分'}</strong>
      {choice && <p>所选答案 {option(choice)}</p>}
      {grade && <p>标准答案 {option(grade.answer)}</p>}
      {choice && grade && (
        <>
          {(correct !== grade.correct || grade.corrections.length > 0) && (
            <p>交卷时{correct === null ? '未判分' : correct ? '判为答对' : '判为答错'}</p>
          )}
          {grade.corrections.length > 0 && <p>答案更正记录 {grade.corrections.join(' → ')}</p>}
          <button
            disabled={pending}
            onClick={() => study({ batch_token, question_id, disputed: !grade.disputed })}
          >
            {grade.disputed ? '撤回异议' : '提出异议'}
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
                更正答案
                <select
                  className="mt-2 block min-h-[44px] w-full rounded-lg border bg-white px-2"
                  name="answer"
                  defaultValue=""
                  disabled={pending}
                  required
                >
                  <option value="" disabled>
                    选择核对后的答案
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
              <p>仅对当前学习空间内同一约定下的本题重新判分，原始作答记录保留。</p>
              <button className="primary" disabled={pending}>
                确认更正
              </button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
