import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DrivingRecord, limitFor, MISTAKES } from '../src/game/career/record.ts'
import { ACHIEVEMENTS, applyTrip, DESIGNS, gradeTest, levelAt, LEVELS, MISSIONS, lookFor, newProgress, QUIZ, QUIZ_PASS, section, type Trip, tripXp } from '../src/game/career/rules.ts'
import { allowed } from '../src/game/vehicles/custom.ts'
import { nearestRoad } from '../src/game/maps/roads.ts'
import { RouteTracker } from '../src/game/routes/progress.ts'
import { RED, ROUTES, YELLOW } from '../src/game/routes/catalog.ts'
import type { MapOverview } from '../src/types/map.ts'

const map: MapOverview = JSON.parse(readFileSync('public/map/overview.json', 'utf8'))
const trip = (over: Partial<Trip> = {}): Trip => ({ to: 'Bayan', route: 'alangilan-bayan', direction: 'A', driving: 100, satisfaction: 1, carried: 20, expected: 20, takeHome: 200, seconds: 900, km: 8, mistakes: {}, ...over })

describe('driving record', () => {
  it('starts at 100 and takes points for each mistake, never below 0', () => {
    const r = new DrivingRecord()
    expect(r.score).toBe(100)
    r.add('crash')
    r.add('light')
    expect(r.score).toBe(100 - MISTAKES.crash.points - MISTAKES.light.points)
    for (let i = 0; i < 20; i++) {
      r.watch(0, false, 5)
      r.add('people')
    }
    expect(r.score).toBe(0)
  })
  it('counts one crash once, even when it lasts many steps', () => {
    const r = new DrivingRecord()
    for (let i = 0; i < 60; i++) {
      r.add('crash')
      r.watch(0, false, 1 / 60)
    }
    expect(r.counts.crash).toBe(1)
  })
  it('marks speeding only after a few seconds over the limit', () => {
    const r = new DrivingRecord()
    r.limit = limitFor('minor')
    for (let i = 0; i < 20; i++) r.watch(12.2, false, 0.1)
    expect(r.counts.speeding).toBeUndefined()
    for (let i = 0; i < 100; i++) r.watch(11.5, false, 0.1)
    expect(r.counts.speeding).toBeUndefined()
    for (let i = 0; i < 35; i++) r.watch(14, false, 0.1)
    expect(r.counts.speeding).toBe(1)
  })
  it('marks leaving the route once until the driver is back', () => {
    const r = new DrivingRecord()
    for (let i = 0; i < 100; i++) r.watch(5, true, 0.1)
    expect(r.counts.route).toBe(1)
  })
})

describe('career', () => {
  it('gives more experience for safer, happier trips', () => {
    expect(tripXp(trip())).toBeGreaterThan(tripXp(trip({ driving: 50 })))
    expect(tripXp(trip())).toBeGreaterThan(tripXp(trip({ satisfaction: 0.5 })))
    expect(tripXp(trip())).toBeGreaterThan(tripXp(trip({ carried: 5 })))
    expect(tripXp(trip())).toBeGreaterThan(tripXp(trip({ takeHome: 20 })))
    expect(tripXp(trip({ takeHome: -90 }))).toBeGreaterThan(0)
  })
  it('reaches every level in order and unlocks its jeepney and mission', () => {
    let p = newProgress()
    const levels: string[] = [], unlocked: string[] = []
    for (let i = 0; i < 40; i++) {
      const r = applyTrip(p, trip({ direction: i % 2 ? 'B' : 'A', route: ROUTES[Math.floor(i / 5) % ROUTES.length].id }))
      p = r.progress
      if (r.outcome.level) levels.push(r.outcome.level)
      unlocked.push(...r.outcome.unlocked)
    }
    expect(levels).toEqual(LEVELS.slice(1).map((l) => l.name))
    expect(unlocked.filter((u) => u.endsWith('jeepney'))).toHaveLength(DESIGNS.length - 1)
    expect(unlocked.filter((u) => u.endsWith('mission'))).toHaveLength(MISSIONS.filter((m) => m.level).length)
    expect(unlocked.filter((u) => u.endsWith('route'))).toEqual(['Balagtas – Bayan route', 'Rosario – Batangas City route', 'Lipa – Batangas City route'])
    expect(new Set(p.achievements).size).toBe(ACHIEVEMENTS.length)
    expect(p.achievements).toHaveLength(ACHIEVEMENTS.length)
    expect(p.history).toHaveLength(8)
  })
  it('pays the mission bonus only when it is met', () => {
    const p = newProgress()
    expect(applyTrip(p, trip({ carried: 15 })).outcome.bonus).toBe(50)
    const missed = applyTrip(p, trip({ carried: 14 }))
    expect(missed.outcome.bonus).toBe(0)
    expect(missed.progress.earned).toBe(200)
  })
  it('needs both ways on the same route for Balikan', () => {
    const once = applyTrip(newProgress(), trip()).progress
    expect(applyTrip(once, trip({ route: 'balagtas-bayan', direction: 'B' })).progress.achievements).not.toContain('both')
    expect(applyTrip(once, trip({ direction: 'B' })).progress.achievements).toContain('both')
  })
  it('keeps city jeepneys yellow and Lipa and Rosario jeepneys red, with their own route signs', () => {
    for (const r of ROUTES) for (const d of DESIGNS) expect(lookFor(d.id, r.id, allowed(undefined, 0))).toMatchObject({ body: r.id.endsWith('-bayan') ? YELLOW : RED, route: r.sign })
  })
  it('gives long routes more experience and judges them by average speed', () => {
    expect(tripXp(trip({ km: 29.5 }))).toBeGreaterThan(tripXp(trip()) * 3)
    const schedule = MISSIONS.find((m) => m.id === 'schedule')!
    expect(schedule.done(trip({ km: 29.5, seconds: 4000 }))).toBe(true)
    expect(schedule.done(trip({ km: 29.5, seconds: 5000 }))).toBe(false)
  })
  it('knows the level at the exact limits', () => {
    expect(levelAt(299)).toBe(0)
    expect(levelAt(300)).toBe(1)
  })
})

it('keeps the speed limit steady past side streets', () => {
  for (const d of map.routes.flatMap((r) => r.directions)) {
    const t = new RouteTracker(d)
    let changes = 0, last = 0
    for (let s = 0; s < d.length; s += 10) {
      const p = t.pose(s)
      const limit = limitFor(nearestRoad(map, p.x, p.z, p.heading).road.c)
      if (last && limit !== last) changes++
      last = limit
    }
    expect(changes).toBeLessThan(12)
  }
}, 30000)

describe('application', () => {
  it('passes the driving test only with safe driving and passengers served', () => {
    expect(gradeTest(75, 4, {}).passed).toBe(true)
    expect(gradeTest(74, 4, {}).passed).toBe(false)
    expect(gradeTest(100, 0, {}).passed).toBe(false)
  })
  it('has one right answer for each question', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(QUIZ_PASS)
    for (const q of QUIZ) expect(q.answers[q.right]).toBeTruthy()
  })
  it('cuts the test road out of the real route', () => {
    const route = map.routes[0].directions[0]
    const cut = section(route, 'Nuciti Central', 'Robinsons Bank', 90)
    let length = 0
    for (let i = 2; i < cut.pts.length; i += 2) length += Math.hypot(cut.pts[i] - cut.pts[i - 2], cut.pts[i + 1] - cut.pts[i - 1])
    expect(length).toBeCloseTo(cut.length, 0)
    expect(cut.stops.map((s) => s.name)).toEqual(['Nuciti Central', 'Robinsons Bank'])
    expect(cut.stops[0].along).toBeCloseTo(90, 0)
    expect(cut.stops[1].along).toBeCloseTo(cut.length, 0)
  })
})
