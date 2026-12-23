import type { MapChunk } from '../../types/map.ts'

const RETRY_MS = 3000

export class ChunkStreamer {
  private readonly known: Set<string>
  private readonly size: number
  private readonly load: (key: string) => Promise<MapChunk>
  private loading = new Set<string>()
  private retryAt = new Map<string, number>()
  private wanted = new Set<string>()
  readonly ready = new Map<string, MapChunk>()

  constructor(keys: string[], size: number, load: (key: string) => Promise<MapChunk>) {
    this.known = new Set(keys)
    this.size = size
    this.load = load
  }

  around(x: number, z: number, radius: number): string[] {
    const found: [number, string][] = []
    const reach = Math.ceil(radius / this.size)
    const cx = Math.floor(x / this.size), cz = Math.floor(z / this.size)
    for (let i = cx - reach; i <= cx + reach; i++)
      for (let k = cz - reach; k <= cz + reach; k++) {
        const dx = Math.max(i * this.size - x, 0, x - (i + 1) * this.size)
        const dz = Math.max(k * this.size - z, 0, z - (k + 1) * this.size)
        const d = Math.hypot(dx, dz)
        if (d <= radius && this.known.has(`${i}_${k}`)) found.push([d, `${i}_${k}`])
      }
    return found.sort((a, b) => a[0] - b[0]).map((f) => f[1])
  }

  update(x: number, z: number, radius: number, now: number) {
    const keys = this.around(x, z, radius)
    this.wanted = new Set(this.around(x, z, radius + 60))
    for (const key of this.ready.keys()) if (!this.wanted.has(key)) this.ready.delete(key)
    for (const key of keys) {
      if (this.ready.has(key) || this.loading.has(key) || now < (this.retryAt.get(key) ?? 0)) continue
      this.loading.add(key)
      this.load(key)
        .then((chunk) => { if (this.wanted.has(key)) this.ready.set(key, chunk) })
        .catch(() => this.retryAt.set(key, now + RETRY_MS))
        .finally(() => this.loading.delete(key))
    }
  }
}
