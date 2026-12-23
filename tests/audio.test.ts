import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hear, trafficVoices } from '../src/game/audio/engine.ts'
import * as synth from '../src/game/audio/synth.ts'
import { createKeyboard, noInput } from '../src/game/engine/input.ts'
import { GameSession } from '../src/game/engine/session.ts'
import { CollisionWorld } from '../src/game/physics/collision.ts'
import type { Vehicle } from '../src/game/traffic/traffic.ts'
import type { MapOverview } from '../src/types/map.ts'

const { RATE, ENGINE_RPM, SONG_SECONDS, ...makers } = synth
const player = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false }
const car = (id: number, x: number, z: number, speed = 8) => ({ id, x, z, speed, kind: 'car' }) as Vehicle

function strength(samples: Float32Array, f: number) {
  let re = 0, im = 0
  samples.forEach((v, i) => {
    re += v * Math.cos((2 * Math.PI * f * i) / RATE)
    im += v * Math.sin((2 * Math.PI * f * i) / RATE)
  })
  return Math.hypot(re, im) / samples.length
}

describe('sounds', () => {
  it.each(Object.entries(makers))('%s is audible, clean and never clips', (_name, maker) => {
    const s = maker()
    expect(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
    expect(Math.sqrt(s.reduce((a, v) => a + v * v, 0) / s.length)).toBeGreaterThan(0.05)
  })
  it.each([['horn', makers.horn], ['engine', makers.engine], ['music', makers.music], ['murmur', makers.murmur], ['rain', makers.rain], ['crickets', makers.crickets]] as const)('%s loops without a click', (_name, maker) => {
    const s = maker()
    let step = 0
    for (let i = 1; i < s.length; i++) step = Math.max(step, Math.abs(s[i] - s[i - 1]))
    expect(Math.abs(s[0] - s.at(-1)!)).toBeLessThanOrEqual(step)
  })
  it('plays the horn on its two notes', () => {
    const s = makers.horn()
    expect(strength(s, 392)).toBeGreaterThan(strength(s, 440) * 10)
    expect(strength(s, 494)).toBeGreaterThan(strength(s, 440) * 10)
  })
})

describe('traffic sound', () => {
  it('is louder when near and comes from the right side', () => {
    expect(hear(car(1, 5, 0), player).level).toBeGreaterThan(hear(car(1, 30, 0), player).level)
    expect(hear(car(1, 100, 0), player).level).toBe(0)
    expect(hear(car(1, 5, 0), player).pan).toBeGreaterThan(0.3)
    expect(hear(car(1, 5, 0), { ...player, heading: Math.PI }).pan).toBeLessThan(-0.3)
  })
  it('keeps a vehicle on the same voice while it stays near', () => {
    const cars = [car(1, 5, 0), car(2, 9, 0), car(3, 12, 0)]
    const first = trafficVoices(cars, player, [undefined, undefined])
    expect(first.map((v) => v?.id)).toEqual([1, 2])
    const later = trafficVoices([car(1, 11, 0), car(2, 4, 0), car(3, 20, 0)], player, first.map((v) => v?.id))
    expect(later.map((v) => v?.id)).toEqual([1, 2])
    expect(trafficVoices([], player, [1, 2])).toEqual([undefined, undefined])
  })
})

describe('horn and turn signals', () => {
  const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
  const start = () => new GameSession(map, new CollisionWorld(map), map.routes[0].directions[0], false)

  it('sounds the horn only while H is held', () => {
    const target = new EventTarget(), keys = createKeyboard(target)
    const press = (type: string) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code: 'KeyH' }))
    press('keydown')
    expect(keys.input.horn).toBe(true)
    press('keyup')
    expect(keys.input.horn).toBe(false)
  })
  it('blinks, and turns off after the turn', () => {
    const s = start()
    s.toggleSignal(1)
    const lit = new Set<boolean>()
    for (let i = 0; i < 90; i++) {
      s.update(noInput(), 1 / 60)
      lit.add(s.lit)
    }
    expect(lit.size).toBe(2)
    expect(s.signal).toBe(1)
    for (let i = 0; i < 40; i++) s.update({ ...noInput(), right: true }, 1 / 60)
    for (let i = 0; i < 60; i++) s.update(noInput(), 1 / 60)
    expect(s.signal).toBe(0)
  })
  it('stays on when steering the other way, and a second press turns it off', () => {
    const s = start()
    s.toggleSignal(-1)
    for (let i = 0; i < 40; i++) s.update({ ...noInput(), right: true }, 1 / 60)
    for (let i = 0; i < 60; i++) s.update(noInput(), 1 / 60)
    expect(s.signal).toBe(-1)
    s.toggleSignal(1)
    expect(s.signal).toBe(1)
    s.toggleSignal(1)
    expect(s.signal).toBe(0)
  })
})
