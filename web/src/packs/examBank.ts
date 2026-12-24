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

export async function detectCards(files: File[], subject: string) {
  if (!files.length || files.some(file => !/\.md$/i.test(file.name)) ||
      files.reduce((size, file) => size + file.size, 0) > 32 * 1024 ** 2) return
  const items: BankItem[] = []
  try {
    for (const file of files) {
      const card = await item(file.name, file, new Map(), subject)
      if (!card.stem) return
      items.push(card)
    }
    return items
  } catch (error) {
    if (!(error instanceof InvalidCard || error instanceof YAMLParseError || error instanceof URIError ||
      error instanceof DOMException)) throw error
  }
}

async function item(path: string, file: File, files: Files, fallbackSubject?: string) {
  const source = (await file.text()).replaceAll('\r\n', '\n')
  const parts = /^---\n([\s\S]+?)\n---\n([\s\S]*)$/.exec(source)
  const meta = parts ? parse(parts[1], { schema: 'failsafe', maxAliasCount: 0 }) : {}
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new InvalidCard('Invalid metadata')
  const body = parts?.[2] ?? source
  const structured = /^## (?:题目|题干|Question|Stem)$/im.test(body)
  const labelled = /^## (?:选项|(?:参考|官方)?答案|Options|Answer)$/im.test(body)
  if (fallbackSubject && (!structured || !(labelled || meta?.doc_type === '题目')))
    throw new InvalidCard('Not a structured card')
  const subject = meta?.科目 ?? meta?.subject ?? fallbackSubject
  if (typeof subject !== 'string' || !subject.trim()) throw new InvalidCard('Missing subject')
  const links = [...body.matchAll(/(?<!!)\[\[([^|\]]+)(?:\|.*?)?\]\]/g)].map(m => m[1])
  let material = '', solution = '', stem = '', answer = ''
  if (meta.doc_type === '题目' || structured) {
    const sections = [...body.matchAll(/^## (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)]
    const names: Record<string,string> = {
      question:'题目', stem:'题干', options:'选项', answer:'答案', solution:'解析', explanation:'解析',
    }
    for (const section of sections) {
      const name = section[1].trim().toLowerCase()
      section[1] = Object.hasOwn(names, name) ? names[name] : section[1].trim()
    }
    const content = (name: RegExp) => sections.filter(m => name.test(m[1])).map(m => m[2].trim()).join('\n')
    const first = sections.findIndex(m => /^(题目|题干|选项|作答要求|(?:参考|官方)?答案|解析|出处)$/.test(m[1]))
    if (first > 0) material = sections.slice(0,first).map(m => m[2].trim()).join('\n')
    if (fallbackSubject && sections.filter(m => /^(题目|题干)$/.test(m[1])).length !== 1)
      throw new InvalidCard('Expected one question')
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
  const module = meta.模块 ?? meta.module ?? (fallbackSubject && !parts ? '自编题' : '')
  const suspended = !answer || !stem || missingImages > 0 || !module ||
    meta.原始校验 === '待核' || !!meta.待核项?.length ||
    /待核|疑点|NO_ANSWER|STEM_MISSING|MODULE_UNRESOLVED|SOLUTION_MISALIGNED/.test(
      source.replace(/^待核项?:\s*(?:\[\]|false|否)[ \t]*$/gm, ''))
  return { path, subject, module: String(module || '模块待核'), stem, answer, solution, material,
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
