import { describe, expect, it } from 'vitest'
import { Climate, HOURS, type Time, type Weather } from '../src/game/environment/climate.ts'
import { noInput } from '../src/game/engine/input.ts'
import { seededRandom } from '../src/game/maps/geometry.ts'
import { stepVehicle } from '../src/game/vehicles/driving.ts'

const at = (time: Time, weather: Weather = 'sunny') => {
  const c = new Climate()
  c.update(0.01, time, weather, true)
  return c
}
const bright = (c: Climate) => c.sunlight + c.skylight

describe('time of day', () => {
  it('is brightest in the afternoon and darkest at night', () => {
    const [morning, afternoon, sunset, night] = (['morning', 'afternoon', 'sunset', 'night'] as const).map((t) => bright(at(t)))
    expect(afternoon).toBeGreaterThan(morning)
    expect(morning).toBeGreaterThan(sunset)
    expect(sunset).toBeGreaterThan(night)
    expect(night).toBeGreaterThan(0.8)
    expect([at('afternoon').night, at('night').night]).toEqual([0, 1])
  })
  it('puts the morning sun in the east and the evening sun in the west', () => {
    expect(at('morning').direction.x).toBeGreaterThan(50)
    expect(at('sunset').direction.x).toBeLessThan(-50)
  })
  it('passes through a whole day without sudden jumps in light', () => {
    const c = new Climate()
    let last = 0
    const seen = new Set<number>()
    for (let i = 0; i < 24 * 60 * 10; i++) {
      c.update(0.1, 'changing', 'sunny', true)
      if (i) expect(Math.abs(bright(c) - last)).toBeLessThan(0.02)
      last = bright(c)
      seen.add(Math.floor(c.hour))
    }
    expect(seen.size).toBe(24)
  })
  it('stands still while the game is paused', () => {
    const c = at('morning')
    const { hour } = c
    for (let i = 0; i < 100; i++) c.update(0.1, 'changing', 'changing', false)
    expect(c.hour).toBe(hour)
  })
  it('moves smoothly to a newly chosen time', () => {
    const c = at('afternoon')
    c.update(0.1, 'night', 'sunny', true)
    expect(c.night).toBeLessThan(0.5)
    for (let i = 0; i < 30; i++) c.update(0.1, 'night', 'sunny', true)
    expect(c.hour).toBeCloseTo(HOURS.night)
  })
})

describe('weather', () => {
  it('clouds over before it rains, and roads dry slowly', () => {
    const c = at('afternoon')
    for (let t = 0; t < 4; t += 0.1) c.update(0.1, 'afternoon', 'rainy', true)
    expect(c.cloud).toBeGreaterThan(0.4)
    expect(c.rain).toBe(0)
    for (let t = 0; t < 30; t += 0.1) c.update(0.1, 'afternoon', 'rainy', true)
    expect([c.rain, c.wet]).toEqual([1, 1])
    for (let t = 0; t < 15; t += 0.1) c.update(0.1, 'afternoon', 'sunny', true)
    expect(c.rain).toBe(0)
    expect(c.wet).toBeGreaterThan(0.5)
  })
  it('changes between all three kinds by itself', () => {
    const c = new Climate(seededRandom(4)), seen = new Set<Weather>()
    for (let t = 0; t < 4000; t++) { c.update(1, 'afternoon', 'changing', true); seen.add(c.weather) }
    expect(seen.size).toBe(3)
  })
  it('makes rain darker than cloud, and cloud darker than sun', () => {
    expect(bright(at('afternoon', 'cloudy'))).toBeLessThan(bright(at('afternoon')))
    expect(bright(at('afternoon', 'rainy'))).toBeLessThan(bright(at('afternoon', 'cloudy')))
  })
  it('needs more room to stop on a wet road, but not much more', () => {
    const stop = (grip: number) => {
      const s = { x: 0, z: 0, heading: 0, speed: 14, steer: 0, braking: false }
      while (s.speed > 0) stepVehicle(s, { ...noInput(), back: true }, 1 / 60, undefined, grip)
      return -s.z
    }
    const longer = stop(at('afternoon', 'rainy').grip) / stop(1)
    expect(longer).toBeGreaterThan(1.15)
    expect(longer).toBeLessThan(1.4)
  })
})
