import { describe, expect, it } from 'vitest'
import { cashFor, fareFor, tripMoney } from '../src/game/passengers/fares.ts'
import { PassengerService, SEATS } from '../src/game/passengers/service.ts'

const STOPS = [0, 1000, 2000, 7000].map((along, i) => ({ name: `Stop ${i}`, along, x: 0, z: -along }))
const car = (along: number, speed = 0) => ({ x: 0, z: -along, heading: 0, speed, steer: 0, braking: false })
const service = (random = () => 0.5) => new PassengerService(STOPS, (s, slot) => ({ x: 4, z: s.z + slot, heading: 0 }), random)
const run = (s: PassengerService, along: number, seconds: number, speed = 0) => {
  for (let t = 0; t < seconds; t += 0.05) s.update(car(along, speed), along, false, false, 0.05)
}

describe('fares', () => {
  it('charges the minimum up to 4 km, then per kilometre', () => {
    expect(fareFor(1, 'commuter')).toBe(14)
    expect(fareFor(4, 'worker')).toBe(14)
    expect(fareFor(4.2, 'worker')).toBe(16)
    expect(fareFor(8, 'worker')).toBe(22)
  })
  it('gives students and seniors 20% off, rounded to 25 centavos', () => {
    expect(fareFor(1, 'student')).toBe(11.25)
    expect(fareFor(8, 'senior')).toBe(17.5)
  })
  it('never hands over less than the fare', () => {
    for (let r = 0; r < 1; r += 0.05) expect(cashFor(22, () => r)).toBeGreaterThanOrEqual(22)
  })
  it('takes fuel and maintenance out of the take-home pay', () => {
    const m = tripMoney(300, 8000)
    expect(m.fuel).toBe(80)
    expect(m.maintenance).toBe(12)
    expect(m.takeHome).toBe(208)
  })
})

describe('passengers', () => {
  it('board when stopped at their stop, and not when driving past', () => {
    const s = service()
    run(s, 0, 3, 8)
    expect(s.aboard).toBe(0)
    run(s, 0, 15)
    expect(s.aboard).toBe(5)
    expect(s.fares).toBeGreaterThan(0)
  })
  it('do not board off the route or away from a stop', () => {
    const s = service()
    run(s, 500, 10)
    for (let t = 0; t < 10; t += 0.05) s.update(car(0), 0, true, false, 0.05)
    expect(s.aboard).toBe(0)
  })
  it('get off at their destination', () => {
    const s = service(() => 0)
    run(s, 0, 15)
    const before = s.aboard
    expect(before).toBeGreaterThan(0)
    expect(s.needs(1).off).toBe(before)
    run(s, 1000, 15)
    expect(s.carried).toBe(before)
  })
  it('never fill more than the seats', () => {
    const s = service(() => 0.99)
    for (let i = 0; i < 20; i++) s.people.push({ ...s.people[0], id: 100 + i })
    run(s, 0, 60)
    expect(s.aboard).toBe(SEATS)
    expect(new Set(s.people.filter((p) => p.stage === 'riding').map((p) => p.seat)).size).toBe(SEATS)
    expect(s.needs(0).on).toBe(0)
  })
  it('are upset when their stop is missed and ride to the next one', () => {
    const s = service(() => 0)
    run(s, 0, 15)
    run(s, 1100, 1, 10)
    expect(s.satisfaction).toBeCloseTo(0.65)
    expect(s.needs(2).off).toBe(s.aboard)
  })
  it('step back when the jeepney drives off while they board', () => {
    const s = service()
    run(s, 0, 0.3)
    expect(s.busy).toBe(true)
    run(s, 0, 0.3, 5)
    expect(s.busy).toBe(false)
    expect(s.aboard).toBe(0)
  })
})

describe('change', () => {
  const paying = () => {
    const s = service()
    s.byHand = true
    run(s, 0, 15)
    return s
  }
  it('is refused when short and accepted when right', () => {
    const s = paying()
    const [{ fare, cash }] = s.payments
    const waiting = s.payments.length, before = s.fares
    expect(cash).toBeGreaterThan(fare)
    expect(s.giveChange(cash - fare - 1)).toBe(false)
    expect(s.payments.length).toBe(waiting)
    expect(s.giveChange(cash - fare)).toBe(true)
    expect(s.fares - before).toBeCloseTo(fare)
  })
  it('costs the driver when too much is given', () => {
    const s = paying()
    const [{ fare, cash }] = s.payments
    const before = s.fares
    s.giveChange(cash - fare + 5)
    expect(s.fares - before).toBeCloseTo(fare - 5)
  })
  it('settles itself after a while or at the terminal', () => {
    const s = paying()
    const waiting = s.payments.length
    run(s, 500, 26, 8)
    expect(s.payments.length).toBe(waiting - 1)
    s.settle()
    expect(s.payments).toEqual([])
  })
})
