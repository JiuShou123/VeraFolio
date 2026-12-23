import { expect, test, type Page } from '@playwright/test'
import { unzipSync, zipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const path = '/src/localVault.ts'
const text = '# Orbit\nMoonlight'

async function seed(page:Page) {
  await page.goto('/')
  await expect(page.getByRole('banner')).toContainText('408')
  return page.evaluate(async ({path,text}) => {
    const {localRequest:run} = await import(path)
    const {id} = await run('', 'POST', {subject:'Astronomy', chapter:'Moon'})
    await run('/'+id+'/documents/stream','POST',{file:new File([text],'Moon.md'), stage:async()=>{}})
    const {draft} = await run('/'+id,'PATCH',{study_mode:'direct_test'})
    await run('/'+id+'/submissions','POST',{...draft,sheet:'√',confirm_submission:true})
    await run('', 'POST', {subject:'Unselected',chapter:'Mars'})
    localStorage.setItem('verafolio:sync-hub','https://private.invalid')
    localStorage.setItem('verafolio:providers',JSON.stringify({apiKey:'private-key'}))
    return id as string
  },{path,text})
}

for (const format of ['verafolio-1','openmind-1'])
test(format + ' archives isolate selected spaces, verify bytes and reject unconfirmed merges', async ({page,browser}) => {
  const id = await seed(page)
  const bytes = await page.evaluate(async ({path,id}) => Array.from(
    await (await import(path)).localRequest('/archive','GET',[id]) as Uint8Array),{path,id})
  const zip = unzipSync(Uint8Array.from(bytes))
  const hash = createHash('sha256').update(text).digest('hex')
  expect(Buffer.from(zip['blobs/'+hash]).toString()).toBe(text)
  const manifest = JSON.parse(Buffer.from(zip['manifest.json']).toString())
  expect(manifest.format).toBe('verafolio-1')
  expect(manifest.spaces).toEqual([
    expect.objectContaining({id,subject:'Astronomy',chapter:'Moon'}),
  ])
  expect(Buffer.concat(Object.values(zip)).toString()).not.toMatch(/Unselected|private-key|private.invalid/)
  // Legacy archives have the same history and blob layout, with a different manifest tag.
  zip['manifest.json'] = Buffer.from(JSON.stringify({...manifest,format}))
  zip['manifest.sha256'] = Buffer.from(createHash('sha256').update(zip['manifest.json']).digest('hex'))
  const peer = await browser.newPage({viewport:page.viewportSize()!})
  await peer.goto(page.url())
  const restore = (data:Uint8Array, confirmed:string[]=[]) => peer.evaluate(async ({data,path,confirmed,format}) =>
    (await import(path)).localRequest('/archive','POST',{file:new File([Uint8Array.from(data)],'a.'+format.split('-')[0]+'.zip'),confirmed}),
    {data:Array.from(data),path,confirmed,format})
  const catalog = () => peer.evaluate(async path => (await import(path)).localRequest('','GET'),path)
  for (const name of ['blobs/'+hash,'history.json','manifest.json']) {
    const bad = zipSync({...zip,[name]:Uint8Array.of(0)})
    await expect(restore(bad)).rejects.toThrow(/SHA-256/)
    expect(await catalog()).toHaveLength(1)
  }
  await expect(restore(zipSync(zip))).resolves.toEqual([])
  expect(await catalog()).toHaveLength(2)
  expect(await restore(zipSync(zip))).toEqual([id])
  expect(await restore(zipSync(zip),[id])).toEqual([])
  const state = await peer.evaluate(async ({path,id}) => (await import(path)).localRequest('/'+id,'GET'),{path,id})
  expect(state.result.attempts).toHaveLength(1)
  await peer.close()
})

async function drawer(page: Page) {
  await page.getByRole('button',{name:'设置',exact:true}).first().click()
  const region = page.getByRole('region',{name:'个人设置'})
  await region.getByText('同步',{exact:true}).click()
  return region
}

test('Settings downloads a scoped .verafolio.zip and asks before merging into an existing space', async ({page,browser}) => {
  await seed(page)
  await page.reload()
  const source = await drawer(page)
  await source.getByLabel('Astronomy · Moon').check({timeout:2000})
  const download = page.waitForEvent('download')
  await source.getByRole('button',{name:'导出所选空间'}).click()
  const zip = await download
  expect(zip.suggestedFilename()).toMatch(/\.verafolio\.zip$/)
  const buffer = await readFile(await zip.path())
  const peer = await browser.newPage({viewport:page.viewportSize()!})
  await peer.goto(page.url())
  const upload = async (data:Buffer) => (await drawer(peer)).getByLabel('导入归档').setInputFiles({
    name:'backup.verafolio.zip',mimeType:'application/zip',buffer:data,
  })
  await Promise.all([peer.waitForEvent('load'),upload(buffer)])
  await expect(peer.getByRole('option',{name:'Astronomy · Moon'})).toHaveCount(1)
  await expect(peer.getByRole('option',{name:'Unselected · Mars'})).toHaveCount(0)
  await upload(buffer)
  await expect(peer.getByRole('button',{name:'确认合并'})).toBeVisible()
  await peer.getByRole('button',{name:'取消导入'}).click()
  await peer.getByLabel('导入归档').setInputFiles({name:'bad.verafolio.zip',mimeType:'application/zip',buffer:buffer.subarray(0,25)})
  await expect(peer.getByRole('alert')).toContainText('归档')
  await peer.close()
})
