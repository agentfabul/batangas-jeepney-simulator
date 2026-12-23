import { describe, expect, it } from 'vitest'
import { noInput } from '../src/game/engine/input.ts'
import { tripMoney } from '../src/game/passengers/fares.ts'
import { stepVehicle, TOP_SPEED } from '../src/game/vehicles/driving.ts'
import { buyNext, engineAt, ENGINES } from '../src/game/vehicles/engines.ts'
import { Gearbox } from '../src/game/vehicles/gearbox.ts'

function run(tier: number, manual: boolean, seconds: number) {
  const s = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false }, g = new Gearbox()
  g.manual = manual
  g.engine = engineAt(tier)
  let early = 0
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.step(s.speed, true, 1 / 60)
    if (manual && g.rpm > 2350) g.shift(g.gear + 1)
    stepVehicle(s, { ...noInput(), forward: true }, 1 / 60, g)
    if (t < 12) early = -s.z
  }
  return { early, speed: s.speed }
}

describe('engine upgrades', () => {
  it('cannot be bought without enough money', () => {
    expect(buyNext({ balance: 0, engine: 0 })).toBeUndefined()
    expect(buyNext({ balance: ENGINES[1].price - 0.25, engine: 0 })).toBeUndefined()
    expect(buyNext({ balance: -50, engine: 2 })).toBeUndefined()
  })
  it('takes the exact price and fits the next engine', () => {
    expect(buyNext({ balance: ENGINES[1].price, engine: 0 })).toEqual({ balance: 0, engine: 1 })
    expect(buyNext({ balance: 5000, engine: 1 })).toEqual({ balance: 5000 - ENGINES[2].price, engine: 2 })
  })
  it('stops at the best engine', () => {
    expect(buyNext({ balance: 1e6, engine: ENGINES.length - 1 })).toBeUndefined()
  })
  it.each([true, false])('makes each engine quicker, faster and cheaper to run than the last (manual %s)', (manual) => {
    const runs = ENGINES.map((_, i) => run(i, manual, 60))
    if (process.env.STATS) console.log(manual, runs.map((r) => `${r.early.toFixed(0)} m, ${(r.speed * 3.6).toFixed(0)} km/h`))
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i].early).toBeGreaterThan(runs[i - 1].early * 1.02)
      expect(runs[i].speed).toBeGreaterThan(runs[i - 1].speed)
      expect(ENGINES[i].price).toBeGreaterThan(ENGINES[i - 1].price)
      expect(tripMoney(300, 8000, ENGINES[i].kmPerLitre).takeHome).toBeGreaterThan(tripMoney(300, 8000, ENGINES[i - 1].kmPerLitre).takeHome)
    }
    expect(runs.at(-1)!.speed).toBeLessThan(TOP_SPEED * 1.25)
  })
  it('needs a few real trips for the first upgrade, not dozens', () => {
    const trips = ENGINES[1].price / tripMoney(16 * 14, 7500).takeHome
    expect(trips).toBeGreaterThan(1)
    expect(trips).toBeLessThan(5)
  })
})
