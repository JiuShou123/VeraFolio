import test from 'node:test'
import assert from 'node:assert/strict'
import { importBank } from '../src/packs/examBank.ts'

const card = `---
paper_id: XC-2030
科目: 行测
模块: 资料分析
答案: A
待核项: []
---
# 标题
**关联材料**：[[XC-2030-m01|材料 1]]
<details><summary>本题材料</summary>
合计 30。
</details>
增长多少？ ![](../../_assets/chart.png)
**A.** 5 **B.** 7
<details>
<summary>答案与解析</summary>
**答案**：A
相减得出。
</details>
---
[[_考点/增长|增长]]`

test('LocalVault bank import separates folded solutions, material, topic links and figures', async () => {
  const path = 'Obsidian-v2/行测/2030/XC-2030-q001.md'
  const files = new Map([[path, new File([card], 'q001.md')],
    ['Obsidian-v2/_assets/chart.png', new File(['image'], 'chart.png')]])
  const {items:[q]} = await importBank(files)
  assert.equal(q.subject, '行测')
  assert.match(q.stem, /增长多少/)
  assert.doesNotMatch(q.stem, /答案|相减|合计/)
  assert.equal(q.material, '合计 30。')
  assert.deepEqual(q.links, ['XC-2030-m01', '_考点/增长'])
  assert.deepEqual(q.assets, ['Obsidian-v2/_assets/chart.png'])
  assert.equal(q.answer, 'A')
  assert.match(q.solution, /相减得出/)
  assert.equal(q.verification_status, 'unverified')
  assert.equal(q.suspended, false)
  files.set(path,new File([card.replace('[]','[待核]')],'q001.md'))
  assert.equal((await importBank(files)).items[0].suspended, true)
})

test('DeepTutor sections isolate source keys and hold suspect items out of grading', async () => {
  const flags = ['NO_ANSWER', 'STEM_MISSING', 'MODULE_UNRESOLVED', 'SOLUTION_MISALIGNED', '疑点', '待核']
  const files = new Map([...flags, ''].map((flag, i) => [`DeepTutor-v2/XC/XC-2030/q00${i}.md`, new File([
    `---\ndoc_type: 题目\n科目: 行测\n模块: 数量关系\n---\n## 材料 1\n十个\n## 题目\n余几？\n## 选项\nA. 1 B. 2\n## 参考答案\nB\n## 解析\n相减\n## 出处\n${flag}`,
  ], 'q.md')]))
  const {items} = await importBank(files)
  for (const q of items.slice(0, -1)) {
    assert.equal(q.verification_status, 'unverified')
    assert.ok(q.suspended)
  }
  const q = items.at(-1)!
  assert.equal(q.stem, '余几？\nA. 1 B. 2')
  assert.equal(q.material, '十个')
  assert.equal(q.answer, 'B')
  assert.equal(q.solution, '相减')
  assert.equal(q.suspended, false)
})

test('DeepTutor preserves the original review status even with a plausible answer', async () => {
  const statuses = ['原始校验: 待核', '原始校验: "\\u5f85\\u6838"', '原始校验: 已核\n待核项: ["NO_KEY"]',
    '原始校验: 未核', '原始校验: 已核']
  const files = new Map(statuses.map((status,i) => ['q00'+i+'.md',new File([
    '---\ndoc_type: 题目\n科目: 行测\n模块: 数量关系\n'+status+'\n---\n## 题目\n相加\n## 参考答案\nB',
  ],'q.md')]))
  const {items} = await importBank(files)
  assert.deepEqual(items.map(q => q.suspended), [true,true,true,false,false])
  assert.ok(items.every(q => q.verification_status === 'unverified'))
})

test('Missing stems and absent local assets cannot disclose or activate a key', async () => {
  const source = '---\ndoc_type: 题目\n科目: 408\n模块: 选择\n---\n## 选项\nA B\n## 参考答案\nprivate key\n## 出处\nbook'
  const {items:[broken,missing]} = await importBank(new Map([
    ['q001.md',new File([source],'q001.md')],
    ['q002.md',new File([card],'q002.md')],
  ]))
  assert.equal(broken.suspended,true)
  assert.doesNotMatch(broken.material + broken.stem, /private key/)
  assert.equal(missing.suspended,true)
  assert.equal(missing.missingImages,1)
})
