import { expect, test } from '@playwright/test'
import { openPane } from './nav'

test('LocalVault ranks lexically related units across reload and excludes pages before ranking', async ({ page }) => {
  await page.goto('/')
  const space = await page.evaluate(async () => {
    const { localRequest } = await import('../src/localVault.ts')
    const { id } = await localRequest<{id:string}>('', 'POST', { subject:'Geometry', chapter:'Angles' })
    for (const space of [id, '00000000-0000-4000-8000-000000000408']) {
      const path = '/' + space + '/documents'
      const doc = await localRequest<{id:string}>(path, 'POST', { name:'Notes', text:'Alpha Beta\n\nBeta Alpha Secret' })
      await localRequest(path + '/' + doc.id, 'PATCH', { excluded_pages:[2] })
    }
    return '/' + id
  })
  await page.reload()
  const data = await page.evaluate(async space => {
    const { localRequest } = await import('../src/localVault.ts')
    const results = await localRequest(space + '/search', 'POST', { query:'Beta Alpha' })
    const manifest = await localRequest(space + '/retrieval', 'GET')
    return { results, manifest }
  }, space)
  expect(data.results).toEqual([expect.objectContaining({ page:1, passage:'Alpha Beta' })])
  expect(data.manifest).toMatchObject({ count:1, documents:[{ name:'Notes', units:2, parse_status:'ok' }],
    active:{ backend:'sqlite', provider:'local' }, index_health:'ready' })
})

test('standalone settings preview, validate and atomically publish external indexes', async ({ page }) => {
  let broken = true
  const inputs: string[][] = []
  await page.route('https://vectors.example/**', route => {
    const body = route.request().postDataJSON()
    if (!body.input) return route.fulfill({ json:{ choices:[{ message:{ content:'OK' } }] } })
    inputs.push(body.input)
    const embedding = broken && body.input[0] !== 'OK' ? [1] : [1,2,3]
    return route.fulfill({ json:{ data:body.input.map((_:string,index:number) => ({index,embedding})) } })
  })
  await page.goto('/')
  const click = (name:string) => page.getByRole('button', { name, exact:true }).first().click()
  await openPane(page, '资料与目录')
  await click('粘贴文字')
  await page.getByLabel('资料名称').fill('Notes')
  await page.getByLabel('资料正文').fill('Alpha Beta')
  await click('导入文字')
  await expect(page.getByText('已导入，请核对学习范围。')).toBeVisible()
  await click('设置')
  const panel = page.getByRole('region', {name:'个人设置'})
  await panel.getByText('中间件', {exact:true}).click()
  await panel.getByLabel('服务地址').fill('https://vectors.example/v1')
  await panel.getByLabel('主模型').fill('study')
  await panel.getByLabel('任务模型').fill('fast')
  await panel.getByLabel('嵌入模型').fill('semantic')
  await click('检查并保存')
  await expect(panel.getByText('需要重建索引')).toBeVisible()
  await click('重建索引')
  await expect(panel.getByRole('blockquote')).toHaveText('Alpha Beta')
  expect(inputs).toEqual([['OK']])
  await click('授权并重建')
  await expect(panel.getByRole('alert')).toContainText('旧索引已保留')
  broken = false
  await click('重建索引')
  await click('授权并重建')
  await expect(panel.getByText('索引就绪', {exact:true})).toBeVisible()
  await expect(panel.getByRole('list',{name:'能力就绪矩阵'})).toContainText('向量检索就绪')
  await expect(panel.getByText(/当前索引.*semantic.*3/)).toBeVisible()
  await click('应用检索设置')
  await expect(panel.getByText('索引就绪', {exact:true})).toBeVisible()
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await click('关闭设置')
  await openPane(page, '资料与目录')
  await page.getByLabel('追问资料').fill('unrelated')
  await click('查原文')
  await click('仅授权本次请求')
  await expect.poll(() => inputs.at(-1)).toEqual(['unrelated'])
})

for (const prefix of ['verafolio','openmind'])
test('LocalVault transmits only approved vectors and purges the ' + prefix + ' collection on deletion', async ({ page }) => {
  const collections: { name:string }[] = []
  const requests: string[] = []
  let point = ''
  await page.route('https://qdrant.example/**', route => {
    const req = route.request()
    requests.push(req.method() + ' ' + new URL(req.url()).pathname)
    expect(req.headers().authorization).toBeUndefined()
    expect(req.headers()['api-key']).toBe('synthetic')
    if (req.postData()) expect(req.postData()).not.toContain('private')
    if (req.method() === 'GET') return route.fulfill({json:{result:{collections}}})
    if (req.method() === 'DELETE') return route.fulfill({json:{result:true}})
    const data = req.postDataJSON()
    if (data.points) {
      expect(data.points[0].vector).toHaveLength(512)
      point = data.points[0].id
      const name = new URL(req.url()).pathname.split('/')[2]
      collections.push({name:name.replace(/^verafolio_/,prefix+'_')})
      return route.fulfill({json:{result:{status:'completed'}}})
    }
    if (data.filter) {
      expect(data.filter.must[1].has_id).toEqual([point])
      return route.fulfill({json:{result:[{id:point,score:0.98}]}})
    }
    return route.fulfill({json:{result:true}})
  })
  await page.goto('/')
  const path = await page.evaluate(async () => {
    const { localRequest } = await import('../src/localVault.ts')
    const { id } = await localRequest<{id:string}>('', 'POST', {subject:'Art', chapter:'Water'})
    return '/' + id
  })
  await page.evaluate(async path => {
    const { localRequest } = await import('../src/localVault.ts')
    await localRequest(path + '/documents', 'POST', { name:'private',text:'private text' })
    await localRequest(path + '/retrieval','PUT',{backend:'qdrant',provider:'local',address:'https://qdrant.example',secret:'synthetic'})
  },path)
  expect(requests).toEqual(['GET /collections'])
  const hits = await page.evaluate(async path => {
    const { localRequest } = await import('../src/localVault.ts')
    const { EmbeddingApproval } = await import('../src/api.ts')
    async function approved(route:string, body:object) {
      try { await localRequest(route,'POST',body) }
      catch (error) {
        if (!(error instanceof EmbeddingApproval)) throw error
        return localRequest(route,'POST',{...body,embedding_consent:error.preview})
      }
      throw new Error('No preview')
    }
    await approved(path+'/retrieval',{})
    const hits = await approved(path+'/search',{query:'unrelated'})
    return hits
  },path)
  expect(hits).toEqual([expect.objectContaining({ passage:'private text' })])
  expect(requests).toContainEqual(expect.stringMatching(/^PUT \/collections\/verafolio_/))
  expect(requests).toContain('POST /collections/' + collections[0].name + '/points/search')
  const remove = () => page.evaluate(async path => {
    const { localRequest } = await import('../src/localVault.ts')
    await localRequest(path, 'DELETE')
  }, path)
  collections.push({name:collections[0].name.replace(prefix, prefix === 'verafolio' ? 'openmind' : 'verafolio')})
  await expect(remove()).rejects.toThrow('Conflicting Qdrant collections')
  expect(requests.filter(route => route.startsWith('DELETE'))).toEqual([])
  collections.pop()
  await remove()
  expect(requests.at(-1)).toBe('DELETE /collections/' + collections[0].name)
})
