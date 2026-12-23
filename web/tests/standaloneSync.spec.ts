import { lessons } from './formats'
import { test, expect, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'

test('LocalVault retains original bytes, exclusions and attempts across restart and purges on deletion', async ({page}) => {
  await page.goto('/')
  await expect(page.getByRole('banner')).toContainText('408')
  const id = await page.evaluate(async path => {
    const { localRequest } = await import(path)
    const {id} = await localRequest('', 'POST', {subject: 'Science', chapter: 'Sky'})
    const doc = await localRequest('/'+id+'/documents/stream', 'POST', {
      stage: async () => {}, file: new File(['# Sky\nMoonlight'], 'Sky.md'),
    })
    await localRequest('/'+id, 'PATCH', {study_mode:'direct_test'})
    const { draft } = await localRequest('/'+id,'GET')
    const result = await localRequest('/'+id+'/submissions', 'POST',
      {...draft, sheet:'√', confirm_submission:true})
    await localRequest('/'+id, 'PATCH', {disputed:true, question_id:result.attempts[0].question_id, batch_token:draft.batch_token})
    await localRequest('/'+id+'/documents/'+doc.id, 'PATCH', {excluded_pages:[1]})
    return id
  }, '/src/localVault.ts')
  await page.reload()
  const snapshot = () => page.evaluate(async ({path,id}) => {
    const { localRequest } = await import(path)
    const {events, blobs} = await localRequest('/sync', 'GET')
    return {events:events.filter((e: {space_id:string}) => e.space_id===id), blobs}
  }, {path:'/src/localVault.ts',id})
  const {events,blobs} = await snapshot()
  expect(events.map((e: {entity_kind:string})=>e.entity_kind)).toEqual(expect.arrayContaining(
    ['spaces','documents','units','questions','attempts','disputes','excluded_pages','session']))
  const digest = createHash('sha256').update('# Sky\nMoonlight').digest('hex')
  expect(Object.keys(blobs)).toEqual([digest])
  expect(JSON.stringify(events)).not.toContain('"point"')
  await page.evaluate(async ({path,id}) => (await import(path)).localRequest('/'+id, 'DELETE'), {path:'/src/localVault.ts',id})
  expect(await snapshot()).toEqual({events:[expect.objectContaining({op:'delete',entity_kind:'spaces'})],blobs:{}})
})
test('a peer verifies all bytes before applying a batch and accepts a repeated import once', async ({page,browser}) => {
  await page.goto('/')
  const path = '/src/localVault.ts'
  const {id,archive,question} = await page.evaluate(async path => {
    const {localRequest} = await import(path)
    const {id} = await localRequest('', 'POST', {subject: 'Maps', chapter:'Earth'})
    await localRequest('/'+id+'/documents/stream', 'POST', {
      stage: async () => {}, file: new File(['# Earth\nTwo poles'], 'Earth.md'),
    })
    const {questions} = await localRequest('/'+id, 'PATCH', {study_mode:'direct_test'})
    return {id,archive:await localRequest('/sync','GET'), question:questions[0]}
  }, path)
  const peer = await browser.newPage()
  await peer.goto(page.url())
  const receive = (data: object) => peer.evaluate(async ({path,data}) =>
    (await import(path)).localRequest('/sync','PUT', data), {path,data})
  await expect(receive({...archive,blobs:{[Object.keys(archive.blobs)[0]]:'AQID'}})).rejects.toThrow(/SHA-256/)
  const catalog = () => peer.evaluate(async path => (await import(path)).localRequest('', 'GET'), path)
  expect(await catalog()).toHaveLength(1)
  await receive(archive)
  await receive(archive)
  expect(await catalog()).toHaveLength(2)
  await peer.reload()
  const state = await peer.evaluate(async ({path,id}) => (await import(path)).localRequest('/'+id,'GET'), {path,id})
  expect(state.questions).toEqual([question])
  await peer.close()
})
test('two peers merge five attempts, a disputed batch, original pixels and an excluded page', async ({page,browser}) => {
  const peer = await browser.newPage()
  await page.goto('/')
  await peer.goto(page.url())
  const path = '/src/localVault.ts'
  const {id,seed} = await page.evaluate(async path => {
    const {localRequest:run} = await import(path)
    const {id} = await run('', 'POST', {subject:'Geography',chapter:'Seas'})
    await run('/'+id+'/documents','POST',{name:'Coast',text:'High tide\n\nLow tide'})
    return {id,seed:await run('/sync','GET')}
  },path)
  const receive = (tab:Page,archive:object) => tab.evaluate(async ({path,archive}) =>
    (await import(path)).localRequest('/sync','PUT',archive),{path,archive})
  await receive(peer,seed)
  const files = lessons()
  const doc = await page.evaluate(async ({id,path,data}) => {
    const {localRequest:run} = await import(path)
    const doc = await run('/'+id+'/documents/stream','POST',{
      stage:async()=>{},file:new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'lesson.docx'),
    })
    await run('/'+id+'/documents/'+doc.id,'PATCH',{excluded_pages:[2]})
    return doc
  },{id,path,data:files[0].buffer.toString('base64')})
  const submit = (tab:Page,dispute:boolean) => tab.evaluate(async ({id,path,dispute}) => {
    const {localRequest:run} = await import(path)
    const {draft} = await run('/'+id,'PATCH',{study_mode:'direct_test'})
    const result = await run('/'+id+'/submissions','POST',{...draft, sheet:dispute?'√,×':'√,×,√', confirm_submission:true})
    if (dispute) await run('/'+id,'PATCH',{disputed:true,batch_token:draft.batch_token,question_id:result.attempts[0].question_id})
    await run('/'+id,'PATCH',{study_mode:'learn_then_test'})
    return run('/sync','GET')
  },{id,path,dispute})
  const a = await submit(page,false)
  const b = await submit(peer,true)
  await receive(peer,a)
  await receive(page,b)
  const read = (tab:Page) => tab.evaluate(async ({path,id,doc}) => {
    const {localRequest:run} = await import(path)
    const {personal_history,personal_summary,study_mode} = await run('/'+id,'GET')
    const documents = await run('/'+id+'/documents','GET')
    const pixels = await run('/'+id+'/documents/'+doc.id+'/pages/1/figures/'+doc.figure_hashes[0][0],'GET')
    return {personal_history,personal_summary,documents,pixels,study_mode}
  },{path,id,doc})
  const state = await read(page)
  expect(state.personal_history).toHaveLength(5)
  expect(state.personal_history.filter((a:{feedback:{disputed:boolean}}) => a.feedback.disputed)).toHaveLength(1)
  expect(state.study_mode).toBe('learn_then_test')
  expect(state.documents[1].excluded_pages).toEqual([2])
  expect(state.pixels).toBe('data:image/png;base64,'+files.at(-1)!.buffer.toString('base64'))
  expect(await read(peer)).toEqual(state)
  await peer.close()
})
