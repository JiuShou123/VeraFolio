import { unzipSync, type Unzipped } from 'fflate'

type Stage = (name: 'parsing' | 'extracting') => Promise<void>
type Figure = { hash: string; data_url: string }
type Unit = { text: string; label: string; figures: Figure[] }
type Bytes = Uint8Array<ArrayBuffer>

const utf8 = new TextDecoder('utf-8', { fatal: true })
const invalid = '文件内容不完整，请重新导出后重试。'

function xml(data: Bytes) {
  const source = utf8.decode(data)
  if (/<!ENTITY/i.test(source)) throw new Error(invalid)
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error(invalid)
  return doc
}

function attr(element: Element, name: string) {
  const value = element.getAttribute(name)
  if (!value) throw new Error(invalid)
  return value
}

function resolvePart(path: string, target: string) {
  const url = new URL(target, 'https://archive.invalid/' + path)
  if (url.origin !== 'https://archive.invalid') throw new Error(invalid)
  return decodeURIComponent(url.pathname.slice(1))
}

class Archive {
  files: Unzipped

  constructor(data: Bytes) {
    let expanded = 0
    const names = new Set<string>()
    if (data[0] !== 80 || data[1] !== 75) throw new Error(invalid)
    this.files = unzipSync(data, { filter: ({ name, originalSize }) => {
      expanded += originalSize
      if (expanded > 256 * 1024 ** 2) throw new Error('文件解压后超过 256 MB，请分卷导入。')
      if (names.has(name) || name === '__proto__') throw new Error(invalid)
      names.add(name)
      return true
    } })
  }

  read(path: string) {
    if (!Object.hasOwn(this.files, path)) throw new Error(invalid)
    return this.files[path]
  }

  relationships(path: string) {
    const links = new Map<string, string>()
    const rels = path.replace(/[^/]+$/, '_rels/$&.rels')
    if (Object.hasOwn(this.files, rels)) {
      for (const el of xml(this.read(rels)).querySelectorAll('Relationship')) {
        if (el.getAttribute('TargetMode') !== 'External')
          links.set(attr(el, 'Id'), resolvePart(path, attr(el, 'Target')))
      }
    }
    return (id: string) => {
      const target = links.get(id)
      if (!target) throw new Error(invalid)
      return target
    }
  }
}

export async function sha256(data: Bytes) {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

async function figure(data: Bytes, type: string) {
  const blob = new Blob([data], { type })
  const bitmap = await createImageBitmap(blob)
  bitmap.close()
  const hash = await sha256(data)
  const data_url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  return { hash, data_url }
}

function imageType(name: string) {
  const extension = name.split('.').at(-1)!.toLowerCase()
  if (!['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(extension))
    throw new Error('请将插图转为 PNG 或 JPEG 后重试。')
  return 'image/' + (extension === 'jpg' ? 'jpeg' : extension)
}

function word(archive: Archive) {
  const path = 'word/document.xml'
  const body = xml(archive.read(path)).querySelector(':root:is(document) > body')
  if (!body) throw new Error(invalid)
  const target = archive.relationships(path)
  const pages = [{ text: '', images: new Set<string>() }]
  for (const el of body.querySelectorAll('p, t, tab, br, pageBreakBefore, lastRenderedPageBreak, blip, imagedata')) {
    const unit = pages.at(-1)!
    switch (el.localName) {
      case 'p': unit.text += '\n'; break
      case 't': unit.text += el.textContent; break
      case 'tab': unit.text += '\t'; break
      case 'br':
        if (el.getAttribute('w:type') !== 'page') { unit.text += '\n'; break }
        pages.push({ text: '', images: new Set() })
        break
      case 'pageBreakBefore':
      case 'lastRenderedPageBreak':
        if (unit.text.trim() || unit.images.size) pages.push({ text: '', images: new Set() })
        break
      case 'blip':
        if (el.hasAttribute('r:embed')) unit.images.add(target(attr(el, 'r:embed')))
        break
      case 'imagedata': unit.images.add(target(attr(el, 'r:id'))); break
    }
  }
  return pages.map((p, i) => ({ ...p, text: p.text.trim(), label: 'Page ' + (i + 1) }))
}

function slides(archive: Archive) {
  const path = 'ppt/presentation.xml'
  const target = archive.relationships(path)
  const slides = xml(archive.read(path)).querySelectorAll('sldIdLst > sldId')
  return Array.from(slides, (slide, i) => {
    const part = target(attr(slide, 'r:id'))
    const doc = xml(archive.read(part))
    if (doc.documentElement.localName !== 'sld') throw new Error(invalid)
    const text = Array.from(doc.querySelectorAll('p'), p =>
      Array.from(p.querySelectorAll('t'), run => run.textContent).join('')).join('\n').trim()
    const images = new Set<string>()
    const pictures = [...doc.querySelectorAll('blip')].filter(el => el.hasAttribute('r:embed'))
    if (pictures.length) {
      const media = archive.relationships(part)
      for (const picture of pictures) images.add(media(attr(picture, 'r:embed')))
    }
    return { text, images, label: 'Slide ' + (i + 1) }
  })
}

function sheets(archive: Archive): Unit[] {
  const path = 'xl/workbook.xml'
  const target = archive.relationships(path)
  const strings = 'xl/sharedStrings.xml'
  const shared = Object.hasOwn(archive.files, strings)
    ? Array.from(xml(archive.read(strings)).querySelectorAll('si'), el => el.textContent) : []
  return Array.from(xml(archive.read(path)).querySelectorAll('sheets > sheet'), sheet => {
    const doc = xml(archive.read(target(attr(sheet, 'r:id'))))
    if (doc.documentElement.localName !== 'worksheet') throw new Error(invalid)
    const rows = Array.from(doc.querySelectorAll('sheetData > row'), row =>
      Array.from(row.querySelectorAll('c'), cell => {
        const value = cell.querySelector('v, is')
        if (!value) return ''
        const type = cell.getAttribute('t')
        if (type === 'b') return value.textContent === '1' ? 'True' : 'False'
        if (type !== 's') return value.textContent
        const text = shared[Number(value.textContent)]
        if (text === undefined) throw new Error(invalid)
        return text
      }).filter(Boolean).join('\t'))
    return { label: 'Sheet ' + attr(sheet, 'name'), text: rows.filter(Boolean).join('\n'), figures: [] }
  })
}

function chapters(archive: Archive): Unit[] {
  const container = xml(archive.read('META-INF/container.xml'))
  const root = container.querySelector('rootfile')
  if (!root) throw new Error(invalid)
  const path = attr(root, 'full-path')
  const book = xml(archive.read(path))
  const manifest = new Map(Array.from(book.querySelectorAll('manifest > item'),
    item => [attr(item, 'id'), attr(item, 'href')]))
  return Array.from(book.querySelectorAll('spine > itemref'), (ref, i) => {
    const href = manifest.get(attr(ref, 'idref'))
    if (!href) throw new Error(invalid)
    const body = xml(archive.read(resolvePart(path, href))).querySelector('body')
    if (!body) throw new Error(invalid)
    const text = body.children.length
      ? Array.from(body.children, el => el.textContent.trim().replace(/\s+/g, ' ')).join('\n')
      : body.textContent
    return { label: 'Chapter ' + (i + 1), text: text.trim(), figures: [] }
  })
}

function mindmap(data: Bytes, extension: string) {
  let roots: unknown[]
  if (extension === 'xmind') {
    const archive = new Archive(data)
    if (Object.hasOwn(archive.files, 'content.json')) {
      const sheets: unknown = JSON.parse(utf8.decode(archive.read('content.json')))
      if (!Array.isArray(sheets)) throw new Error(invalid)
      roots = sheets.map(sheet => sheet.rootTopic)
    } else roots = [...xml(archive.read('content.xml')).querySelectorAll('sheet > topic')]
  } else roots = [...xml(data).querySelectorAll(extension === 'mm' ? 'map > node' : 'opml > body > outline')]

  const units: Unit[] = []
  const stack = roots.reverse().map(node => ({ node, prefix: '' }))
  while (stack.length) {
    const { node, prefix } = stack.pop()!
    let title: unknown
    const children: unknown[] = []
    if (node instanceof Element) {
      if (node.localName === 'topic') {
        title = node.querySelector(':scope > title')?.textContent
        children.push(...node.querySelectorAll(':scope > children > topics > topic'))
      } else {
        title = node.localName === 'node' ? node.getAttribute('TEXT')
          : node.getAttribute('text') ?? node.getAttribute('title')
        children.push(...node.querySelectorAll(':scope > ' + node.localName))
      }
    } else {
      if (!node || typeof node !== 'object' || !('title' in node)) throw new Error(invalid)
      title = node.title
      if ('children' in node) {
        if (!node.children || typeof node.children !== 'object') throw new Error(invalid)
        for (const group of Object.values(node.children)) {
          if (!Array.isArray(group)) throw new Error(invalid)
          children.push(...group)
        }
      }
    }
    if (typeof title !== 'string' || !title.trim()) throw new Error('请为思维导图节点填写标题后重试。')
    const text = prefix + title.trim().replace(/\s+/g, ' ')
    units.push({ label: 'Node ' + (units.length + 1), text, figures: [] })
    for (const child of children.reverse()) stack.push({ node: child, prefix: text + ' / ' })
  }
  return units
}

type PdfImage = { width: number; height: number; bitmap?: ImageBitmap; data: Bytes }

async function pdf(data: Bytes, stage: Stage) {
  const { getDocument, GlobalWorkerOptions, OPS } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const base = new URL(import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : '/pdfjs/', document.baseURI).href
  const task = getDocument({ data, stopAtErrors: true, isOffscreenCanvasSupported: true,
    cMapUrl: base + 'cmaps/', standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/' })
  const units: Unit[] = []
  try {
    const document = await task.promise
    for (let n = 1; n <= document.numPages; n++) {
      const page = await document.getPage(n)
      const { items } = await page.getTextContent()
      const text = items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : '') : '').join('')
      units.push({ text: text.trim(), label: 'Page ' + n, figures: [] })
    }
    await stage('extracting')
    for (const [index, unit] of units.entries()) {
      const page = await document.getPage(index + 1)
      const { fnArray, argsArray } = await page.getOperatorList()
      for (const [i, op] of fnArray.entries()) {
        let image: PdfImage
        if (op === OPS.paintImageXObject || op === OPS.paintImageXObjectRepeat) {
          const id = argsArray[i][0]
          const pool = id.startsWith('g_') ? page.commonObjs : page.objs
          image = await new Promise<PdfImage>((resolve, reject) => pool.get(id, resolve, reject))
        } else if (op === OPS.paintInlineImageXObject) image = argsArray[i][0]
        else continue
        if (!image) throw new Error(invalid)
        const { width, height, bitmap } = image
        const canvas = new OffscreenCanvas(width, height)
        const ctx = canvas.getContext('2d')!
        if (bitmap) ctx.drawImage(bitmap, 0, 0)
        else ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), width, height), 0, 0)
        const png = await canvas.convertToBlob()
        const extracted = await figure(new Uint8Array(await png.arrayBuffer()), png.type)
        if (!unit.figures.some(f => f.hash === extracted.hash)) unit.figures.push(extracted)
      }
      page.cleanup()
    }
    return units
  } finally {
    await task.destroy()
  }
}

export async function parseDocument(file: File, stage: Stage) {
  const data = new Uint8Array(await file.arrayBuffer())
  await stage('parsing')
  const extension = file.name.split('.').at(-1)!.toLowerCase()
  const topics: string[] = []
  const units: Unit[] = []
  if (extension === 'md') {
    const text = utf8.decode(data).trim()
    if (!text || text.includes('\0')) throw new Error('请提供含有正文的 UTF-8 文本。')
    for (const paragraph of text.split(/\f|\r?\n[ \t]*\r?\n/)) {
      if (paragraph.trim()) units.push({ text: paragraph.trim(), label: 'Page ' + (units.length + 1), figures: [] })
    }
    await stage('extracting')
  } else if (['xmind', 'mm', 'opml'].includes(extension)) {
    units.push(...mindmap(data, extension))
    topics.push(...new Set(units.map(u => u.text)))
    await stage('extracting')
  } else if (['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
    await stage('extracting')
    units.push({ label: 'Page 1', text: '', figures: [await figure(data, imageType(extension))] })
  } else if (extension === 'pdf') {
    units.push(...await pdf(data, stage))
  } else if (extension === 'xlsx' || extension === 'epub') {
    const archive = new Archive(data)
    units.push(...(extension === 'xlsx' ? sheets(archive) : chapters(archive)))
    await stage('extracting')
  } else if (extension === 'docx' || extension === 'pptx') {
    const archive = new Archive(data)
    const pages = extension === 'docx' ? word(archive) : slides(archive)
    await stage('extracting')
    for (const { label, text, images } of pages) {
      const figures = []
      for (const image of images) figures.push(await figure(archive.read(image), imageType(image)))
      units.push({ text, label, figures })
    }
  } else throw new Error('不支持此文件格式，请检查文件扩展名。')
  if (!units.length) throw new Error(invalid)
  return { units, topics }
}
