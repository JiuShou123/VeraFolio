import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import { lessons } from './formats'

test('LocalVault preserves unit text, labels and figure anchors in reading order', async ({ page }) => {
  await page.goto('/')
  const examples = lessons()
  const diagram = examples.at(-1)!.buffer
  const plain = zipSync({ 'word/document.xml': strToU8(
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:r><w:t>Sea</w:t></w:r></w:p><w:p><w:pPr><w:pageBreakBefore/></w:pPr>' +
    '<w:r><w:t>Moon</w:t></w:r></w:p></w:body></w:document>') })
  const files = [
    { name: 'tides.md', buffer: Buffer.from('High tide\r\n\r\nLow tide\fWaves') },
    ...examples,
    { name: 'no-pictures.docx', buffer: Buffer.from(plain) },
    { name: 'Coast.MD', buffer: Buffer.from(
      '\ufeff# 海岸 🌊\r\n \r\n## Tides\r\n\r\nMoon and ocean\n\nCurrent\n\n# Alone\fNext\n\n#literal\n\n### End') },
  ]
  const items = await page.evaluate(async files => {
    const path = '/src/localVault.ts'
    const { localRequest } = await import(path) as typeof import('../src/localVault')
    const { id } = await localRequest<{ id: string }>('', 'POST', { subject: 'science', chapter: 'ocean' })
    const docs = []
    for (const { name, encoded } of files) {
      const file = new File([Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))], name)
      const doc = await localRequest<import('../src/api').SourceDocument>(
        '/' + id + '/documents/stream', 'POST', { file, stage: async () => {} })
      const pages = []
      for (let page = 1; page <= doc.page_count; page++) {
        const url = '/' + id + '/documents/' + doc.id + '/pages/' + page
        const citation = await localRequest<import('../src/api').Citation>(url, 'GET')
        const images = await Promise.all(citation.figure_hashes!.map(async hash => ({
          hash, src: await localRequest<string>(url + '/figures/' + hash, 'GET'),
        })))
        pages.push({ label: citation.label, text: citation.page_text, images })
      }
      docs.push({ ...doc, pages })
    }
    return docs
  }, files.map(f => ({ name: f.name, encoded: f.buffer.toString('base64') })))
  const picture = { hash: createHash('sha256').update(diagram).digest('hex'),
    src: 'data:image/png;base64,' + diagram.toString('base64') }
  const illustrated = { figure_count: 1, indexed_chunks: 2, pages: [
    { text: 'Diagram of tides', images: [picture] }, { text: 'Moon and ocean', images: [] },
  ] }
  const topics = ['Ocean', 'Ocean / Tides', 'Ocean / Tides / Moon', 'Ocean / Waves']
  const mindmap = { topics, unit_labels: ['Node 1', 'Node 2', 'Node 3', 'Node 4'],
    pages: topics.map(text => ({ text })) }
  expect(items).toMatchObject([
    { unit_labels: ['Page 1', 'Page 2', 'Page 3'],
      pages: [{ text: 'High tide' }, { text: 'Low tide' }, { text: 'Waves' }] },
    { unit_labels: ['Page 1', 'Page 2'], ...illustrated },
    { unit_labels: ['Slide 1', 'Slide 2'], ...illustrated },
    { unit_labels: ['Sheet Coast', 'Sheet Sea'], pages: [
      { text: 'Diagram of tides\t10' }, { text: 'Moon and ocean\t20' },
    ] },
    { unit_labels: ['Page 1', 'Page 2'], figure_count: 1, indexed_chunks: 2, pages: [
      { text: 'Diagram of tides', images: [{ src: expect.stringMatching(/^data:image\/png;base64,/) }] },
      { text: 'Moon and ocean', images: [] },
    ] },
    { unit_labels: ['Chapter 1', 'Chapter 2'], pages: [
      { text: 'Diagram of tides' }, { text: 'Moon and ocean' },
    ] },
    mindmap, mindmap, mindmap, mindmap,
    { unit_labels: ['Page 1'], pages: [{ text: '潮汐' }] },
    { unit_labels: ['Page 1'], scan_pages: [1], indexed_chunks: 0, figure_count: 1,
      pages: [{ text: '', images: [picture] }] },
    { unit_labels: ['Page 1', 'Page 2'], pages: [{ text: 'Sea' }, { text: 'Moon' }] },
    { unit_labels: ['Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 5', 'Page 6'], pages: [
      { text: '# 海岸 🌊\r\n \r\n## Tides\r\n\r\nMoon and ocean' }, { text: 'Current' }, { text: '# Alone' },
      { text: 'Next' }, { text: '#literal' }, { text: '### End' },
    ] },
  ])
  const pdfImage = items[4].pages[0].images[0]
  const png = Buffer.from(pdfImage.src.split(',')[1], 'base64')
  expect(pdfImage.hash).toEqual(createHash('sha256').update(png).digest('hex'))
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([128, 80])
  for (const doc of items) expect(doc.pages.map(p => p.label)).toEqual(doc.unit_labels)
})

test('LocalVault rejects malformed sources without publishing empty documents', async ({ page }) => {
  await page.goto('/')
  const { id } = await page.evaluate(async () => {
    const path = '/src/localVault.ts'
    const { localRequest } = await import(path)
    return localRequest('', 'POST', { subject: 'science', chapter: 'ocean' })
  })
  const bad = [
    { name: 'wrong.docx', bytes: zipSync({ 'word/document.xml': strToU8('<html/>') }) },
    { name: 'broken.opml', bytes: strToU8('<opml><body><outline/></body></opml>') },
    { name: 'broken.xmind', bytes: zipSync({ 'content.json': strToU8('[{"rootTopic":{"title":" "}}]') }) },
    { name: 'entity.mm', bytes: strToU8('<!DOCTYPE map [<!ENTITY x "text">]><map><node TEXT="&x;"/></map>') },
    { name: 'bad.png', bytes: strToU8('invalid image') },
    { name: 'bad.md', bytes: strToU8('a\0b') },
    { name: 'unknown.bin', bytes: strToU8('unknown') },
  ]
  for (const { name, bytes } of bad) {
    await expect(page.evaluate(async ({ id, name, bytes }) => {
      const path = '/src/localVault.ts'
      const { localRequest } = await import(path)
      const file = new File([new Uint8Array(bytes)], name)
      await localRequest('/' + id + '/documents/stream', 'POST', { file, stage: async () => {} })
    }, { id, name, bytes: Array.from(bytes) }), name).rejects.toThrow()
  }
  expect(await page.evaluate(async id => {
    const path = '/src/localVault.ts'
    const { localRequest } = await import(path)
    return localRequest('/' + id + '/documents', 'GET')
  }, id)).toEqual([])
})
