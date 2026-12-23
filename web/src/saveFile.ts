import { isTauri } from '@tauri-apps/api/core'

export async function saveFile(name: string, bytes: Uint8Array<ArrayBuffer>, type: string) {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    const path = await save({defaultPath:name})
    if (path) await writeFile(path,bytes)
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([bytes],{type}))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
