import { strict as assert } from 'node:assert'
import test from 'node:test'
import { visualPractice } from '../src/ledger.ts'

test('VisualPractice requires a fresh cited key and one or two verified images before judging cues', () => {
  const hashes = ['a'.repeat(64), 'b'.repeat(64)]
  const source = { page_text: 'The largest ocean is Pacific. Another sentence.', figure_hashes: hashes }
  const card = { ...source, answer: 'Pacific' }
  assert.equal(visualPractice(card, source, 'Coastline'), 'independent')
  for (const cue of ['PACIFIC', 'P a c i f i c', '答案：B', 'Solution: A', '✓']) {
    assert.equal(visualPractice(card, source, cue), 'guided')
  }
  assert.equal(visualPractice(card, source, null), 'ungraded')
  assert.equal(visualPractice({ ...card, answer: 'Atlantic' }, source, ''), 'ungraded')
  assert.equal(visualPractice(card, { ...source, page_text: 'Pacific Ocean' }, ''), 'ungraded')
  for (const figure_hashes of [[], ['x'], [hashes[0]], [...hashes].reverse(), [...hashes, hashes[0]]]) {
    assert.equal(visualPractice(card, { ...source, figure_hashes }, ''), 'ungraded')
  }
})
