import { curriculum } from './curriculum.ts'
import type { Attempt, Grade, Question } from './api'
import type { Language, Translate } from './language'

// Assisted answers have no Attempt yet. Only translate the system's own notices.
const confirmedNotices = new Map([
  ['请对照录入时核验的原文。', 'Check the answer against the source you used when entering this question.'],
  ['按导入时确认的答案判分，请结合原文核对。', 'Check the imported answer key against the source.'],
  ['已按你更正的答案重新判分，请结合原文核对。', 'Regraded with your corrected answer key. Check it against the source.'],
])

export function practiceExplanation(space: string, ui: Language, question: Question, text: string) {
  if (ui === 'en-US' && (question.corrected || question.verification_status === 'user_confirmed'))
    return confirmedNotices.get(text) ?? text
  return lessonText(space, ui)(text)
}

export function answerExplanation(t: Translate, attempt: Attempt, feedback: Grade & { explanation: string }) {
  if (feedback.corrections.length)
    return t('已按你更正的答案重新判分，请结合原文核对。', 'Regraded with your corrected answer key. Check it against the source.')
  if (attempt.verification_status === 'user_confirmed')
    return t('录题时已知答案，本次作答不算独立通过。', 'You entered the answer key, so this attempt cannot count as an independent pass.')
  return feedback.explanation
}

export function englishLesson(text: string) {
  return curriculum?.translations.get(text) ?? text
}

export function lessonText(id: string, ui: Language) {
  return curriculum?.id === id && ui === 'en-US' ? englishLesson : (text: string) => text
}
