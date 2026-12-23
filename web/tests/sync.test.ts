import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { mergeSync, project, tick, type SyncEnvelope } from '../src/syncEngine.ts'
import { replay } from '../src/ledger.ts'

const events: SyncEnvelope[] = JSON.parse(readFileSync(new URL('../../tests/sync.json', import.meta.url), 'utf8'))

test('offline study merges by HLC and device, preserving all attempts and the disputed batch', () => {
  const a = events.slice(0, 6), b = events.slice(6)
  const union = mergeSync([...a, ...b])
  assert.deepEqual(union, mergeSync([...b, ...a, ...b].reverse()))
  assert.deepEqual(tick(90, union.at(-1)!.hlc), [100, 6])
  assert.deepEqual(tick(101, union.at(-1)!.hlc), [101, 0])
  const space = project(union)!
  assert.deepEqual(space.documents[0].excluded_pages, [2])
  assert.deepEqual(space.attempts.map(a => a.id), ['a0','a3','a1','a4','a2'])
  const result = replay(space.attempts, 'a', {
    disputed: space.disputes.flatMap(d => d.batches.map((b): [string,string] => [b, d.id])),
  })
  assert.deepEqual(result.mastery, { t0: 'verified_once', t1: 'needs_remediation', t2: 'needs_remediation',
    t3: 'conflict_suspended', t4: 'needs_remediation' })
  assert.deepEqual(result.queue, ['t1','t2'])
})
test('events preserve immutable identities across encodings, tombstones beat disconnected edits', () => {
  const copy = {...events[0],payload:{chapter:'Light',subject:'Science'}}
  assert.equal(mergeSync([events[0],copy]).length,1)
  assert.throws(() => mergeSync([events[0],{...copy,payload:{}}]))
  assert.throws(() => mergeSync([{...copy,hlc:[NaN, 0]}]))
  assert.throws(() => mergeSync([{...copy,entity_kind:'session',entity_id:'index',payload:{value:{}}}]))
  const tombstone = {...events[0], op:'delete' as const, payload:{}, event_id:crypto.randomUUID()}
  assert.equal(project(mergeSync([tombstone, ...events])),null)
  assert.deepEqual(project(mergeSync([...events, {...tombstone, entity_kind:'documents',entity_id:'d'}]))!.documents,[])
})

test('offline markup and scratch work merge stroke by stroke and follow source deletion', () => {
  const stroke = (question_id: string | null): SyncEnvelope => {
    const id = crypto.randomUUID()
    return {...events[0], entity_id:id, entity_kind:'strokes', event_id:crypto.randomUUID(), hlc:[101,0],
      payload:{id, document_id:'d', unit_index:1, question_id, tool:'pen', width:3, color:'#18181b', points:[[0.2,0.3,0.5]]}}
  }
  const a = stroke(null), b = stroke('q1')
  const erase = {...a, op:'delete' as const, payload:{}, event_id:crypto.randomUUID(), hlc:[102,0] as [number,number]}
  const merged = mergeSync([b,...events,a,b])
  assert.deepEqual(project(merged)!.strokes,project(mergeSync([a,...events,b]))!.strokes)
  assert.deepEqual(project(mergeSync([erase,...merged]))!.strokes,[b.payload])
  assert.deepEqual(project(mergeSync([...merged,{...erase, entity_kind:'documents',entity_id:'d'}]))!.strokes,[])
  assert.throws(() => mergeSync([{...a,payload:{...a.payload,points:[[0,0,3]]}}]))
})

test('SyncEngine rejects duplicate evidence edges, impossible counts and malformed profiles', () => {
  const id = crypto.randomUUID()
  const attempt = crypto.randomUUID()
  const fact: SyncEnvelope = {...events[0],entity_kind:'memory',entity_id:id,
    payload:{id,layer:'L2',surface:'quiz',session:'s',attempts:[attempt],uncertain:1,aided:0}}
  assert.deepEqual(mergeSync([fact]),[fact])
  for (const changes of [{attempts:[attempt,attempt]},{aided:2},{surface:['quiz']},{extra:1}])
    assert.throws(()=>mergeSync([{...fact,payload:{...fact.payload,...changes}}]))
  assert.throws(()=>mergeSync([{...fact,entity_id:'LearnerProfile.md',
    payload:{id:'LearnerProfile.md',layer:'L3',markdown:42}}]))
})
