import { describe, expect, it } from 'vitest'
import { noInput } from '../src/game/engine/input.ts'
import { stepVehicle, type DriveInput } from '../src/game/vehicles/driving.ts'
import { Gearbox, gearName, IDLE } from '../src/game/vehicles/gearbox.ts'
import { tiltAngle, tiltSteer } from '../src/utils/tilt.ts'

const setup = (manual = true) => {
  const s = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false }
  const box = new Gearbox()
  box.manual = manual
  const run = (keys: Partial<DriveInput>, seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      box.step(s.speed, !!keys.forward, 1 / 60)
      stepVehicle(s, { ...noInput(), ...keys }, 1 / 60, box)
      each?.()
    }
    return s.speed
  }
  return { s, box, run }
}

describe('manual gears', () => {
  it('tops out in each gear until you shift up', () => {
    const { box, run } = setup()
    const tops = [1, 2, 3, 4, 5].map((g) => { box.shift(g); return run({ forward: true }, 25) })
    tops.slice(0, 4).forEach((v, i) => expect(v).toBeCloseTo([4.5, 8.5, 13, 18][i], 0))
    expect(tops[4]).toBeGreaterThan(20)
    expect(tops[4]).toBeLessThan(24)
  })
  it('pulls about as hard as the automatic when shifted well', () => {
    const auto = setup(false), hand = setup()
    const slow = auto.run({ forward: true }, 10)
    const quick = hand.run({ forward: true }, 10, () => { if (hand.box.rpm > 2350 && hand.box.gear < 5) hand.box.shift(hand.box.gear + 1) })
    expect(quick / slow).toBeGreaterThan(0.75)
    expect(quick / slow).toBeLessThan(1.15)
  })
  it('revs in neutral without moving', () => {
    const { box, run } = setup()
    box.shift(0)
    expect(run({ forward: true }, 3)).toBe(0)
    expect(box.rpm).toBeGreaterThan(2000)
  })
  it('only reverses in reverse, and brakes without rolling back', () => {
    const { box, run } = setup()
    run({ forward: true }, 2)
    expect(run({ back: true }, 4)).toBe(0)
    box.shift(-1)
    expect(run({ forward: true }, 3)).toBeLessThan(-2)
    expect(gearName(box.gear)).toBe('R')
  })
  it('refuses reverse while rolling and a gear that is too low', () => {
    const { box, run } = setup()
    for (const g of [1, 2, 3]) { box.shift(g); run({ forward: true }, 8) }
    box.shift(-1)
    expect([box.gear, box.notice]).toEqual([3, 'Stop first, then shift to reverse.'])
    box.shift(1)
    expect([box.gear, box.refused]).toEqual([3, 2])
    run({}, 3)
    expect(box.notice).toBe('')
  })
  it('stalls when pulling away in a high gear and restarts in first', () => {
    const { box, run } = setup()
    box.shift(4)
    run({ forward: true }, 3)
    expect(box.stalled).toBe(true)
    box.shift(5)
    expect(box.stalled).toBe(true)
    box.shift(1)
    expect(box.stalled).toBe(false)
    expect(run({ forward: true }, 3)).toBeGreaterThan(3)
  })
  it('slows faster in a low gear than in neutral', () => {
    const [low, free] = [2, 0].map((gear) => {
      const { box, run } = setup()
      box.shift(2)
      run({ forward: true }, 8)
      box.shift(gear)
      return run({}, 3)
    })
    expect(low).toBeLessThan(free - 1)
  })
})

describe('automatic gears', () => {
  it('idles, climbs through the gears and drops back down', () => {
    const { box } = setup(false)
    for (let i = 0; i < 120; i++) box.step(0, false, 1 / 60)
    expect(box.rpm).toBeCloseTo(IDLE, -1)
    const seen = new Set<number>()
    for (let v = 0; v < 21; v += 0.05) {
      box.step(v, true, 1 / 60)
      seen.add(box.gear)
      expect(box.rpm).toBeLessThan(2700)
    }
    expect([...seen]).toEqual([1, 2, 3, 4, 5])
    for (let v = 21; v > 0; v -= 0.1) box.step(v, false, 1 / 60)
    expect(box.gear).toBe(1)
  })
  it('does not hunt between gears at a steady speed', () => {
    for (let v = 0; v < 22; v += 0.25) {
      const { box } = setup(false)
      for (let i = 0; i < 60; i++) box.step(v, true, 1 / 60)
      const { gear } = box
      for (let i = 0; i < 300; i++) {
        box.step(v, true, 1 / 60)
        expect(box.gear).toBe(gear)
      }
    }
  })
})

describe('tilt steering', () => {
  it('reads the same lean whichever way the phone is turned', () => {
    expect(tiltAngle(20, -60, 90)).toBeCloseTo(20)
    expect(tiltAngle(-20, 60, 270)).toBeCloseTo(20)
    expect(tiltAngle(-20, 60, -90)).toBeCloseTo(20)
    expect(tiltAngle(0, 20, 0)).toBeCloseTo(20)
    expect(tiltAngle(0, -45, 90)).toBeCloseTo(0)
  })
  it('ignores small wobbles, turns more with more lean and stops at full lock', () => {
    expect(tiltSteer(1.5, 25)).toBe(0)
    expect(tiltSteer(12, 25)).toBeGreaterThan(0.2)
    expect(tiltSteer(12, 25)).toBeLessThan(0.6)
    expect(tiltSteer(-40, 25)).toBe(-1)
  })
  it('steers part of the way for a part tilt', () => {
    const angle = (keys: Partial<DriveInput>) => { const { s, run } = setup(false); run(keys, 2); return s.steer }
    expect(angle({ steer: 0.5 })).toBeCloseTo(angle({ right: true }) / 2, 2)
    expect(angle({ steer: -1 })).toBeCloseTo(angle({ left: true }), 5)
  })
})
