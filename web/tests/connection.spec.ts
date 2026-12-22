import { expect, test, type Page } from '@playwright/test'

const server = 'http://127.0.0.1:' + process.env.OPENMIND_AUTH_PORT

async function switchServer(page: Page, address: string) {
  await page.getByText('连接设置', { exact: true }).click()
  await page.getByLabel('Server URL').fill(address)
  const token = page.getByLabel('ACCESS_TOKEN')
  await expect(token).toHaveValue('')
  if (address === server) await token.fill(process.env.OPENMIND_TEST_AUTH_TOKEN!)
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: '检查并连接' }).click(),
  ])
}

test('connection settings recover from a failed start and check credentials before switching', async ({
  page,
}, info) => {
  await page.route('**/api/spaces', (route) => route.abort('connectionrefused'), { times: 1 })
  await page.goto('/')
  const address = page.getByLabel('Server URL')
  const token = page.getByLabel('ACCESS_TOKEN')
  await expect(address).toBeVisible()
  await address.fill(server + '/')
  await expect(token).toHaveAttribute('type', 'password')
  await token.fill('wrong')
  const connect = page.getByRole('button', { name: '检查并连接' })
  await connect.click()
  await expect(page.getByText('访问令牌无效，请检查 ACCESS_TOKEN。')).toBeVisible()
  await page.screenshot({ path: info.outputPath('connection-check.png') })
  await token.fill(process.env.OPENMIND_TEST_AUTH_TOKEN!)
  const catalog = page.waitForResponse(server + '/api/spaces')
  await connect.click()
  await expect(page.getByRole('banner')).toContainText('408')
  expect((await catalog).ok()).toBe(true)
  await page.reload()
  await expect(page.getByRole('banner')).toContainText('408')
  await page.getByText('连接设置', { exact: true }).click()
  await expect(address).toHaveValue(server)
})

test('different servers with the same Space ID isolate offline drafts and catalog deletion', async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '直接测' }).click()
  const sheet = page.getByLabel('批量作答')
  await page.route('**/draft', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await sheet.fill('D,?,A')
  await expect(page.getByRole('status')).toContainText('尚未保存')

  await switchServer(page, server)
  await expect(page.getByRole('banner')).toContainText('408')
  await page.route(server + '/api/spaces', (route) => route.abort('internetdisconnected'), { times: 1 })
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('无法打开学习空间')
  await expect(sheet).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: '直接测' }).click()
  await sheet.fill('跳,C')
  await expect(page.getByRole('status')).toHaveText('已保存')
  const fresh = await context.newPage()
  await fresh.goto('/')
  await expect(fresh.getByRole('alert')).toContainText('访问令牌无效')
  await expect(fresh.getByLabel('批量作答')).toHaveCount(0)
  await fresh.close()
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
  await page.route(server + '/api/spaces', async (route) => {
    await route.fulfill({ response: await route.fetch(), json: [] })
  }, { times: 1 })
  await page.reload()
  await expect(page.getByRole('heading', { name: '新建学习空间' })).toBeVisible()

  await page.route(baseURL + '/api/spaces', (route) => route.abort('internetdisconnected'), { times: 1 })
  const check = page.waitForRequest(baseURL + '/api/health')
  await switchServer(page, baseURL!)
  expect(await (await check).headerValue('authorization')).toBeNull()
  await expect(sheet).toHaveValue('D,?,A')
  await expect(page.getByRole('status')).toContainText('尚未保存')
  await page.getByRole('button', { name: '重试保存' }).click()
  await expect(page.getByRole('status')).toHaveText('已保存')
  await expect(page.getByText(/离线作答中/)).toHaveCount(0)
  await page.getByRole('button', { name: '回到讲解' }).click()
  await expect(page.getByRole('navigation', { name: '本章目录' })).toBeVisible()
})
