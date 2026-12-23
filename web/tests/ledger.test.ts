import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { submit, replay, planSprint, proactiveBrief } from '../src/ledger.ts'
import type { Attempt } from '../src/api'

for (const example of JSON.parse(readFileSync(new URL('../../tests/brief.json', import.meta.url), 'utf8'))) {
  test('ProactiveBrief ' + example.name, () => {
    assert.deepEqual(proactiveBrief(example.input), example.expected)
  })
}

for (const example of JSON.parse(readFileSync(new URL('../../tests/ledger.json', import.meta.url), 'utf8'))) {
  test(example.name, () => {
    if (example.error) {
      assert.throws(() => submit(example.batches[0], []), { message: example.error })
      return
    }
    const history: Attempt[] = []
    for (const batch of example.batches) {
      history.push(...submit(batch, history))
      assert.deepEqual(submit(batch, history), [])
    }
    const summary = replay(history, example.batches[0].batch_token, example.options)
    assert.deepEqual({
      ...summary,
      skipped: [...summary.skipped].sort(),
      sprint: planSprint(example.estimates, summary, example.plan),
    }, example.expected)
  })
}
