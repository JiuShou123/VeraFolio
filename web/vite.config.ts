import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const server = {
  host: '127.0.0.1',
  port: Number(process.env.OPENMIND_WEB_PORT ?? 5173),
  strictPort: true,
  watch: { ignored: ['**/src-tauri/**'] },
  proxy: { '/api': 'http://127.0.0.1:' + (process.env.OPENMIND_API_PORT ?? 8000) },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server,
  preview: server,
})
