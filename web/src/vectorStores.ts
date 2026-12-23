import { endpointURL, seal, unseal, type Credential } from './providers'
import { transaction } from './storage'
import type { Unit } from './retrieval'

type Point = NonNullable<Unit['point']>
type Hit = { id: string; score: number }

async function request(endpoint: string, method: string, route: string, body?: object, key?: Credential) {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  const credential = key ?? await transaction<Credential>('settings','readonly', store => store.get(['qdrant', endpoint]))
  if (credential) headers.set('api-key', await unseal(endpoint, credential))
  const response = await fetch(endpointURL(endpoint) + '/collections' + route, {
    method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
    credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
  })
  if (method === 'DELETE' && response.status === 404) return true
  if (!response.ok) throw new TypeError('Qdrant request failed')
  return (await response.json()).result
}

export async function probeQdrant(address: string, secret: string) {
  const endpoint = endpointURL(address)
  const credential = secret ? await seal(endpoint, secret) : undefined
  const result = await request(endpoint, 'GET', '', undefined, credential)
  if (!Array.isArray(result.collections)) throw new TypeError('Invalid Qdrant endpoint')
  if (credential) await transaction('settings','readwrite', store => store.put(credential, ['qdrant', endpoint]))
  return endpoint
}

export type VectorStorePort = {
  publish(points: Point[]): Promise<void>
  search(points: Point[], vector: number[]): Promise<Map<string,number>>
}

export class LocalSqliteVecAdapter implements VectorStorePort {
  async publish(points: Point[]) {
    for (const point of points) {
      const norm = Math.sqrt(point.values.reduce((sum, n) => sum + n*n, 0))
      if (norm) point.values = point.values.map(n => n / norm)
    }
  }
  async search(points: Point[], vector: number[]) {
    const scores = new Map<string,number>()
    for (const { id, values } of points) {
      const score = values.reduce((sum, n, i) => sum + n * vector[i], 0)
      if (score > 0.35) scores.set(id, score)
    }
    return scores
  }
}

export class QdrantHttpAdapter implements VectorStorePort {
  private endpoint: string
  private space: string
  private version: string
  constructor(endpoint: string, space: string, version: string) {
    this.endpoint = endpoint
    this.space = space
    this.version = version
  }
  private async collection(size?: number) {
    const { collections } = await request(this.endpoint, 'GET', '')
    const names = new Set(collections.map(({name}:{name:string}) => name))
    const current = 'verafolio_' + this.space + '_' + this.version
    const previous = 'openmind_' + this.space + '_' + this.version
    if (names.has(previous)) {
      if (names.has(current)) throw new TypeError('Conflicting Qdrant collections')
      return '/' + previous
    }
    if (!names.has(current) && size !== undefined) {
      const result = await request(this.endpoint, 'PUT', '/' + current, { vectors: { size, distance: 'Cosine' } })
      if (result !== true) throw new TypeError('Qdrant creation failed')
    }
    return '/' + current
  }
  async publish(points: Point[]) {
    const collection = await this.collection(points[0].values.length)
    const result = await request(this.endpoint, 'PUT', collection + '/points?wait=true', {
      points: points.map(({ id, values }) => ({ id, vector: values, payload: { space_id: this.space } })),
    })
    if (result.status !== 'completed') throw new TypeError('Qdrant indexing failed')
    for (const point of points) point.values = []
  }
  async search(points: Point[], vector: number[]) {
    const allowed = new Set(points.map(p => p.id))
    const hits: Hit[] = await request(this.endpoint, 'POST', await this.collection() + '/points/search', {
      vector, limit: 50, score_threshold: 0.35, filter: { must: [
        { key: 'space_id', match: { value: this.space } }, { has_id: [...allowed] },
      ] },
    })
    if (!Array.isArray(hits) || hits.some(hit => !Number.isFinite(hit.score))) throw new TypeError('Invalid Qdrant response')
    return new Map(hits.filter(hit => allowed.has(hit.id)).map(hit => [hit.id, hit.score]))
  }
  async purge(points?: string[]) {
    if (points) {
      const result = await request(this.endpoint, 'POST', await this.collection() + '/points/delete?wait=true', { points })
      if (result.status !== 'completed') throw new TypeError('Qdrant removal failed')
    } else if (await request(this.endpoint, 'DELETE', await this.collection()) !== true) throw new TypeError('Qdrant purge failed')
  }
}
