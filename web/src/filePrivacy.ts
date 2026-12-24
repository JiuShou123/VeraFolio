// Preserve repository-relative paths and web addresses. Only file metadata belongs here.
export function fileLabel(name: string) {
  const path = name.trimStart()
  if (/^file:/i.test(path)) return path.split(/[?#]/, 1)[0].split(/[\\/]|%2f|%5c/i).at(-1)!
  return /^(?:[a-z]:|~)?[\\/]/i.test(path) ? path.split(/[\\/]/).at(-1)! : name
}

// Match filesystem roots in diagnostics only. Keep URLs, API routes and relative links intact.
const localPath = /(?:\bfile:(?=[\\/]|%2f|%5c)|(?<![a-z\d])[a-z]:[\\/]|\\\\|(?<![\w./-])(?:\/\/|~[\\/]|\/(?:home|users|volumes|private|tmp|var|mnt|opt|root|usr|etc|storage|sdcard|data|media|android|library)\/))[^"'\r\n<>，。；,;]*/gi

export function diagnostic(text: string) {
  return text.split(/(https?:\/\/[^\s"'<>，。；,;]+)/i).map((part, i) => i % 2 ? part : part.replace(localPath, path => {
    if (/[\\/](?:users|home)[\\/]+[^\\/]+$/i.test(path.replace(/%2f|%5c/gi, '/'))) return '…'
    const label = fileLabel(path)
    return /\.[\w-]+\b/.test(label) ? label : '…'
  })).join('')
}
