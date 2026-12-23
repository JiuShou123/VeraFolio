import { strToU8, zipSync } from 'fflate'
import { Factory } from 'wa-sqlite'
import SQLiteModule from 'wa-sqlite/dist/wa-sqlite-async.mjs'
import wasm from 'wa-sqlite/dist/wa-sqlite-async.wasm?url'
import { MemoryVFS } from 'wa-sqlite/src/examples/MemoryVFS.js'
import schema from '../../verafolio/anki.sql?raw'
import { request, type Space } from './api'
import type { Note } from './deck'

function markup(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('\t', ' ').replaceAll('\n', '<br>')
}

export async function exportNotes(space: Space, notes: Note[], format: string) {
  const media = new Map<string, string>()
  const files: Record<string, Uint8Array> = {}
  const rows = []
  for (const { guid, front, back, citation, track } of notes) {
    const cloze = track === 'formula'
    const prompt = markup(front) + (cloze ? '<br>{{c1::' + markup(back) + '}}' : '')
    const label = citation.label || 'Page ' + citation.page
    let answer = (cloze ? '' : markup(back)) + '<hr>' + markup(citation.document + ' · ' + label)
      + '<br>' + markup(citation.passage)
    if (format === 'apkg' && citation.figure_hashes) {
      for (const hash of citation.figure_hashes) {
        if (!media.has(hash)) {
          const path = '/' + space.id + '/documents/' + citation.document_id + '/pages/' + citation.page + '/figures/' + hash
          const [header, payload] = (await request<string>(path)).split(',')
          const extension = /^data:image\/(png|jpeg|webp|gif);base64$/.exec(header)
          if (!extension || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid image')
          files[media.size] = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
          media.set(hash, hash + '.' + extension[1])
        }
        answer += '<br><img src="' + media.get(hash) + '">'
      }
    }
    rows.push({guid, front, prompt, answer, cloze})
  }
  if (format === 'tsv') {
    const lines = rows.map(row => [row.prompt, row.answer, row.guid, row.cloze ? 'Cloze' : 'Basic'].join('\t'))
    return new TextEncoder().encode('#separator:tab\n#html:true\n#guid column:3\n#notetype column:4\n' + lines.join('\n'))
  }
  const sqlite = Factory(await SQLiteModule({ locateFile: () => wasm }))
  const memory = new MemoryVFS()
  // wa-sqlite's example VFS declarations predate the Uint8Array read signature.
  sqlite.vfs_register(memory as unknown as SQLiteVFS, true)
  const db = await sqlite.open_v2('collection.anki21')
  try {
    await sqlite.exec(db, schema)
    await sqlite.run(db, 'INSERT INTO deck VALUES (?,?)', [parseInt(space.id.replaceAll('-', '').slice(0, 12), 16) + 2,
      'VeraFolio::' + space.subject + ' · ' + space.chapter])
    const now = Math.floor(Date.now() / 1000)
    for (const [index, row] of rows.entries()) {
      const checksum = new DataView(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(row.front))).getUint32(0)
      await sqlite.run(db, "INSERT INTO notes VALUES (?,?,?,?,-1,?,?,?,?,0,'')", [
        now * 1000 + index * 2, row.guid, row.cloze ? 1799086502 : 1799086501, now, ' VeraFolio ',
        row.prompt + '\x1f' + row.answer, row.front, checksum,
      ])
    }
  } finally {
    await sqlite.close(db)
  }
  const [file] = memory.mapNameToFile.values()
  files['collection.anki21'] = new Uint8Array(file.data, 0, file.size)
  files.media = strToU8(JSON.stringify(Object.fromEntries([...media.values()].entries())))
  return new Uint8Array(zipSync(files))
}
