import english from '../../tests/curated-en.json' with { type: 'json' }
import demo from '../../tests/curated.json' with { type: 'json' }
import { lesson, rearTopics } from './course'
import { Panel, Review } from './Queue'
import { start } from '../src/syncEngine'
import type { Curriculum } from '../src/curriculum'

const id = '00000000-0000-4000-8000-000000000408'
const translations = new Map(Object.entries(english))

for (const page of demo.pages) {
  const lines = page.map(line => {
    const translated = line.split(/(?<=。)/).filter(Boolean).map(sentence => {
      const translation = translations.get(sentence)
      if (!translation) throw new Error('Missing sample translation: ' + sentence)
      return translation
    }).join(' ')
    translations.set(line, translated)
    return translated
  })
  translations.set(page.join('\n'), lines.join('\n'))
}

export const curriculum: Curriculum = {
  id, document: demo.document, estimates: demo.estimates, rearTopics, lesson, translations, Panel, Review,
  async initialize(db) {
    await db.execute('INSERT OR IGNORE INTO spaces(id,subject,chapter,session) VALUES (?,?,?,?)',
      [id, demo.subject, demo.chapter, JSON.stringify(start(demo.coverage))])
  },
}
