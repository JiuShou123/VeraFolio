import { request } from 'node:https'
import { pipeline } from 'node:stream'
import type { Connect } from 'vite'
import { jianguoyunEndpoint, jianguoyunPath } from './src/jianguoyun.ts'

const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}'
const probe = new RegExp('^checkpoints/probe-'+uuid+'$')
const record = new RegExp('^(segments|checkpoints)/'+uuid+'\\.[a-f0-9]{64}\\.json$')

function permitted(method:string, key:string) {
  if (method === 'MKCOL' || method === 'PROPFIND')
    return method === 'MKCOL' && !key || ['segments/','blobs/','checkpoints/'].includes(key)
  if (method === 'DELETE') return probe.test(key)
  if (method !== 'PUT' && method !== 'GET') return false
  return probe.test(key) || /^blobs\/[a-f0-9]{64}$/.test(key) ||
    record.test(key) && (method === 'PUT' || key.startsWith('segments/'))
}

export const jianguoyunRelay:Connect.NextHandleFunction = (req,res,next) => {
  if (!req.url?.startsWith('/dav/')) return next()
  const {method,headers,socket} = req
  const {authorization,origin,host} = headers
  const local = ['127.0.0.1','localhost','[::1]'].some(name => host === name+':'+socket.localPort)
  const fromHere = origin === 'http://'+host || method === 'GET' && origin === undefined
  if (!local || !fromHere || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(socket.remoteAddress!) ||
    headers['sec-fetch-site'] !== 'same-origin' || headers['x-verafolio-jianguoyun'] !== '1' ||
    !authorization || !/^Basic [a-zA-Z0-9+/]+={0,2}$/.test(authorization)) {
    res.writeHead(403).end()
    return
  }
  // Match the raw request target before any URL decoding or path normalization.
  const key = req.url.slice(jianguoyunPath.length)
  const length = headers['content-length']
  if (!method || !req.url.startsWith(jianguoyunPath) || !permitted(method,key) ||
    method === 'PROPFIND' && headers.depth !== '1' || headers['transfer-encoding'] ||
    (method === 'PUT' ? !length : length && length !== '0')) {
    res.writeHead(400).end()
    return
  }
  const outgoing = request(jianguoyunEndpoint+'/'+key,{
    method,signal:AbortSignal.timeout(60000),
    headers:{authorization,...(method === 'PROPFIND' && {depth:'1'}),
      ...(method === 'PUT' && {'content-length':length})},
  },upstream => {
    const status = upstream.statusCode!
    res.writeHead(status >= 300 && status < 400 ? 502 : status,{
      'Cache-Control':'no-store','Content-Type':'application/octet-stream',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
    })
    pipeline(upstream,res,err => { if (err) outgoing.destroy() })
  })
  outgoing.on('error',() => {
    if (res.headersSent) res.destroy()
    else res.writeHead(502).end()
  })
  res.on('close',() => outgoing.destroy())
  req.on('error',() => outgoing.destroy())
  if (method === 'PUT') req.pipe(outgoing)
  else outgoing.end()
}
