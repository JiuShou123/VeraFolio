import { studySummary } from './study'
import type { BriefInput } from './ledger'
import type { LocalQuestion } from './demo'
import type { Attempt, BatchResult, Card, Grade } from './api'
import type { Workspace } from './localVault'

type Trace = { layer:'L1'; id:string; at:number }
type Fact = {
  layer:'L2'; id:string; surface:'quiz' | 'practice' | 'visual'; session:string
  attempts:string[]; uncertain:number; aided:number
}
type Profile = { layer:'L3'; id:'LearnerProfile.md'; markdown:string }
export type MemoryRecord = Trace | Fact | Profile
type Evidence = Omit<BriefInput,'enabled'|'practice'>
export type LearnerMemory = ReturnType<typeof learnerMemory> & {evidence: Evidence | null}

export function record(space: Workspace, surface: Fact['surface'], attempts: Attempt[]) {
  if (!attempts.length) return
  const rows = attempts.map(a => ({ ...a, id: crypto.randomUUID() }))
  space.attempts.push(...rows)
  const at = Date.now()
  for (const {id} of rows) space.memory.push({layer:'L1', id, at})
  space.memory.push({
    layer:'L2', id:crypto.randomUUID(), surface, session:rows[0].batch_token,
    attempts:rows.map(a => a.id), uncertain:rows.filter(a => a.confidence === 'uncertain').length,
    aided:rows.filter(a => a.hints_used || a.solution_viewed).length,
  })
}

export function learnerMemory(space: Workspace, active: Set<string>) {
  const times = new Map(space.memory.filter(m => m.layer === 'L1').map(m => [m.id,m.at]))
  const traces = space.attempts.filter(a => times.has(a.id) && active.has(a.question_id))
    .map(a => ({...a, at:times.get(a.id)!}))
  const sessions = new Map(traces.map(a => [a.id,a.batch_token]))
  const facts = space.memory.filter(m => m.layer === 'L2').filter(f =>
    f.attempts.every(id => sessions.get(id) === f.session))
  const profile: Profile = space.memory.find(m => m.layer === 'L3') ??
    {layer:'L3', id:'LearnerProfile.md', markdown:''}
  return {traces, facts, profile, muted:space.session.brief_muted}
}

export async function briefEvidence(space:Workspace, memory:ReturnType<typeof learnerMemory>,
  questions:LocalQuestion[], cards:Card[], {rows, grade, summary}: {
    rows:Workspace['attempts']; grade:(a:Attempt)=>Grade|null; summary:BatchResult['summary']
  }): Promise<Evidence> {
  const attempts:Evidence['attempts'] = []
  const due:Evidence['due'] = []
  const times = new Map(memory.traces.map(a => [a.id,a.at]))
  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  for (const a of rows) {
    const feedback = grade(a)
    if (!feedback || feedback.disputed || a.verification_status === 'unverified' || a.confidence === 'self_skipped' ||
        (a.confidence === 'unanswered' && !(a.variant && a.solution_viewed))) continue
    const {topic,id} = a
    attempts.push({topic,id,correct:feedback.correct})
    const at = times.get(id)
    if (at !== undefined && at <= cutoff && summary.mistakes[a.question_id] === a.batch_token) due.push({topic,id})
  }
  const related: Evidence['related'] = []
  const chapters = new Map<string,string[]>()
  for (const {topic,citation} of questions) {
    const id = citation.document_id ?? space.id
    if (!chapters.has(id)) chapters.set(id,[])
    const topics = chapters.get(id)!
    if (topics.includes(topic)) continue
    if (topics.length) related.push([topics.at(-1)!,topic])
    topics.push(topic)
  }
  const {sections} = await studySummary(space,cards)
  const drift = sections.filter(s => s.stale).map(s => ({topic:s.title,id:s.id}))
  return {attempts,due,drift,related,mastery:summary.mastery}
}
