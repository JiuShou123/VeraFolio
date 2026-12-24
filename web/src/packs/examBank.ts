import { parse, YAMLParseError } from 'yaml'

type Files = Map<string, File>
export type BankItem = Awaited<ReturnType<typeof item>>
class InvalidCard extends Error {}

function images(path: string, text: string, files: Files) {
  const assets: string[] = []
  let references = 0
  for (const [, ref, wiki] of text.matchAll(/!\[[^\]]*\]\(([^)]+)\)|!\[\[([^|\]]+)(?:\|.*?)?\]\]/g)) {
    references++
    const relative = (ref ?? wiki).replaceAll('\\', '/')
    if (/^[a-z]+:|^\/|[\0]/i.test(relative)) continue
    const key = decodeURI(new URL(relative, 'file:///' + path).pathname.slice(1))
    const asset = files.has(key) ? key : path.split('/')[0] + '/' + relative
    if (files.has(asset) && /\.(png|jpe?g|gif|webp|bmp)$/i.test(asset)) assets.push(asset)
  }
  return {assets, missingImages: references - assets.length}
}

async function item(path: string, file: File, files: Files) {
  const source = (await file.text()).replaceAll('\r\n', '\n')
  const parts = /^---\n([\s\S]+?)\n---\n([\s\S]*)$/.exec(source)
  if (!parts) throw new InvalidCard('Missing frontmatter')
  const meta = parse(parts[1], { schema: 'failsafe', maxAliasCount: 0 })
  if (typeof meta?.科目 !== 'string' || !meta.科目.trim()) throw new InvalidCard('Missing subject')
  const body = parts[2]
  const links = [...body.matchAll(/(?<!!)\[\[([^|\]]+)(?:\|.*?)?\]\]/g)].map(m => m[1])
  let material = '', solution = '', stem = '', answer = ''
  if (meta.doc_type === '题目' || /^## 题目$/m.test(body)) {
    const sections = [...body.matchAll(/^## (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)]
    const content = (name: RegExp) => sections.filter(m => name.test(m[1])).map(m => m[2].trim()).join('\n')
    const first = sections.findIndex(m => /^(题目|题干|选项|作答要求|(?:参考|官方)?答案|解析|出处)$/.test(m[1]))
    if (first > 0) material = sections.slice(0,first).map(m => m[2].trim()).join('\n')
    if (content(/^(题目|题干)$/)) stem = content(/^(题目|题干|选项|作答要求)$/)
    answer = content(/^(参考|官方)?答案$/)
    solution = content(/^解析$/)
  } else {
    stem = body.split('\n---')[0].replace(/^# .+\n|^\*\*关联材料\*\*.*$/gm, '')
      .replace(/<details[^>]*>\s*<summary>(.*?)<\/summary>([\s\S]*?)<\/details>/gi, (_, label, text) => {
        if (/材料/.test(label)) material += text.trim()
        if (/答案|解析/.test(label)) solution += text.trim()
        return ''
      }).trim()
    answer = solution.match(/\*\*答案\*\*[：:]\s*(.+)/)?.[1]?.trim() || String(meta.答案 ?? '')
  }
  const {assets, missingImages} = images(path, stem + material, files)
  const suspended = !answer || !stem || missingImages > 0 || !meta.模块 ||
    meta.原始校验 === '待核' || !!meta.待核项?.length ||
    /待核|疑点|NO_ANSWER|STEM_MISSING|MODULE_UNRESOLVED|SOLUTION_MISALIGNED/.test(
      source.replace(/^待核项?:\s*(?:\[\]|false|否)[ \t]*$/gm, ''))
  return { path, subject: String(meta.科目), module: String(meta.模块 ?? '模块待核'), stem, answer, solution, material,
    links, assets, missingImages, verification_status: 'unverified' as const, suspended }
}

export async function importBank(files: Files, report?: (count:number,total:number) => void) {
  const questions = [...files].filter(([path]) => /(?:^|[-/])q\d+\.md$/i.test(path))
  questions.sort(([a],[b]) => a < b ? -1 : 1)
  const items: BankItem[] = []
  const skipped: string[] = []
  report?.(0,questions.length)
  for (let i = 0; i < questions.length; i += 32) {
    const batch = await Promise.allSettled(questions.slice(i, i + 32).map(([path,file]) => item(path,file,files)))
    batch.forEach((result,j) => {
      if (result.status === 'fulfilled') items.push(result.value)
      else if (result.reason instanceof InvalidCard || result.reason instanceof YAMLParseError ||
          result.reason instanceof URIError || result.reason instanceof DOMException) skipped.push(questions[i+j][0])
      else throw result.reason
    })
    report?.(items.length + skipped.length,questions.length)
  }
  if (!items.length) throw new Error('No question cards')
  return {items,skipped}
}

export async function readBankZip(file: File) {
  if (file.size > 256 * 1024 ** 2) throw new Error('Bank archive too large')
  const { unzipSync } = await import('fflate')
  const files: Files = new Map()
  const names = new Set<string>()
  let expanded = 0
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({name, originalSize}) {
      expanded += originalSize
      if (names.size >= 50000 || expanded > 256 * 1024 ** 2 || names.has(name) ||
          /(?:^|\/)\.\.?(?:\/|$)|^\/|[\\:\0]|^__proto__$/.test(name)) throw new Error('Invalid bank archive')
      names.add(name)
      return /(?:^|[-/])q\d+\.md$|\.(?:png|jpe?g|gif|webp|bmp)$/i.test(name)
    }
  })
  for (const [path, bytes] of Object.entries(entries)) {
    const key = path.includes('/') ? path : 'bank/' + path
    if (files.has(key)) throw new Error('Duplicate bank entry')
    files.set(key, new File([bytes.slice()], path.split('/').pop()!))
  }
  return files
}
