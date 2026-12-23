import type { MapChunk, MapOverview } from '../../types/map.ts'
import { closestOnSegment } from '../maps/geometry.ts'
import type { VehicleState } from '../vehicles/driving.ts'

interface Wall { ax: number; az: number; bx: number; bz: number; r: number }

const CELL = 20
const BODY_RADIUS = 1.1
const BODY_CIRCLES = [2, 0, -1.9]
const EDGE_MARGIN = 6

const cellKey = (cx: number, cz: number) => cx * 100000 + cz

export class CollisionWorld {
  private cells = new Map<number, Set<Wall>>()
  private chunks = new Map<string, [number, Wall][]>()
  private readonly bounds: MapOverview['bounds']
  private readonly known: Set<string>
  private readonly size: number
  private inside = { x: 0, z: 0 }

  constructor({ bounds, chunks, chunkSize }: Pick<MapOverview, 'bounds' | 'chunks' | 'chunkSize'>) {
    this.bounds = bounds
    this.known = new Set(chunks)
    this.size = chunkSize
  }

  addChunk(key: string, chunk: MapChunk) {
    const placed: [number, Wall][] = []
    const add = (w: Wall) => {
      for (let cx = Math.floor(Math.min(w.ax, w.bx) / CELL); cx <= Math.floor(Math.max(w.ax, w.bx) / CELL); cx++)
        for (let cz = Math.floor(Math.min(w.az, w.bz) / CELL); cz <= Math.floor(Math.max(w.az, w.bz) / CELL); cz++) {
          const k = cellKey(cx, cz)
          if (!this.cells.has(k)) this.cells.set(k, new Set())
          this.cells.get(k)!.add(w)
          placed.push([k, w])
        }
    }
    for (const { p, k } of chunk.buildings) {
      if (k === 'canopy') continue
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) add({ ax: p[j], az: p[j + 1], bx: p[i], bz: p[i + 1], r: 0 })
    }
    const post = (x: number, z: number, r: number) => add({ ax: x, az: z, bx: x, bz: z, r })
    for (let i = 0; i < chunk.trees.length; i += 4) if (chunk.trees[i] !== 2) post(chunk.trees[i + 1], chunk.trees[i + 2], 0.3)
    for (let i = 0; i < chunk.poles.length; i += 4) post(chunk.poles[i], chunk.poles[i + 1], 0.15)
    this.chunks.set(key, placed)
  }

  removeChunk(key: string) {
    for (const [k, w] of this.chunks.get(key) ?? []) {
      const cell = this.cells.get(k)
      cell?.delete(w)
      if (cell?.size === 0) this.cells.delete(k)
    }
    this.chunks.delete(key)
  }

  private *near(x: number, z: number) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) yield* this.cells.get(cellKey(cx + i, cz + k)) ?? []
  }

  resolve(s: VehicleState) {
    const fx = Math.sin(s.heading), fz = -Math.cos(s.heading)
    for (const offset of BODY_CIRCLES) {
      const x = s.x + fx * offset, z = s.z + fz * offset
      for (const w of this.near(x, z)) {
        const c = closestOnSegment(x, z, w.ax, w.az, w.bx, w.bz)
        const overlap = BODY_RADIUS + w.r - c.d
        if (overlap <= 0 || c.d === 0) continue
        const nx = (x - c.x) / c.d, nz = (z - c.z) / c.d
        s.x += nx * overlap
        s.z += nz * overlap
        const into = -(nx * fx + nz * fz) * Math.sign(s.speed)
        if (into > 0) s.speed *= 1 - into
      }
    }
    const { minX, maxX, minZ, maxZ } = this.bounds
    const x = Math.max(minX + EDGE_MARGIN, Math.min(maxX - EDGE_MARGIN, s.x))
    const z = Math.max(minZ + EDGE_MARGIN, Math.min(maxZ - EDGE_MARGIN, s.z))
    if (x !== s.x || z !== s.z) Object.assign(s, { x, z, speed: 0 })
    const ahead = Math.sign(s.speed) * EDGE_MARGIN
    if (!this.known.size || this.known.has(`${Math.floor((s.x + fx * ahead) / this.size)}_${Math.floor((s.z + fz * ahead) / this.size)}`)) this.inside = { x: s.x, z: s.z }
    else Object.assign(s, this.inside, { speed: 0 })
  }

  clearDistance(x: number, z: number, dx: number, dz: number, max: number): number {
    for (let d = 1; d < max; d += 0.8)
      for (const w of this.near(x + dx * d, z + dz * d))
        if (w.r === 0 && closestOnSegment(x + dx * d, z + dz * d, w.ax, w.az, w.bx, w.bz).d < 0.8) return d
    return max
  }
}
