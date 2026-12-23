import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { closestOnSegment, seededRandom } from '../src/game/maps/geometry.ts'
import { nearestRoad } from '../src/game/maps/roads.ts'
import { CollisionWorld } from '../src/game/physics/collision.ts'
import { RouteTracker } from '../src/game/routes/progress.ts'
import type { VehicleState } from '../src/game/vehicles/driving.ts'
import type { MapOverview } from '../src/types/map.ts'

const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))

it('finds the same nearest road as checking every road', () => {
  const random = seededRandom(4)
  for (const d of map.routes.map((r) => r.directions[0])) for (let n = 0; n < 6; n++) {
    const i = Math.floor(random() * (d.pts.length / 2)) * 2
    const x = d.pts[i] + (random() - 0.5) * 700, z = d.pts[i + 1] + (random() - 0.5) * 700
    let best = Infinity
    for (const { c, p } of map.roads) if (c !== 'foot') for (let k = 2; k < p.length; k += 2) best = Math.min(best, closestOnSegment(x, z, p[k - 2], p[k - 1], p[k], p[k + 1]).d)
    expect(nearestRoad(map, x, z).d).toBeCloseTo(best, 5)
  }
}, 30000)

it('stops the jeepney at the end of the built map and lets it back out', () => {
  const world = new CollisionWorld({ bounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 }, chunks: ['0_0'], chunkSize: 250 })
  const s: VehicleState = { x: 200, z: 100, heading: Math.PI / 2, speed: 10, steer: 0, braking: false }
  for (let i = 0; i < 600; i++) {
    s.x += s.speed / 60
    world.resolve(s)
  }
  expect(s.x).toBeGreaterThan(230)
  expect(s.x).toBeLessThan(250)
  expect(s.speed).toBe(0)
  for (let i = 0; i < 60; i++) {
    s.speed = -5
    s.x += s.speed / 60
    world.resolve(s)
  }
  expect(s.x).toBeLessThan(241)
})

it('has map sections all along every route', () => {
  const known = new Set(map.chunks)
  for (const { pts } of map.routes.flatMap((r) => r.directions)) for (let i = 0; i < pts.length; i += 2)
    for (const x of [-300, 0, 300]) for (const z of [-300, 0, 300]) expect(known.has(`${Math.floor((pts[i] + x) / 250)}_${Math.floor((pts[i + 1] + z) / 250)}`)).toBe(true)
})

it('only says a trip has arrived once passengers can get off', () => {
  for (const d of map.routes.flatMap((r) => r.directions)) {
    const t = new RouteTracker(d), end = d.stops.at(-1)!
    for (let s = d.length - 150; s < d.length; s += 0.5) {
      const p = t.pose(s)
      const { arrived, along } = t.update(p.x, p.z)
      if (arrived) expect(end.along - along).toBeLessThan(22)
    }
  }
})
