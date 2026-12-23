import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const server = {
  host: '127.0.0.1',
  port: Number(process.env.VERAFOLIO_WEB_PORT ?? 5173),
  strictPort: true,
  watch: { ignored: ['**/src-tauri/**'] },
  proxy: { '/api': 'http://127.0.0.1:' + (process.env.VERAFOLIO_API_PORT ?? 8000) },
}

export default defineConfig({
  optimizeDeps: { include: ['wa-sqlite/src/examples/MemoryVFS.js', 'wa-sqlite/dist/wa-sqlite-async.mjs'] },
  plugins: [react(), tailwindcss(), {
    name: 'pdfjs-offline-assets',
    apply: 'build',
    generateBundle() {
      // PDF.js resolves character maps and codecs by their original names.
      for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
        const source = 'node_modules/pdfjs-dist/' + dir
        for (const file of readdirSync(source)) this.emitFile({
          type: 'asset', fileName: 'pdfjs/' + dir + '/' + file, source: readFileSync(source + '/' + file),
        })
      }
    },
  }],
  server,
  preview: server,
})
