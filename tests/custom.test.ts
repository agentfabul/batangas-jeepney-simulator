import { describe, expect, it } from 'vitest'
import { applyTrip, DESIGNS, LEVELS, lookFor, newProgress } from '../src/game/career/rules.ts'
import { RED, ROUTES, YELLOW } from '../src/game/routes/catalog.ts'
import { allowed, CHOICES, cleanName, customUnlocks, EXTRAS, NAME_LENGTH, type Custom, type Part } from '../src/game/vehicles/custom.ts'

const TOP = LEVELS.length - 1
const parts = Object.keys(CHOICES) as Part[]
const best = (part: Part) => CHOICES[part].reduce((a, b) => (b.level > a.level ? b : a))

describe('jeepney customization', () => {
  it('never changes the body color of a route', () => {
    for (const route of ROUTES) for (const d of DESIGNS) for (const part of parts) for (const c of CHOICES[part])
      expect(lookFor(d.id, route.id, allowed({ [part]: c.id, body: '#00ff00' } as Partial<Custom>, TOP)).body).toBe(route.colorName === 'Red' ? RED : YELLOW)
  })
  it('keeps every jeepney as it was when nothing is customized', () => {
    const look = lookFor('taal', 'balagtas-bayan', allowed(undefined, 0))
    expect(look).toMatchObject({ name: 'TAAL', accent: '#1c3f94', route: 'BALAGTAS – BAYAN', via: 'BALAGTAS • HILLTOP • BAYAN', signBack: '#1c3f94', ornament: 'horse', art: 'plain', extras: [] })
  })
  it('always shows the real route on the destination sign', () => {
    const look = lookFor('batangueno', 'alangilan-bayan', allowed({ saying: 'INGAT SA BIYAHE', sign: 'black', name: 'lola' }, 0))
    expect(look).toMatchObject({ route: 'ALANGILAN – BAYAN', via: 'INGAT SA BIYAHE', signBack: '#17181c', name: 'LOLA' })
  })
  it('falls back when an item is locked or unknown', () => {
    for (const part of parts) {
      const top = best(part)
      expect(allowed({ [part]: top.id }, TOP)[part]).toBe(top.id)
      if (top.level) expect(allowed({ [part]: top.id }, top.level - 1)[part]).toBe(CHOICES[part][0].id)
      expect(allowed({ [part]: 'nonsense' }, TOP)[part]).toBe(CHOICES[part][0].id)
    }
    expect(allowed({ extras: EXTRAS.map((e) => e.id) }, 0).extras).toEqual(['garland', 'antennas', 'rack'])
  })
  it('leaves a new driver at least two choices for every part', () => {
    for (const part of parts) if (part !== 'rims') expect(CHOICES[part].filter((c) => c.level === 0).length).toBeGreaterThan(1)
    expect(parts.every((part) => CHOICES[part][0].level === 0)).toBe(true)
  })
  it('cleans up names', () => {
    expect(cleanName('  señor  <b>jr</b>')).toBe('SEÑOR BJRB')
    expect(cleanName('a'.repeat(40))).toHaveLength(NAME_LENGTH)
    expect(lookFor('barako', 'alangilan-bayan', allowed({ name: '   ' }, 0)).name).toBe('BARAKO')
  })
  it('tells the driver about newly opened items', () => {
    const trip = { to: 'x', route: 'alangilan-bayan', direction: 'A' as const, driving: 100, satisfaction: 1, carried: 20, expected: 20, takeHome: 200, seconds: 900, km: 8, mistakes: {} }
    const { outcome } = applyTrip({ ...newProgress(), xp: LEVELS[1].xp - 10 }, trip)
    expect(outcome.unlocked).toContain(`${customUnlocks().filter((c) => c.level === 1).length} new garage items`)
  })
})
