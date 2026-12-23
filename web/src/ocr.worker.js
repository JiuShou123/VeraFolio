import core from 'tesseract.js-core/tesseract-core-lstm.js'
import wasm from 'tesseract.js-core/tesseract-core-lstm.wasm?url'
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import chinese from '@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz?url'
import { gunzipSync } from 'fflate'

async function recognize(sources) {
  const { FS, TessBaseAPI } = await core({ locateFile: () => wasm })
  for (const [lang, url] of [['eng', english], ['chi_sim', chinese]]) {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Missing OCR model')
    const data = new Uint8Array(await response.arrayBuffer())
    FS.writeFile(lang + '.traineddata', data[0] === 31 && data[1] === 139 ? gunzipSync(data) : data)
  }
  const api = new TessBaseAPI()
  if (api.Init(null, 'eng+chi_sim', 1, null)) throw new Error('Invalid OCR model')
  const texts = []
  for (const source of sources) {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(source.split(',')[1]), c => c.charCodeAt(0))]))
    const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height))
    const canvas = new OffscreenCanvas(Math.ceil(bitmap.width * scale), Math.ceil(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    FS.writeFile('/input', new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()))
    if (api.SetImageFile(1, 0)) throw new Error('Invalid OCR image')
    texts.push(api.GetUTF8Text().trim())
  }
  return texts.join('\n').trim()
}

self.onmessage = ({ data }) => recognize(data).then(text => self.postMessage({ text }),
  error => self.postMessage({ error: String(error) }))
