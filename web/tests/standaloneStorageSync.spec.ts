import { expect, test, type Page } from '@playwright/test'
import { createServer, type IncomingMessage } from 'node:http'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createHash } from 'node:crypto'

const account = 'student'
const secret = 'synthetic-storage-credential'
const path = '/src/localVault.ts'

async function service() {
  const objects = new Map<string,Buffer>()
  const methods:string[] = []
  const dirs = new Set<string>()
  const storage = { writable:true, readable:true }
  const root = '/vault/'
  const server = createServer(async (req,res) => {
    const method = req.method!
    const url = new URL(req.url!,'http://localhost')
    const key = decodeURIComponent(url.pathname.slice(root.length))
    const chunks = []
    for await (const part of req) chunks.push(part)
    const body = Buffer.concat(chunks)
    const send = (status:number, data?:string|Buffer) => {res.writeHead(status);res.end(data)}
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Methods','GET, PUT, DELETE, PROPFIND, MKCOL')
    res.setHeader('Access-Control-Allow-Headers','authorization, depth, content-type')
    if (method === 'OPTIONS') return send(204)
    if (!url.pathname.startsWith(root)) return send(404)
    methods.push(method+' '+key)
    if (req.headers.authorization !== 'Basic '+Buffer.from(account+':'+secret).toString('base64')) return send(401)
    if (method === 'MKCOL') {
      if (!storage.writable) return send(403)
      if (dirs.has(key)) return send(405)
      dirs.add(key)
      return send(201)
    }
    if (method === 'PROPFIND' && req.headers.depth === '1') {
      const items = [...objects.keys()].filter(k => k.startsWith(key))
      return send(207,'<d:multistatus xmlns:d="DAV:">'+[key,...items].map(k =>
        '<d:response><d:href>'+root+k+'</d:href></d:response>').join('')+'</d:multistatus>')
    }
    if (method === 'PUT') {
      if (!storage.writable) return send(403)
      const folder = key.slice(0,key.lastIndexOf('/')+1)
      if (folder && !dirs.has(folder)) return send(409)
      objects.set(key,body)
      return send(201)
    }
    if (method === 'DELETE') return send(objects.delete(key)?204:404)
    if (method === 'GET') {
      if (!storage.readable) return send(403)
      return objects.has(key) ? send(200,objects.get(key)) : send(404)
    }
    send(405)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const endpoint = 'http://127.0.0.1:'+(server.address() as AddressInfo).port+root
  return {objects,methods,storage,endpoint,close(){ server.close();server.closeAllConnections() }}
}

async function drawer(page: Page) {
  await page.getByRole('button',{name:'设置',exact:true}).first().click()
  const region = page.getByRole('region',{name:'个人设置'})
  await region.getByText('同步',{exact:true}).click()
  return region
}

test('WebDAV probe verifies a read after write and never sends study data before consent', async ({page}) => {
  const {objects,methods,storage,endpoint,close} = await service()
  try {
    await page.goto('/')
    const settings = await drawer(page)
    await settings.getByLabel('存储地址').fill(endpoint,{timeout:3000})
    await settings.getByLabel('WebDAV 用户名').fill(account)
    await settings.getByLabel('应用密码').fill(secret)
    const save = settings.getByRole('button',{name:'检查读写并保存'})
    storage.readable = false
    await save.click()
    await expect(settings.getByRole('alert')).toContainText('读写')
    await expect(page.getByRole('banner')).toContainText('本地独立')
    expect(objects.size).toBe(0)
    storage.readable = true
    await save.click()
    await expect(settings).toContainText('待同步')
    await expect(page.getByRole('banner')).toContainText('待同步')
    expect(objects.size).toBe(0)
    for (const method of ['MKCOL','PUT','GET','DELETE','PROPFIND'])
      expect(methods.some(s => s.startsWith(method+' '))).toBe(true)
    expect(await page.evaluate(() => JSON.stringify([localStorage,sessionStorage]))).not.toContain(secret)
    await page.reload()
    const saved = await drawer(page)
    await expect(saved.getByLabel('存储地址')).toHaveValue(endpoint.slice(0,-1))
    await expect(saved.getByLabel('应用密码')).toHaveValue('')
    await saved.getByLabel('存储地址').fill('http://unsafe.invalid')
    await saved.getByLabel('WebDAV 用户名').fill(account)
    await saved.getByLabel('应用密码').fill('rejected')
    await saved.getByRole('button',{name:'检查读写并保存'}).click()
    await expect(saved.getByRole('alert')).toBeVisible()
    await page.reload()
    await expect((await drawer(page)).getByLabel('存储地址')).toHaveValue(endpoint.slice(0,-1))
  } finally {close()}
})

async function setup(page:Page,endpoint:string) {
  const settings = await drawer(page)
  await settings.getByLabel('存储地址').fill(endpoint)
  await settings.getByLabel('WebDAV 用户名').fill(account)
  await settings.getByLabel('应用密码').fill(secret)
  await settings.getByRole('button',{name:'检查读写并保存'}).click()
  await expect(page.getByRole('banner')).toContainText('待同步')
}

async function sync(page:Page) {
  await Promise.all([page.waitForEvent('load',{timeout:12000}),
    page.getByRole('button',{name:'立即同步'}).click({timeout:3000})])
  await expect(page.getByRole('banner')).toContainText('已同步')
}

test('WebDAV peers converge after concurrent offline attempts, retry bad blobs, and transfer only deltas', async ({page,browser}) => {
  test.setTimeout(60000)
  const {endpoint,objects,methods,close} = await service()
  const peer = await browser.newPage({viewport:page.viewportSize()!})
  try {
    await page.goto('/')
    await peer.goto(page.url())
    const text = '# Moon\nLunar orbit'
    const id = await page.evaluate(async ({path,text}) => {
      const {localRequest:run} = await import(path)
      const {id} = await run('', 'POST', {subject:'Astronomy', chapter:'Moon'})
      await run('/'+id+'/documents/stream','POST',{file:new File([text],'Moon.md'),stage:async()=>{}})
      return id
    },{path,text})
    await setup(page,endpoint)
    await sync(page)
    const blob = 'blobs/'+createHash('sha256').update(text).digest('hex')
    expect(objects.get(blob)?.toString()).toBe(text)
    const first = new Map(objects)
    objects.set(blob,Buffer.of(1))
    await setup(peer,endpoint)
    await peer.getByRole('button',{name:'立即同步'}).click()
    await expect(peer.getByRole('banner')).toContainText('同步失败')
    expect(await peer.evaluate(async path => (await import(path)).localRequest('','GET'),path)).toHaveLength(1)
    objects.set(blob,Buffer.from(text))
    await sync(peer)
    for (const tab of [page,peer]) {
      await tab.context().setOffline(true)
      await tab.evaluate(async ({id,path,sheet}) => {
        const {localRequest:run} = await import(path)
        const {draft} = await run('/'+id,'PATCH',{study_mode:'direct_test'})
        await run('/'+id+'/submissions','POST',{...draft,sheet,confirm_submission:true})
        await run('/'+id,'PATCH',{study_mode:'learn_then_test'})
      },{id,path,sheet:tab===page?'√':'×'})
      await expect(tab.getByRole('banner')).toContainText('待同步')
      await tab.context().setOffline(false)
      await drawer(tab)
    }
    await Promise.all([sync(page),sync(peer)])
    for (const tab of [page,peer]) {
      await drawer(tab)
      await sync(tab)
    }
    const state = (tab:Page) => tab.evaluate(async ({path,id}) => {
      const {personal_history,personal_summary} = await (await import(path)).localRequest('/'+id,'GET')
      return {personal_history,personal_summary}
    },{path,id})
    const result = await state(page)
    expect(result.personal_history).toHaveLength(2)
    expect(await state(peer)).toEqual(result)
    for (const [name,bytes] of first) expect(objects.get(name)).toEqual(bytes)
    expect(methods.filter(m => m.startsWith('PUT blobs/'))).toHaveLength(1)
    expect([...objects.keys()].filter(k => k.startsWith('segments/')).length).toBeGreaterThanOrEqual(3)
    expect(Buffer.concat([...objects.values()]).toString()).not.toContain(secret)
    methods.length = 0
    await drawer(page)
    await sync(page)
    expect(methods.filter(m => /^(PUT|GET) (blobs|segments)\//.test(m))).toEqual([])
    await page.evaluate(async ({id,path}) => (await import(path)).localRequest('/'+id,'DELETE'),{id,path})
    for (const tab of [page,peer]) {
      await drawer(tab)
      await sync(tab)
      await expect(tab.getByRole('option',{name:'Astronomy · Moon'})).toHaveCount(0)
    }
  } finally {close();await peer.close()}
})
