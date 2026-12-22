import { expect, test } from '@playwright/test'

const server = 'http://127.0.0.1:' + process.env.OPENMIND_AUTH_PORT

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
