export const heading = /^ {0,3}#{1,6}[ \t]+(\S[^\r\n]*)/
export const markdown = /\.md$/i

export function codeFence(line: string, open: string) {
  const marker = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(line)
  if (!marker) return open
  if (!open) return marker[1]
  return marker[1].startsWith(open) && !marker[2].trim() ? '' : open
}

export function widgetBlocks(text: string) {
  const blocks = []
  let open = ''
  let opener: RegExpExecArray
  let cursor = 0
  // A widget example inside a longer code fence must stay literal.
  for (const line of text.matchAll(/^ {0,3}(?:`{3,}|~{3,}).*\r?$/gm)) {
    if (!open) opener = line
    open = codeFence(line[0], open)
    if (open || !/^```[ \t]*\r?$/.test(line[0])) continue
    const { 0: header, index: start } = opener!
    const widget = /^```(?:verafolio|openmind)-(\w+)[ \t]*\r?$/.exec(header)
    if (!widget) continue
    blocks.push({ text: text.slice(cursor, start), start: cursor, kind: '' },
      { text: text.slice(start + header.length + 1, line.index), start, kind: widget[1] })
    cursor = line.index + line[0].length
  }
  blocks.push({ text: text.slice(cursor), start: cursor, kind: '' })
  return blocks
}

export function textUnits(source: string, name: string) {
  const isMarkdown = markdown.test(name)
  const units = []
  let start = 0
  let paragraph = 0
  let fence = ''
  for (const boundary of source.matchAll(/\f|\r?\n[ \t]*\r?\n|$/g)) {
    const previous = paragraph
    paragraph = boundary.index + boundary[0].length
    if (isMarkdown && boundary[0].endsWith('\n')) {
      const lines = source.slice(previous, boundary.index).split('\n')
      for (const line of lines) fence = codeFence(line, fence)
      if (fence || lines.every(line => !line.trim() || heading.test(line))) continue
    }
    fence = ''
    const text = source.slice(start, boundary.index).trim()
    if (text) units.push({ text, label: 'Page ' + (units.length + 1), figures: [] })
    start = paragraph
  }
  return units
}
