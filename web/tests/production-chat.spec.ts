import { expect, test } from '@playwright/test'

test('An unconfigured chat opens model settings without sending or losing the draft', async ({ page }) => {
  const sent: string[] = []
  await page.route('**/chat/completions', route => {
    sent.push(route.request().url())
    return route.abort()
  })
  await page.goto('/')
  const input = page.getByRole('textbox', { name: '输入问题' })
  await expect(input).toHaveValue('')
  await input.fill('读书笔记')
  await input.press('Enter')
  await expect(page.getByLabel('服务地址')).toBeVisible()
  await page.getByRole('button', { name: '关闭设置' }).click()
  await expect(input).toHaveValue('读书笔记')
  expect(sent).toEqual([])
})

async function configure(page: import('@playwright/test').Page, url = 'https://tutor.invalid/v1') {
  await page.getByLabel('服务地址').fill(url)
  await page.getByLabel('主模型', { exact: true }).fill('tutor')
  await page.getByLabel('任务模型', { exact: true }).fill('helper')
  await page.getByRole('button', { name: '检查并保存' }).click()
  await expect(page.getByText('连接成功，已保存。')).toBeVisible()
  await page.getByRole('button', { name: '关闭设置' }).click()
}

test('Home shares only the reviewed conversation, once, and keeps the reply on this device', async ({ page }) => {
  const requests: {model: string, messages: {role: string, content: string}[]}[] = []
  await page.route('https://tutor.invalid/v1/chat/completions', route => {
    const body = route.request().postDataJSON()
    const probe = body.messages[0].content === 'Reply OK'
    if (!probe) requests.push(body)
    return route.fulfill({json: {choices: [{message: {content: probe ? 'OK' : '## 反馈\n\n**第一步**\n\n- 阅读'}}]}})
  })
  await page.goto('/')
  const input = page.getByRole('textbox', { name: '输入问题' })
  await input.fill('整理笔记')
  await input.press('Enter')
  await configure(page)
  const preview = page.getByRole('region', { name: '外发预览' })
  await input.press('Enter')
  await expect(preview).toContainText('https://tutor.invalid/v1')
  await expect(preview).toContainText('整理笔记')
  await preview.getByRole('button', { name: '取消' }).click()
  await expect(input).toHaveValue('整理笔记')
  expect(requests).toEqual([])
  await input.press('Enter')
  const messages = await preview.getByRole('listitem').allTextContents()
  await preview.getByRole('button', { name: '仅发送这一次' }).click()
  await expect(page.getByRole('heading', { name: '反馈' })).toBeVisible()
  expect(requests).toHaveLength(1)
  expect(requests[0]).toMatchObject({model:'tutor', stream:true})
  expect(requests[0].messages).toEqual([
    {role: 'system',content: messages[0]}, {role: 'user', content:'整理笔记'},
  ])
  await input.fill('复习')
  await input.press('Enter')
  await expect(preview).toContainText('第一步')
  await expect(preview).toContainText('复习')
  await page.reload()
  if (page.viewportSize()!.width === 360) await page.getByRole('button', { name: '展开侧栏' }).click()
  await page.getByRole('button', { name: /整理笔记/ }).click()
  await expect(page.getByRole('heading', { name: '反馈' })).toBeVisible()
  expect(requests).toHaveLength(1)
})

test('Composer uses the chosen mode and model and includes only text added by the learner', async ({page}) => {
  await page.route('https://tutor.invalid/v1/chat/completions', route =>
    route.fulfill({json: {choices: [{message: {content:'OK'}}]}}))
  await page.goto('/')
  const input = page.getByRole('textbox', { name: '输入问题' })
  await page.getByRole('button', { name: '解题', exact: true }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await input.fill('过程')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', {name:'添加文本文件'}).click()
  await (await chooser).setFiles({ name:'notes.md', mimeType:'text/markdown', buffer:Buffer.from('本机笔记') })
  await expect(input).toHaveValue('过程\n本机笔记')
  await page.getByRole('button', { name: '预览外发' }).click()
  await configure(page)
  await page.getByRole('combobox',{name:'对话模型'}).selectOption('task')
  await page.getByRole('combobox',{name:'回答偏好'}).selectOption('brief')
  await input.press('Enter')
  const preview = page.getByRole('region', { name: '外发预览' })
  await expect(preview).toContainText('helper')
  await expect(preview).toContainText('解题')
  await expect(preview).toContainText('简洁')
  await expect(preview).toContainText('本机笔记')
  await input.fill('更改')
  await expect(preview).toHaveCount(0)
  await expect(page.getByRole('button', {name:'研究', exact:true})).toBeInViewport()
})

test('A provider change invalidates a reviewed request and leaves the draft for a fresh preview', async ({ page }) => {
  let sends = 0
  await page.route('**/chat/completions', route => {
    if (route.request().postDataJSON().messages[0].content !== 'Reply OK') sends++
    return route.fulfill({json: {choices: [{message: {content: 'OK'}}]}})
  })
  await page.goto('/')
  const input = page.getByRole('textbox', { name: '输入问题' })
  await input.fill('我自己的问题')
  await input.press('Enter')
  await configure(page)
  await input.press('Enter')
  await page.getByRole('button',{ name:'模型设置' }).click()
  await configure(page,'https://second.invalid/v1')
  await page.getByRole('button',{name:'仅发送这一次'}).click()
  await expect(page.getByRole('alert')).toContainText('重新预览')
  await expect(input).toHaveValue('我自己的问题')
  await input.press('Enter')
  await expect(page.getByRole('region',{name:'外发预览'})).toContainText('https://second.invalid/v1')
  expect(sends).toEqual(0)
})

test('English mode choices fit the display and output language stays independent', async ({page}, info) => {
  await page.route('**/chat/completions', route => route.fulfill({json:{choices:[{message:{content:'OK'}}]}}))
  await page.goto('/')
  await page.getByRole('button',{name:'模型设置'}).click()
  await configure(page)
  await page.getByRole('button',{name:'模型设置'}).click()
  await page.getByRole('button',{name:'通用',exact:true}).click()
  await page.getByLabel('界面语言').selectOption('en-US')
  await page.getByRole('button',{name:'Close settings'}).click()
  await page.getByRole('button',{name:'Research',exact:true}).click()
  const preference = page.getByRole('combobox',{name:'Response preference'})
  await preference.selectOption('detail')
  await expect(preference).toBeInViewport({ratio:1})
  await page.screenshot({path:info.outputPath('en.png')})
  await page.getByRole('textbox',{name:'Message'}).fill('check')
  await page.getByRole('button',{name:'Preview request'}).click()
  await expect(page.getByRole('region',{name:'Request preview'})).toContainText('请用中文回答。')
})
test('Independent follow-ups in two tabs keep both replies and never disclose the other draft', async ({page, context}, info) => {
  await context.route('**/chat/completions', route => {
    const content = route.request().postDataJSON().messages.at(-1).content
    return route.fulfill({json:{ choices:[{message:{content: '答复' + content}}] }})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'模型设置'}).click()
  await configure(page)
  async function prepare(tab: typeof page, text:string) {
    const input = tab.getByRole('textbox',{ name:'输入问题' })
    await input.fill(text)
    await input.press('Enter')
    await expect(tab.getByRole('region',{ name:'外发预览' })).toContainText(text)
  }
  async function send(tab: typeof page, text:string) {
    await tab.getByRole('button',{ name:'仅发送这一次' }).click()
    await expect(tab.getByText('答复' + text, {exact:true})).toBeVisible()
  }
  await prepare(page, '会话')
  await send(page, '会话')
  const other = await context.newPage()
  await other.goto('/')
  if (info.project.name === 'mobile') await other.getByRole('button', {name:'展开侧栏'}).click()
  await other.getByRole('button',{name:'会话',exact:true}).click()
  await prepare(page, '甲')
  await prepare(other, '乙')
  await send(page,'甲')
  await expect(other.getByRole('region',{name:'外发预览'})).not.toContainText('甲')
  await send(other,'乙')
  if (info.project.name === 'mobile') await other.getByRole('button', {name:'展开侧栏'}).click()
  await expect(other.getByRole('button',{name:/会话/})).toHaveCount(2)
})

test('Streaming on Home keeps all local turns, limits the shared context and requires backup approval', async ({page}, info) => {
  const calls: {model:string; messages:{role:string; content:string}[]}[] = []
  let release: ()=>void
  const wait = new Promise<void>(resolve=>{release=resolve})
  await page.route('https://*.invalid/**', async route=>{
    const body = route.request().postDataJSON()
    if (body.messages[0].content==='Reply OK')
      return route.fulfill({json:{choices:[{message:{content:'OK'}}]}})
    calls.push(body)
    if (body.model === 'tutor') return route.fulfill({status:503})
    if (calls.length === 2) await wait
    const usage = {prompt_tokens:128, completion_tokens:64, prompt_cache_hit_tokens:18}
    const prefix = calls.length===2 ? 'data: '+JSON.stringify({choices:[{delta:{content:'secret'}}]})+'\n\n' : ''
    const content = (prefix ? '' : '<think>secret')+'</think>返回 ' + (calls.length-1) + '<Thinking>hidden'
    return route.fulfill({contentType:'text/event-stream', body:prefix+'data: ' +
      JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}],usage}) + '\n\ndata: [DONE]\n\n'})
  })
  await page.goto('/')
  const button = (name:string)=>page.getByRole('button',{name,exact:true})
  await button('模型设置').click()
  await button('添加备用模型').click()
  await page.getByLabel('备用地址').fill('https://backup.invalid/v1')
  await page.getByLabel('模型名称').fill('spare')
  await configure(page)
  const input = page.getByRole('textbox',{name:'输入问题'})
  const preview = page.getByRole('region',{name:'外发预览'})
  const check = preview.getByRole('checkbox',{name:/spare/})
  for (let i=1;i<=6;i++) {
    if (i===2) await button('预览追问').click()
    else {
      await input.fill('提问 ' + i)
      await input.press('Enter')
    }
    await expect(check).not.toBeChecked()
    await expect(preview).toContainText('提问 ' + i)
    await expect(preview.getByRole('listitem')).toHaveCount(2+2*Math.min(4,i-1))
    if (i===6) await expect(preview).not.toContainText('提问 1')
    await check.check()
    await button('仅发送这一次').click()
    if (i===1) {
      const next = page.getByLabel('下一条追问')
      await next.fill('提问 2')
      await next.press('Enter')
      await expect(page.getByText('等待回答')).toBeVisible()
      release!()
    }
    await expect(page.getByText('返回 ' + i,{exact:true})).toBeVisible()
    await expect(input).toHaveValue('')
    await expect(page.getByRole('main')).not.toContainText(/secret|hidden/)
    expect(calls).toHaveLength(i+1)
  }
  expect(calls.map(call=>call.model)).toEqual(['tutor',...Array(6).fill('spare')])
  expect(JSON.stringify(calls)).not.toMatch(/secret|hidden/)
  await page.reload()
  if (info.project.name==='mobile') await button('展开侧栏').click()
  await button('提问 1').click()
  await expect(page.getByText('返回 1',{exact:true})).toBeVisible()
  await expect(page.getByText('返回 6',{exact:true})).toBeVisible()
  await input.focus()
  await input.press('Alt+ArrowUp')
  await expect(page.getByText('提问 6',{exact:true})).toBeFocused()
  await page.screenshot({path:info.outputPath('home-turns.png')})
})

test('Separate conversations keep clarification choices and pending drafts private even with reused call ids', async ({page}, info) => {
  let resume: ()=>void
  const wait = new Promise<void>(resolve=>{resume=resolve})
  const calls: string[] = []
  await page.route('https://tutor.invalid/**',async route=>{
    const request = route.request().postDataJSON()
    if (!request.stream) return route.fulfill({json:{choices:[{message:{content:'OK'}}]}})
    const prompt = request.messages.at(-1).content
    calls.push(prompt)
    if (prompt === '继续') await wait
    if (prompt === '1. 选用实例') return route.fulfill({json:{choices:[{message:{content:'已记录'}}]}})
    const question = {id:'unit', prompt:prompt+'怎么学', options:['举例','图示'], multi_select:false, allow_free_text:true}
    const delta = {tool_calls:[{index:0,id:'choice',type:'function',function:{
      name:'ask_user',arguments:JSON.stringify({questions:[question]}),
    }}]}
    return route.fulfill({contentType:'text/event-stream',body:'data: '+
      JSON.stringify({choices:[{delta,finish_reason:'tool_calls'}]})+'\n\ndata: [DONE]\n\n'})
  })
  await page.goto('/')
  const button = (name:string)=>page.getByRole('button',{name,exact:true})
  await button('模型设置').click()
  await configure(page)
  const input = page.getByRole('textbox',{name:'输入问题'})
  async function send(text:string) {
    await input.fill(text)
    await input.press('Enter')
    await button('仅发送这一次').click()
  }
  async function select(name:string) {
    if (info.project.name==='mobile') await button('展开侧栏').click()
    await button(name).click()
    await expect(page.getByRole('group',{name:name+'怎么学'})).toBeVisible()
  }
  await send('第一章')
  await expect(page.getByLabel('自行填写')).toBeVisible()
  await button('开始新对话').click()
  await send('第二章')
  await page.getByLabel('自行填写').fill('第二章草稿')
  await select('第一章')
  await expect(page.getByLabel('自行填写')).toHaveValue('')
  await send('继续')
  await page.getByLabel('下一条追问').fill('第一章追问草稿')
  await expect.poll(()=>calls).toHaveLength(3)
  await select('第二章')
  resume!()
  await expect(page.getByLabel('下一条追问')).toHaveCount(0)
  await expect(input).toHaveValue('')
  expect(calls).toEqual(['第一章','第二章','继续'])
  await page.getByLabel('自行填写').fill('选用实例')
  await button('提交选择').click()
  await button('预览追问').click()
  await button('仅发送这一次').click()
  await expect(page.getByText('已记录',{exact:true})).toBeVisible()
  await page.reload()
  if (info.project.name==='mobile') await button('展开侧栏').click()
  await button('第二章').click()
  await expect(page.getByRole('definition')).toHaveText('选用实例')
  await expect(page.getByLabel('自行填写')).toHaveCount(0)
  await input.fill('复习')
  await input.press('Enter')
  const preview = page.getByRole('region',{name:'外发预览'})
  await expect(preview.getByRole('listitem').filter({hasText:'选用实例'})).toHaveCount(1)
  await expect(preview).not.toContainText('草稿')
  expect(calls).toEqual(['第一章','第二章','继续','1. 选用实例'])
})
