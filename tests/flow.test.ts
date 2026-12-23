import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { seededRandom } from '../src/game/maps/geometry.ts'
import { RoadNetwork } from '../src/game/traffic/network.ts'
import { DENSITY, Traffic, type Vehicle } from '../src/game/traffic/traffic.ts'

const map = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
const network = new RoadNetwork(map)
const overlap = (a: Vehicle, b: Vehicle) => {
  let worst = 0
  for (const p of a.blobs()) for (const q of b.blobs()) worst = Math.max(worst, p.r + q.r - Math.hypot(p.x - q.x, p.z - q.z))
  return worst
}

it.each([[-119, -1799], [-582, 1255], [-515, 1600], [-1137, 2027], [613, -929], [821, -1996], [3985, -11651], [7765, -18937], [7600, -4987], [14978, -7912]])('traffic flows around (%i, %i) without piling up or overlapping', (x, z) => {
  const t = new Traffic(map, network, seededRandom(Math.abs(x)))
  t.density = 'heavy'
  const player = { x: x + 25, z: z + 25, heading: 0, speed: 0, steer: 0, braking: false }
  t.fill(player)
  expect(t.vehicles.length).toBeGreaterThan(10)
  let touching = 0, samples = 0, moving = 0, stuck = 0
  for (let i = 0; i < 60 * 120; i++) {
    t.update(player, 1 / 60)
    if (i % 30) continue
    expect(t.vehicles.length).toBeLessThanOrEqual(DENSITY.heavy.vehicles)
    t.vehicles.forEach((v, k) => {
      samples++
      if (v.speed > 1) moving++
      if (v.waited > 25) stuck++
      for (const o of t.vehicles.slice(k + 1)) if (Math.hypot(o.x - v.x, o.z - v.z) < 12 && overlap(v, o) > 0.35) touching++
    })
  }
  if (process.env.STATS) console.log(x, z, 'moving', (moving / samples).toFixed(2), 'touching', (touching / samples).toFixed(4), 'stuck', (stuck / samples).toFixed(3))
  expect(moving / samples).toBeGreaterThan(0.4)
  expect(touching / samples).toBeLessThan(0.012)
}, 60000)
