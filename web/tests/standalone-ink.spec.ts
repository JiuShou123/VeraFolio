import { expect, test } from '@playwright/test'

test('LocalVault saves both targets under 50ms, syncs them and purges them with the source', async ({page,browser}) => {
  await page.goto('/')
  const path = '/src/localVault.ts'
  const {id,url,doc,targets,archive,latency} = await page.evaluate(async path => {
    const {localRequest:run} = await import(path)
    const {id} = await run('', 'POST', {subject:'Optics',chapter:'Lenses'})
    const doc = await run('/'+id+'/documents','POST',{name:'Lenses',text:'Light bends here.\n\nA second unit.'})
    const url = '/' + id + '/ink/'
    const target = {document_id:doc.id, unit_index:1, question_id:null}
    const add = () => [{id:crypto.randomUUID(), tool:'pen',color:'#18181b',width:4,points:[[0,0,0.2],[0.4,0.5,1]]}]
    const begin = performance.now()
    await run(url+'edit','POST',{target,add:add(),remove:[]})
    const latency = performance.now() - begin
    const {questions} = await run('/'+id,'PATCH',{study_mode:'direct_test'})
    const pad = {question_id:questions[0].id}
    await run(url+'edit','POST',{target:pad,add:add(),remove:[]})
    await run('/'+id,'PATCH',{study_mode:'learn_then_test'})
    return {id,url,doc,targets:[target,pad,{...target,unit_index:2}],archive:await run('/sync','GET'),latency}
  },path)
  expect(latency).toBeLessThan(50)
  const peer = await browser.newPage()
  await peer.goto(page.url())
  const counts = await peer.evaluate(async ({path,url,archive,targets,id,doc}) => {
    const {localRequest:run} = await import(path)
    await run('/sync','PUT',archive)
    const counts = await Promise.all(targets.map(async target => (await run(url+'read','POST',{target})).length))
    await run('/'+id+'/documents/'+doc.id,'DELETE')
    const {events} = await run('/sync','GET')
    await run('/'+id,'DELETE')
    return [...counts, events.filter((e:{entity_kind:string;op:string})=>e.entity_kind==='strokes' && e.op==='delete').length,
      (await run('/sync','GET')).events.filter((e:{entity_kind:string})=>e.entity_kind==='strokes').length]
  },{path,url,archive,targets,id,doc})
  expect(counts).toEqual([1,1,0,2,0])
  await peer.close()
})

