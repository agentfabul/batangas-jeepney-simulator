import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { gradeTest, section } from '../src/game/career/rules.ts'
import { noInput } from '../src/game/engine/input.ts'
import { GameSession } from '../src/game/engine/session.ts'
import { seededRandom } from '../src/game/maps/geometry.ts'
import { laneOffset, nearestRoad } from '../src/game/maps/roads.ts'
import { CollisionWorld } from '../src/game/physics/collision.ts'
import { RoadNetwork } from '../src/game/traffic/network.ts'
import { Traffic } from '../src/game/traffic/traffic.ts'
import { ENGINES } from '../src/game/vehicles/engines.ts'
import type { MapOverview, RouteDirection } from '../src/types/map.ts'

const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
const known = new Set(map.chunks)
function worldAlong({ pts }: RouteDirection) {
  const world = new CollisionWorld(map)
  const keys = new Set<string>()
  for (let i = 0; i < pts.length; i += 2) for (const x of [-250, 0, 250]) for (const z of [-250, 0, 250]) keys.add(`${Math.floor((pts[i] + x) / 250)}_${Math.floor((pts[i + 1] + z) / 250)}`)
  for (const key of keys) if (known.has(key)) world.addChunk(key, JSON.parse(readFileSync(`public/map/chunks/${key}.json`, 'utf8')))
  return world
}

const network = new RoadNetwork(map)

const PARTS: Record<string, [string, string][]> = {
  'rosario A': [['Poblacion C', 'Ibaan Bayan'], ['Ibaan Bayan', 'Batangas City Grand Terminal']],
  'rosario B': [['Batangas City Grand Terminal', 'Ibaan Bayan'], ['Ibaan Bayan', 'Poblacion C']],
  'lipa A': [['Robinsons Place Lipa Passenger Terminal', 'San Jose'], ['San Jose', 'Balagtas Rotonda'], ['Balagtas Rotonda', 'Batangas City Grand Terminal']],
  'lipa B': [['Batangas City Grand Terminal', 'San Jose'], ['San Jose', 'Robinsons Place Lipa']],
}
const CASES = [['alangilan', 'A', 'test'], ['balagtas', 'A', 'manual'], ['balagtas', 'B', 'wet'], ['alangilan', 'B', 'upgraded'], ...['alangilan', 'balagtas', 'rosario', 'lipa'].flatMap((r) => ['A', 'B'].flatMap((d) => [[r, d, 'empty'], ...(PARTS[`${r} ${d}`] ?? ['']).map((_, i) => [r, d, `busy${i || ''}`])]))]

it.each(CASES)('%s %s can be driven from terminal to terminal, roads %s', (name, id, roads) => {
  const whole = map.routes.find((r) => r.id.startsWith(name))!.directions.find((d) => d.id === id)!
  const part = roads.startsWith('busy') && PARTS[`${name} ${id}`]?.[Number(roads.slice(4))]
  const route = roads === 'test' ? section(whole, 'Nuciti Central', 'Robinsons Bank', 90) : part ? section(whole, ...part, part[0] === whole.stops[0].name ? 0 : 60) : whole
  const line: { x: number; z: number; along: number }[] = []
  for (let i = 2, along = 0; i < route.pts.length; i += 2) {
    const [ax, az, bx, bz] = route.pts.slice(i - 2, i + 2)
    const l = Math.hypot(bx - ax, bz - az)
    const lane = laneOffset(nearestRoad(map, (ax + bx) / 2, (az + bz) / 2).road)
    for (let d = 0; d < l; d += 1) line.push({ x: ax + ((bx - ax) * d) / l - ((bz - az) / l) * lane, z: az + ((bz - az) * d) / l + ((bx - ax) / l) * lane, along: along + d })
    along += l
  }
  const merges: { x: number; z: number; along: number }[] = []
  for (let i = 1; i < line.length - 12; i++) {
    const a = line[i - 1], b = line[i], jump = Math.hypot(b.x - a.x, b.z - a.z)
    if (jump < 3) continue
    const after = line[i + 6], heading = Math.atan2(a.x - line[Math.max(0, i - 4)].x, line[Math.max(0, i - 4)].z - a.z)
    const right = (b.x - a.x) * Math.cos(heading) + (b.z - a.z) * Math.sin(heading) > 0 && (after.x - b.x) * Math.cos(heading) + (after.z - b.z) * Math.sin(heading) > 3
    merges.push({ x: b.x, z: b.z, along: b.along })
    if (right) line.splice(Math.max(0, i - Math.ceil(jump)), Math.min(i, Math.ceil(jump)))
  }
  Math.random = seededRandom(9)
  const g = new GameSession(map, worldAlong(route), route, true, roads === 'empty' || roads === 'manual' ? undefined : new Traffic(map, network, seededRandom(5)))
  if (roads === 'wet') g.grip = 0.8
  if (roads === 'upgraded') g.gearbox.engine = ENGINES.at(-1)!
  g.gearbox.manual = roads === 'manual'
  const riders = g.passengers!
  const booked = riders.people.length
  const stuck: string[] = []
  let best = 0, bestAt = 0, reached = 0
  const seen: number[] = []
  while (!(g.progress!.arrived && Math.abs(g.state.speed) < 0.4 && !riders.aboard && !riders.busy) && g.seconds < 3600) {
    const s = g.state
    while (reached < line.length - 1 && line[reached].along < g.progress!.along - 5) reached++
    const ahead = line.slice(reached, reached + 120)
    const target = ahead.find((p) => p.along > g.progress!.along + 5 + s.speed * 0.45) ?? line.at(-1)!
    const bend = ahead.find((p) => p.along > g.progress!.along + 12 + s.speed * 1.6) ?? line.at(-1)!
    const turn = (p: { x: number; z: number }) => Math.atan2(Math.sin(Math.atan2(p.x - s.x, -(p.z - s.z)) - s.heading), Math.cos(Math.atan2(p.x - s.x, -(p.z - s.z)) - s.heading))
    const stop = route.stops.findIndex((p) => p.along > g.progress!.along - 10)
    const gap = route.stops[stop] ? route.stops[stop].along - g.progress!.along : 0
    const { on, off } = stop < 0 ? { on: 0, off: 1 } : riders.needs(stop)
    const blobs = g.traffic?.vehicles.filter((v) => Math.hypot(v.x - s.x, v.z - s.z) < 60).flatMap((v) => [...v.blobs()]) ?? []
    const people = g.traffic?.pedestrians.list.flatMap((w) => (w.crossing !== undefined && w.walking ? [0, 1, 2] : [0]).map((t) => ({ x: w.x + Math.sin(w.heading) * t * 1.4, z: w.z - Math.cos(w.heading) * t * 1.4 }))) ?? []
    const blocked = ahead.filter((p) => p.along > g.progress!.along + 2 && p.along < g.progress!.along + 6 + s.speed * 2).find((p) => blobs.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.r + 1.2) || people.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 1.7))
    const merge = merges.find((m) => m.along > g.progress!.along + 5 && m.along < g.progress!.along + 16)
    const coming = merge && g.traffic?.vehicles.some((v) => v.speed > 1.5 && Math.cos(v.heading - s.heading) < 0.8 && [0.5, 1, 1.5, 2, 2.5, 3, 3.5].some((t) => Math.hypot(v.x + Math.sin(v.heading) * v.speed * t - merge.x, v.z - Math.cos(v.heading) * v.speed * t - merge.z) < 4))
    const room = blocked ? blocked.along - g.progress!.along - 5 : 99
    const squeeze = g.seconds - bestAt > 20 && g.traffic && !blobs.some((b) => { const dx = b.x - s.x, dz = b.z - s.z, f = dx * Math.sin(s.heading) - dz * Math.cos(s.heading); return f > 2.6 && f < 5 && Math.abs(dx * Math.cos(s.heading) + dz * Math.sin(s.heading)) < b.r + 0.9 })
    const halt = (room < 0 && !squeeze) || !!coming || !!g.traffic?.prompt || riders.busy || g.progress!.arrived || ((on > 0 || off > 0) && gap < 6)
    const limit = halt ? 0 : squeeze ? 1.4 : Math.min(g.record!.limit / 3.6 - 1.5, room < 99 ? Math.max(1.5, room * 0.7) : 99, (on > 0 || off > 0) && gap < 60 ? Math.max(2, gap * 0.25) : 99, Math.max(3.5, 17 * (1 - Math.min(1, Math.abs(turn(bend)) * 1.5))))
    if (g.gearbox.rpm > 2350) g.gearbox.shift(g.gearbox.gear + 1)
    else if (g.gearbox.gear > 1 && g.gearbox.rpm < 1150) g.gearbox.shift(g.gearbox.gear - 1)
    g.update({ ...noInput(), forward: s.speed < limit, back: halt ? s.speed > 0.2 : s.speed > limit + 1.5, left: turn(target) < -0.04, right: turn(target) > 0.04 }, 1 / 60)
    if (process.env.STATS && g.traffic) seen.push(g.traffic.vehicles.filter((v) => Math.hypot(v.x - s.x, v.z - s.z) < 120 && (v.x - s.x) * Math.sin(s.heading) - (v.z - s.z) * Math.cos(s.heading) > 0).length)
    if (g.progress!.along > best + 1 || riders.busy || g.traffic?.prompt) { best = g.progress!.along; bestAt = g.seconds }
    if (g.seconds - bestAt > (g.traffic ? 75 : 12)) {
      stuck.push(`${Math.round(best)} m`)
      break
    }
  }
  if (process.env.STATS) process.stderr.write([JSON.stringify(g.record!.counts), g.record!.score, riders.carried, riders.expected, id, roads, Math.round(g.seconds), 's', stuck, riders.satisfaction.toFixed(2), 'ahead', (seen.reduce((a, b) => a + b, 0) / seen.length).toFixed(1), 'none', (seen.filter((n) => !n).length / seen.length).toFixed(2)].join(' ') + '\n')
  expect(stuck).toEqual([])
  expect(g.progress!.arrived).toBe(true)
  expect(gradeTest(g.record!.score, riders.carried, {}).passed).toBe(true)
  expect(riders.carried).toBeGreaterThan(booked * 0.7)
  expect(riders.fares).toBeGreaterThan(riders.carried * 11)
  expect(riders.satisfaction).toBeGreaterThan(0.8)
}, 300000)
