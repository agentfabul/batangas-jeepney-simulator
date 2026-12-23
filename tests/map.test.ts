import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { closestOnSegment, polygonArea } from '../src/game/maps/geometry.ts'
import { RoadGraph } from '../src/game/maps/graph.ts'
import { nearestRoad } from '../src/game/maps/roads.ts'
import { ORIGIN, project } from '../src/game/maps/projection.ts'
import type { MapChunk, MapOverview } from '../src/types/map.ts'

describe('projection', () => {
  it('is true to scale, with north along -z', () => {
    const [x, z] = project(ORIGIN.lat + 0.001, ORIGIN.lon)
    expect(x).toBeCloseTo(0)
    expect(-z).toBeGreaterThan(110)
    expect(-z).toBeLessThan(112)
  })
})

describe('RoadGraph', () => {
  const way = (id: number, nodes: number[], pts: [number, number][], oneway = false) => ({ id, nodes, pts, oneway })

  it('does not drive the wrong way down a one-way road', () => {
    const g = new RoadGraph([
      way(1, [1, 2], [[100, 0], [0, 0]], true),
      way(2, [2, 3, 1], [[0, 0], [50, 80], [100, 0]]),
    ])
    expect(g.route([[0, 0], [100, 0]], new Set()).pts).toEqual([[0, 0], [50, 80], [100, 0]])
  })

  it('prefers the mapped jeepney road and reports what it had to fill in', () => {
    const g = new RoadGraph([
      way(1, [1, 2], [[0, 0], [100, 0]]),
      way(2, [1, 3, 2], [[0, 0], [50, 40], [100, 0]]),
      way(3, [2, 4], [[100, 0], [150, 0]]),
      way(4, [4, 5], [[150, 0], [250, 0]]),
    ])
    const r = g.route([[0, 0], [250, 0]], new Set([2, 4]))
    expect(r.pts).toContainEqual([50, 40])
    expect(r.filledMetres).toBe(50)
  })
})

describe('generated map', () => {
  const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
  const chunks: MapChunk[] = map.chunks.map((k) => JSON.parse(readFileSync(`public/map/chunks/${k}.json`, 'utf8')))

  it.each([['alangilan-bayan', 7, 9], ['balagtas-bayan', 6, 8], ['rosario-batangas', 19, 20], ['lipa-batangas', 23, 30]])('has both directions of %s at real length', (id, least, most) => {
    const r = map.routes.find((x) => x.id === id)!
    expect(r.directions.map((d) => d.id)).toEqual(['A', 'B'])
    for (const d of r.directions) {
      expect(d.length).toBeGreaterThan(least * 1000)
      expect(d.length).toBeLessThan(most * 1000)
      expect(d.filledMetres).toBeLessThan(350)
      const along = d.stops.map((s) => s.along)
      expect(along).toEqual([...along].sort((a, b) => a - b))
    }
  })

  it('keeps every route point on a real road', () => {
    for (const d of map.routes.flatMap((r) => r.directions)) {
      for (let i = 0; i < d.pts.length; i += 2) expect(nearestRoad(map, d.pts[i], d.pts[i + 1]).d).toBeLessThan(0.3)
    }
  })

  it('leaves the driving line clear of buildings', () => {
    const walls = new Map(map.chunks.map((key, i) => [key, chunks[i].buildings.filter((b) => b.k !== 'canopy').map((b) => b.p)]))
    const around = (x: number, z: number) => [-250, 0, 250].flatMap((a) => [-250, 0, 250].flatMap((b) => walls.get(`${Math.floor((x + a) / 250)}_${Math.floor((z + b) / 250)}`) ?? []))
    for (const d of map.routes.flatMap((r) => r.directions)) for (let i = 2; i < d.pts.length; i += 2) {
      let nearest = Infinity
      const mx = (d.pts[i] + d.pts[i - 2]) / 2, mz = (d.pts[i + 1] + d.pts[i - 1]) / 2
      for (const p of around(mx, mz)) {
        if (Math.abs(p[0] - mx) > 80 || Math.abs(p[1] - mz) > 80) continue
        for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2)
          nearest = Math.min(nearest, closestOnSegment(mx, mz, p[b], p[b + 1], p[a], p[a + 1]).d)
      }
      expect(nearest).toBeGreaterThan(2)
    }
  })

  it('winds every footprint the same way', () => {
    for (const c of chunks) for (const b of c.buildings) expect(polygonArea(b.p)).toBeGreaterThan(0)
  })
})

describe('real establishments', () => {
  const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
  const named = map.chunks.flatMap((k) => (JSON.parse(readFileSync(`public/map/chunks/${k}.json`, 'utf8')) as MapChunk).buildings.filter((b) => b.n))
  const distance = (name: string, lat: number, lon: number) => {
    const [x, z] = project(lat, lon)
    return Math.min(...named.filter((b) => b.n!.includes(name)).flatMap((b) => b.p.map((_, i) => i % 2 ? Infinity : Math.hypot(b.p[i] - x, b.p[i + 1] - z))))
  }
  it.each([
    ['SM City Batangas', 13.7555, 121.0675], ['SM Hypermarket', 13.7932, 121.071], ['WalterMart', 13.763, 121.0552],
    ['Robinsons Supermarket', 13.7599, 121.057], ['Puregold', 13.764, 121.0562], ['Savemore Market', 13.7885, 121.0612],
    ['7-Eleven', 13.7865, 121.0694], ['7-Eleven', 13.7919, 121.0704], ['7-Eleven', 13.7665, 121.0651], ['7-Eleven', 13.7576, 121.058],
  ])('%s stands within 90 m of its mapped position', (name, lat, lon) => {
    expect(distance(name, lat, lon)).toBeLessThan(90)
  })
})
