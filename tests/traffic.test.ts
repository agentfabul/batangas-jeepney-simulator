import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { seededRandom } from '../src/game/maps/geometry.ts'
import { RoadNetwork } from '../src/game/traffic/network.ts'
import { DENSITY, Traffic, Vehicle } from '../src/game/traffic/traffic.ts'
import type { MapOverview } from '../src/types/map.ts'

const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
const network = new RoadNetwork(map)
const car = (x: number, z: number, heading = 0, speed = 0) => ({ x, z, heading, speed, steer: 0, braking: false })
const longRoad = network.links.find((l) => l.c === 'primary' && l.lane.length > 150)!
const lone = (seed = 3) => {
  const t = new Traffic(map, network, seededRandom(seed))
  t['refresh'] = Infinity
  return t
}

describe('road network', () => {
  it('drives on the right of two-way roads', () => {
    for (const l of network.links.filter((k) => !k.oneway && k.centre.length > 30).slice(0, 300)) {
      const c = l.centre.at(l.centre.length / 2)
      const p = l.lane.at(l.lane.length / 2)
      expect((p.x - c.x) * Math.cos(c.heading) + (p.z - c.z) * Math.sin(c.heading)).toBeGreaterThan(0)
    }
  })
  it('joins every turn to the lanes it connects', () => {
    for (const l of network.links) for (const t of network.turnsFrom(l)) {
      const a = l.lane.at(l.lane.length), b = t.line.at(0), c = t.line.at(t.line.length), d = t.to.lane.at(0)
      expect(Math.hypot(a.x - b.x, a.z - b.z) + Math.hypot(c.x - d.x, c.z - d.z)).toBeLessThan(0.01)
    }
  })
})

describe('signals', () => {
  it('never show green to crossing roads together', () => {
    const { signals } = lone()
    expect(signals.approaches.length).toBeGreaterThan(12)
    for (signals.time = 0; signals.time < 80; signals.time += 0.5)
      for (const a of signals.approaches) for (const b of signals.approaches)
        if (a.offset === b.offset && a.group !== b.group) expect([signals.light(a), signals.light(b)]).toContain('red')
  })
  it('hold a vehicle on red and let it go on green', () => {
    const t = lone()
    const a = t.signals.approaches.find((k) => k.link.lane.length > 9) ?? t.signals.approaches[0]
    t.signals.time = 20 - a.offset - a.group * 19.5 + 39
    expect(t.signals.light(a)).toBe('red')
    const v = new Vehicle(0, 'motorcycle', 0.5, a.link, 1)
    v.place()
    t.vehicles.push(v)
    const far = car(v.x + 100, v.z + 60)
    for (let i = 0; i < 60 * 12; i++) t.update(far, 1 / 60)
    expect(v.path[v.index].link).toBe(a.link)
    expect(v.speed).toBeLessThan(0.1)
    for (let i = 0; i < 60 * 16; i++) t.update(far, 1 / 60)
    expect(v.path[v.index].link).not.toBe(a.link)
  })
  it('report the player crossing on red but not on green', () => {
    const t = lone()
    const a = t.signals.approaches[0]
    const cross = () => {
      for (let d = -7; d < 4; d += 0.1) t.update(car(a.stop.x + Math.sin(a.stop.heading) * (d - 2.5), a.stop.z - Math.cos(a.stop.heading) * (d - 2.5), a.stop.heading, 6), 0.001)
      const said = t.notice
      t.notice = ''
      return said
    }
    t.signals.time = 78 - a.offset - a.group * 19.5 + 24
    while (t.signals.light(a) !== 'red') t.signals.time += 1
    expect(cross()).toContain('red light')
    while (t.signals.light(a) !== 'green') t.signals.time += 1
    expect(cross()).toBe('')
  })
})

describe('vehicles', () => {
  it('stop behind the player without touching', () => {
    const t = lone()
    const v = new Vehicle(0, 'car', 0.5, longRoad, 5)
    v.speed = 11
    v.place()
    t.vehicles.push(v)
    const p = longRoad.lane.at(90)
    const player = car(p.x, p.z, p.heading)
    for (let i = 0; i < 60 * 9; i++) {
      t.update(player, 1 / 60)
      if (v.passing) break
      expect(Math.hypot(v.x - p.x, v.z - p.z)).toBeGreaterThan(5.5)
    }
    expect(v.s).toBeGreaterThan(60)
  })
  it('push back when the player drives into them', () => {
    const t = lone()
    const v = new Vehicle(0, 'truck', 0.5, longRoad, 40)
    v.place()
    t.vehicles.push(v)
    const p = longRoad.lane.at(34.5)
    const player = car(p.x, p.z, p.heading, 9)
    t.hit(player)
    expect(player.speed).toBeLessThan(1)
    expect(t.notice).toContain('hit another vehicle')
  })
})

it('a light touch does not freeze a vehicle, a real bump does', () => {
  const t = lone()
  const v = new Vehicle(0, 'car', 0.5, longRoad, 40)
  v.place()
  t.vehicles.push(v)
  const behind = (speed: number) => {
    const p = longRoad.lane.at(35)
    t.hit(car(p.x, p.z, p.heading, speed))
    return v.stunned
  }
  expect(behind(0.3)).toBeLessThanOrEqual(0)
  expect(behind(6)).toBeGreaterThan(0)
})

describe('pedestrians', () => {
  it('use crossings', () => {
    let crossed = 0
    for (const seed of [1, 2, 3, 4]) {
      const t = new Traffic(map, network, seededRandom(seed)), player = car(406 + 30, -101)
      t.fill(player)
      for (let i = 0; i < 60 * 100; i++) {
        t.update(player, 1 / 60)
        crossed += t.pedestrians.list.filter((p) => p.crossing !== undefined && p.walking && Math.abs(p.off) < 1).length
      }
    }
    expect(crossed).toBeGreaterThan(120)
  }, 30000)
  it.each([-2, 0, 1])('are not blocked by a vehicle that stopped on their crossing, %i m from the middle', (past) => {
    const [link, [mark]] = [...network.crossings].find(([l, marks]) => l.lane.length > 120 && l.w > 10 && marks[0] > 40 && marks[0] < l.lane.length - 60)!
    const p = link.centre.at(mark), t = lone()
    t.density = 'off'
    const player = car(p.x + 70, p.z + 70)
    const v = new Vehicle(1, 'jeepney', 0.5, link, link.lane.nearest(p.x, p.z).s + past)
    v.place()
    const walker = { ...p, id: 1, seed: 0.5, link, dir: 1 as const, s: mark, side: -1 as const, off: link.w / 2 + 0.8, crossing: mark, waited: 5, walking: false, dodge: 0 }
    t.pedestrians.list = [walker]
    let crossed = false
    t.vehicles = [v]
    for (let i = 0; i < 60 * 25; i++) {
      t.update(player, 1 / 60)
      crossed ||= Math.abs(walker.off) < 1
    }
    expect(crossed).toBe(true)
  })
  it.each([1, 2, 3])('step out of the way of the jeepney, layout %i', (seed) => {
    const t = new Traffic(map, network, seededRandom(seed))
    t.fill(car(406 + 30, -101))
    expect(t.pedestrians.list.length).toBe(DENSITY.normal.walkers)
    const [p] = t.pedestrians.list
    const s = car(p.x - Math.sin(p.heading) * 9, p.z + Math.cos(p.heading) * 9, p.heading, 8)
    for (let i = 0; i < 60; i++) {
      s.x += Math.sin(s.heading) * s.speed / 60
      s.z -= Math.cos(s.heading) * s.speed / 60
      t.pedestrians.update(s, [], 0, 1 / 60)
    }
    expect(Math.abs(p.dodge)).toBeGreaterThan(1)
  }, 30000)
})

it('keeps people off every other road unless they are crossing', () => {
  for (const route of map.routes) for (const part of [0, 0.3, 0.6, 0.98]) {
    const i = Math.floor((route.directions[0].pts.length / 2 - 1) * part) * 2
    const me = { x: route.directions[0].pts[i] + 40, z: route.directions[0].pts[i + 1] + 40, heading: 0, speed: 0, steer: 0, braking: false }
    const t = new Traffic(map, network, seededRandom(i + 3))
    t.density = 'heavy'
    t.fill(me)
    for (let n = 0; n < 1200; n++) {
      t.pedestrians.update(me, [], 18, 1 / 30)
      if (n % 60) continue
      for (const p of t.pedestrians.list) {
        if (p.crossing !== undefined) continue
        for (const l of network.around(me.x, me.z)) if (l !== p.link && !(l.from === p.link.to && l.to === p.link.from) && Math.hypot(l.from.x - p.x, l.from.z - p.z) < l.centre.length + 10) expect(l.centre.nearest(p.x, p.z).d).toBeGreaterThan(l.w / 2 - 0.6)
      }
    }
  }
}, 30000)
