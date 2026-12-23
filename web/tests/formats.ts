import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from '@playwright/test'

export function lessons() {
  const dir = test.info().outputPath('lessons')
  execFileSync('uv', ['run', '--locked', '--no-env-file', 'scripts/ingestion_fixtures.py', dir], { cwd: '..' })
  const files = ['docx', 'pptx', 'xlsx', 'pdf', 'epub', 'xmind', 'mm', 'opml'].map(ext => 'lesson.' + ext)
  return [...files, 'classic.xmind', 'ocean.pdf', 'tides.png'].map(name => ({
    name, mimeType: 'application/octet-stream', buffer: readFileSync(dir + '/' + name),
  }))
}
