import { fileURLToPath } from 'node:url'
import { mergeConfig } from 'vite'
import app from '../vite.config.ts'

export default mergeConfig(app, {
  server: { hmr: false },
  resolve: { alias: { './curriculum.ts': fileURLToPath(new URL('./curriculum.ts', import.meta.url)) } },
})
