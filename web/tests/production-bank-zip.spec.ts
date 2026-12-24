import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { zipSync } from 'fflate'

test('a local ZIP rejects unsafe paths and opens nested bank cards with figures', async ({page}) => {
  await page.goto('/')
  const click = (name:string) => page.getByRole('button',{name,exact:true}).click()
  await click('新建空间')
  await page.getByLabel('学科名称').fill('408')
  await page.getByLabel('当前章节').fill('队列')
  await page.getByRole('combobox',{name:'学科包'}).selectOption('11408')
  await click('创建并进入')
  const card = await readFile('tests/banks/11408/q001.md')
  async function load(entries:Record<string,Uint8Array>) {
    await page.getByText('打开本机题库',{exact:true}).click()
    await page.getByLabel('打开题库 ZIP').setInputFiles({
      name:'bank.zip', mimeType:'application/zip', buffer:Buffer.from(zipSync(entries))
    })
  }
  await load({'../q001.md':card})
  await expect(page.getByRole('alert')).toContainText('无法读取题库 ZIP')
  await load({
    'DeepTutor-v2/DS/2030/q001.md':Buffer.from(card.toString().replace('## 题目','## 题目\n![示例](../../_assets/a.png)')),
    'DeepTutor-v2/DS/2031/q001.md':card,
    'DeepTutor-v2/_assets/a.png':await readFile('src-tauri/icons/32x32.png'),
  })
  await expect(page.getByLabel('题序')).toHaveAttribute('max','2')
  await expect(page.getByRole('img',{name:'a.png'})).toBeVisible()
  await click('下一题')
  await expect(page.getByText(/2031\/q001/)).toBeVisible()
})
