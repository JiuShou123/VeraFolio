import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('Linux bank picker reads nested cards and keeps the current response on cancel', async ({page}) => {
  await page.goto('/')
  const button = (name:string) => page.getByRole('button',{name,exact:true})
  await button('新建空间').click()
  await page.getByLabel('学科名称').fill('408')
  await page.getByLabel('当前章节').fill('队列')
  await page.getByRole('combobox',{name:'学科包'}).selectOption('11408')
  await button('创建并进入').click()
  await page.getByText('打开本机题库').waitFor()
  await page.evaluate(card => {
    Object.defineProperty(navigator, 'userAgent', {value:'Linux x86_64'})
    let first = true
    Object.assign(window,{isTauri:true,__TAURI_INTERNALS__:{
      async invoke(command:string, args:{path:string;options:{directory:boolean;recursive:boolean}}) {
        if (command === 'plugin:dialog|open' && args.options.directory && args.options.recursive) {
          if (!first) return null
          first = false
          return '/bank'
        }
        if (command === 'plugin:fs|read_dir' && args.path === '/bank/')
          return [{name:'DS',isDirectory:true},{name:'link',isDirectory:true,isSymlink:true}]
        if (command === 'plugin:fs|read_dir' && args.path === '/bank/DS/') return [{name:'q001.md',isFile:true}]
        if (command === 'plugin:fs|stat') return {size:card.length}
        if (command === 'plugin:fs|read_file' && args.path === '/bank/DS/q001.md') return new TextEncoder().encode(card)
        throw new Error(command)
      }
    }})
  },await readFile('tests/banks/11408/q001.md','utf8'))
  await button('阅读教材').click()
  await button('专项练习').click()
  await page.getByText('打开本机题库').click()
  await button('选择题库文件夹').click()
  await expect(page.getByText(/容量为 5/)).toBeVisible()
  await page.getByLabel('我的作答').fill('B')
  await page.getByText('更换本机题库').click()
  await button('选择题库文件夹').click()
  await expect(button('选择题库文件夹')).toBeEnabled()
  await expect(page.getByLabel('我的作答')).toHaveValue('B')
})
