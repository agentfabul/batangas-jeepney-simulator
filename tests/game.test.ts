import { driverMirror, mirrorLayout } from '../src/game/vehicles/mirrorLayout.ts'
import { describe, expect, it } from 'vitest'
import { createKeyboard, noInput } from '../src/game/engine/input.ts'
import { createDrag, Look } from '../src/game/camera/look.ts'
import { SmokePool, smokeRates } from '../src/game/effects/smoke.ts'
import { ChunkStreamer } from '../src/game/environment/chunkStreamer.ts'
import { GameSession } from '../src/game/engine/session.ts'
import { CollisionWorld } from '../src/game/physics/collision.ts'
import { RouteTracker } from '../src/game/routes/progress.ts'
import { stepVehicle, type VehicleState } from '../src/game/vehicles/driving.ts'
import type { MapChunk, MapOverview, RouteDirection } from '../src/types/map.ts'

const vehicle = (over: Partial<VehicleState> = {}): VehicleState => ({ x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false, ...over })
const drive = (s: VehicleState, keys: object, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepVehicle(s, { ...noInput(), ...keys }, 1 / 60)
}
const emptyChunk: MapChunk = { g: [0, 0, 0, 0], roads: [], dashes: [], buildings: [], areas: [], trees: [], poles: [], lamps: [], crossings: [], signs: [] }
const bounds = { minX: -500, maxX: 500, minZ: -500, maxZ: 500 }
const wallAhead: MapChunk = { ...emptyChunk, buildings: [{ p: [-20, -60, 20, -60, 20, -50, -20, -50], k: 'house', l: 1, f: 0, s: 0 }] }
const line = (pts: number[], stops: [string, number][] = []): RouteDirection => ({
  id: 'A', from: 'a', to: 'b', pts, length: 0, filledMetres: 0, stops: stops.map(([name, along]) => ({ name, along, x: 0, z: 0 })),
})
const map: MapOverview = { origin: { lat: 0, lon: 0 }, bounds, chunkSize: 250, chunks: [], routes: [], signals: [], crossings: [], roads: [{ c: 'minor', w: 6, o: 0, p: [0, 400, 0, -400] }] }

describe('driving', () => {
  it('tops out between 60 and 90 km/h', () => {
    const s = vehicle()
    drive(s, { forward: true }, 60)
    expect(s.speed * 3.6).toBeGreaterThan(60)
    expect(s.speed * 3.6).toBeLessThan(90)
  })
  it('stops from 50 km/h within 30 m', () => {
    const s = vehicle({ speed: 50 / 3.6 })
    drive(s, { back: true }, 1.9)
    expect(s.speed).toBeLessThan(0.5)
    expect(-s.z).toBeLessThan(30)
  })
  it('reverses from rest with S', () => {
    const s = vehicle()
    drive(s, { back: true }, 2)
    expect(s.speed).toBeLessThan(0)
    expect(s.z).toBeGreaterThan(0)
  })
  it('turns clockwise when steering right', () => {
    const s = vehicle({ speed: 6 })
    drive(s, { right: true }, 1)
    expect(s.heading).toBeGreaterThan(0.2)
    expect(s.x).toBeGreaterThan(0)
  })
})

describe('session', () => {
  it('does not pass through a wall at top speed, even with long frames', () => {
    const g = new GameSession(map, new CollisionWorld(map), line([0, 0, 0, -300]), false)
    g.world.addChunk('0_0', wallAhead)
    Object.assign(g.state, { x: 0, z: 0, speed: 22 })
    for (let i = 0; i < 60; i++) g.update({ ...noInput(), forward: true }, 0.5)
    expect(g.state.z).toBeGreaterThan(-50)
    expect(g.state.speed).toBeLessThan(1)
  })
  it('stops at the edge of the map and can return to the road', () => {
    const g = new GameSession(map, new CollisionWorld(map), line([0, 0, 0, -300]), false)
    Object.assign(g.state, { x: 480, heading: Math.PI / 2, speed: 20 })
    for (let i = 0; i < 200; i++) g.update({ ...noInput(), forward: true }, 1 / 60)
    expect(g.state.x).toBeLessThanOrEqual(494)
    g.returnToRoad()
    expect(Math.abs(g.state.x)).toBeCloseTo(1.5)
  })
  it('starts in the right-hand lane', () => {
    expect(new GameSession(map, new CollisionWorld(map), line([0, 0, 0, -300]), true).state.x).toBeCloseTo(1.5)
  })
})

describe('collision', () => {
  it('forgets walls of released sections', () => {
    const w = new CollisionWorld(map)
    w.addChunk('a', wallAhead)
    expect(w.clearDistance(0, -40, 0, -1, 20)).toBeLessThan(12)
    w.removeChunk('a')
    expect(w.clearDistance(0, -40, 0, -1, 20)).toBe(20)
  })
})

describe('keyboard', () => {
  it('releases every key when the window loses focus', () => {
    const target = new EventTarget()
    const k = createKeyboard(target)
    target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }))
    expect(k.input.forward).toBe(true)
    target.dispatchEvent(new Event('blur'))
    expect(k.input.forward).toBe(false)
  })
})

describe('route progress', () => {
  it('follows the line and moves on to the next stop', () => {
    const t = new RouteTracker(line([0, 0, 1000, 0], [['One', 100], ['Two', 900]]))
    expect(t.update(50, 3)).toMatchObject({ along: 50, remaining: 950, offRoute: false, distanceToStop: 50 })
    expect(t.update(150, 0).nextStop?.name).toBe('Two')
  })
  it('does not jump to a parallel later leg', () => {
    const t = new RouteTracker(line([0, 0, 1000, 0, 1000, 10, 0, 10]))
    expect(t.update(20, 9).along).toBeCloseTo(20)
  })
  it('reports leaving the route and keeps the last progress', () => {
    const t = new RouteTracker(line([0, 0, 1000, 0]))
    t.update(100, 0)
    expect(t.update(120, 60)).toMatchObject({ offRoute: true, along: 100, arrived: false })
  })
  it('arrives at the end', () => {
    const t = new RouteTracker(line([0, 0, 150, 0]))
    expect(t.update(140, 0).arrived).toBe(true)
  })
})

describe('chunk streaming', () => {
  const settle = () => new Promise((r) => setTimeout(r))
  it('loads near sections, releases far ones and retries failures', async () => {
    let fail = true
    const s = new ChunkStreamer(['0_0', '1_0', '9_0'], 250, async () => {
      if (fail) throw new Error('offline')
      return emptyChunk
    })
    expect(s.around(10, 10, 300)).toEqual(['0_0', '1_0'])
    s.update(10, 10, 300, 0)
    await settle()
    expect(s.ready.size).toBe(0)
    fail = false
    s.update(10, 10, 300, 100)
    await settle()
    expect(s.ready.size).toBe(0)
    s.update(10, 10, 300, 5000)
    await settle()
    expect([...s.ready.keys()]).toEqual(['0_0', '1_0'])
    s.update(2300, 10, 100, 6000)
    await settle()
    expect([...s.ready.keys()]).toEqual(['9_0'])
  })
})

describe('smoke', () => {
  const at = (change: Partial<VehicleState>): VehicleState => ({ x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false, ...change })

  it('idles lightly and blows dark smoke when pulling away', () => {
    expect(smokeRates(at({}), noInput(), false)).toEqual({ exhaust: 6, soot: 0, tire: 0, dust: 0 })
    expect(smokeRates(at({}), { ...noInput(), forward: true }, false).soot).toBeGreaterThan(15)
  })

  it('smokes the tires only when braking at speed and raises dust only off the road', () => {
    expect(smokeRates(at({ speed: 12, braking: true }), noInput(), false).tire).toBeGreaterThan(0)
    expect(smokeRates(at({ speed: 2, braking: true }), noInput(), false).tire).toBe(0)
    expect(smokeRates(at({ speed: 12 }), noInput(), true).dust).toBeGreaterThan(0)
    expect(smokeRates(at({ speed: 12 }), noInput(), false).dust).toBe(0)
  })

  it('starts at the exhaust pipe behind the jeepney and clears away', () => {
    const pool = new SmokePool(20)
    pool.emit({ exhaust: 1, soot: 0, tire: 0, dust: 0 }, at({ x: 100, z: 50, heading: Math.PI / 2 }), 1)
    expect(pool.alive).toBe(1)
    expect(pool.position[0]).toBeCloseTo(96.85)
    expect(pool.position[2]).toBeCloseTo(49.22)
    for (let i = 0; i < 120; i++) pool.update(1 / 60)
    expect(pool.alive).toBe(0)
  })

  it('never grows past its limit', () => {
    const pool = new SmokePool(20)
    pool.emit({ exhaust: 500, soot: 0, tire: 0, dust: 0 }, at({}), 1)
    expect(pool.alive).toBe(20)
  })
})

describe('drag to look', () => {
  const pointer = (type: string, id: number, x: number, y: number) => Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y })

  it('turns with one finger, ignores a second one and stops on release', () => {
    const target = new EventTarget(), look = new Look()
    createDrag(target, look, () => true)
    target.dispatchEvent(pointer('pointermove', 1, 500, 0))
    expect(look.yaw).toBe(0)
    target.dispatchEvent(pointer('pointerdown', 1, 0, 0))
    target.dispatchEvent(pointer('pointerdown', 2, 300, 0))
    target.dispatchEvent(pointer('pointermove', 2, 900, 0))
    expect(look.yaw).toBe(0)
    target.dispatchEvent(pointer('pointermove', 1, 100, 20))
    expect(look.yaw).toBeCloseTo(0.6)
    expect(look.pitch).toBeCloseTo(0.12)
    target.dispatchEvent(pointer('pointerup', 1, 100, 20))
    target.dispatchEvent(pointer('pointermove', 1, 400, 20))
    expect(look.yaw).toBeCloseTo(0.6)
  })

  it('stays put while parked or held and swings back when driving', () => {
    const look = new Look()
    look.drag(300, 0)
    const yaw = look.yaw
    look.settle(0, 1)
    look.held = true
    look.settle(10, 1)
    expect(look.yaw).toBe(yaw)
    look.held = false
    for (let i = 0; i < 180; i++) look.settle(10, 1 / 60)
    expect(Math.abs(look.yaw)).toBeLessThan(0.02)
  })

  it('goes all the way round but never under the road', () => {
    const look = new Look()
    for (let i = 0; i < 50; i++) look.drag(100, -100)
    expect(Math.abs(look.yaw)).toBeLessThanOrEqual(Math.PI)
    expect(look.pitch).toBeGreaterThan(-0.3)
  })
})

describe('mirrors on screen', () => {
  it.each([[1366, 768], [1920, 1080], [812, 375], [667, 375]])('fit between the side panels at %i x %i', (width, height) => {
    const m = mirrorLayout(width, height)!
    expect(m.left.x).toBeGreaterThanOrEqual(210)
    expect(m.right.x + m.right.w).toBeLessThanOrEqual(width - 135)
    expect(m.left.x + m.left.w).toBeLessThan(m.inside.x)
    expect(m.inside.x + m.inside.w).toBeLessThan(m.right.x)
    expect(m.inside.y + m.inside.h).toBeLessThan(height * 0.25)
  })

  it('show the right one beside the mini-map from the seat on phones', () => {
    const m = driverMirror(812, 375, true)!
    expect(m.x + m.w).toBeLessThanOrEqual(812 - 135)
    expect(m.x).toBeGreaterThan(812 * 0.68)
    expect(driverMirror(1366, 768, false)!.x + driverMirror(1366, 768, false)!.w).toBeLessThan(1366)
  })

  it('stay off narrow screens', () => {
    expect(mirrorLayout(375, 812)).toBeUndefined()
    expect(mirrorLayout(560, 400)).toBeUndefined()
  })
})
