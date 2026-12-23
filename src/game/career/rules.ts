import type { RouteDirection } from '../../types/map.ts'
import { RED, routeCard, ROUTES } from '../routes/catalog.ts'
import { type Custom, customUnlocks, pick } from '../vehicles/custom.ts'
import type { JeepneyLook } from '../vehicles/jeepneyModel.ts'
import type { Mistake } from './record.ts'

export interface Trip {
  to: string; route: string; direction: 'A' | 'B'; driving: number; satisfaction: number; carried: number; expected: number
  takeHome: number; seconds: number; km: number; mistakes: Partial<Record<Mistake, number>>
}
export interface Progress {
  xp: number; trips: number; carried: number; earned: number; drivingTotal: number; satisfactionTotal: number; best: number
  directions: string[]; achievements: string[]; design: string; mission: string; history: Trip[]
}
export interface Outcome { xp: number; bonus: number; mission?: { name: string; done: boolean }; level?: string; unlocked: string[]; achievements: string[] }

export const newProgress = (): Progress => ({
  xp: 0, trips: 0, carried: 0, earned: 0, drivingTotal: 0, satisfactionTotal: 0, best: 0, directions: [], achievements: [], design: 'batangueno', mission: 'house', history: [],
})

export const LEVELS = [
  { name: 'Beginner Driver', xp: 0 }, { name: 'Regular Driver', xp: 300 }, { name: 'Experienced Driver', xp: 900 },
  { name: 'Professional Driver', xp: 2000 }, { name: 'Jeepney Operator', xp: 4000 },
]
export const levelAt = (xp: number) => LEVELS.findLastIndex((l) => xp >= l.xp)

const CLASSIC = { accent: RED, name: 'BATANGUEÑO' }
export const DESIGNS: { id: string; level: number; paint: typeof CLASSIC }[] = [
  { id: 'batangueno', level: 0, paint: { ...CLASSIC } },
  { id: 'barako', level: 1, paint: { ...CLASSIC, name: 'BARAKO', accent: '#6b3a1e' } },
  { id: 'taal', level: 2, paint: { ...CLASSIC, name: 'TAAL', accent: '#1c3f94' } },
  { id: 'ala-eh', level: 3, paint: { ...CLASSIC, name: 'ALA EH!', accent: '#1f7a45' } },
  { id: 'hari', level: 4, paint: { ...CLASSIC, name: 'HARI NG DAAN', accent: '#25262b' } },
]
export function lookFor(design: string, route: string, custom: Custom): JeepneyLook {
  const { body, sign, via } = routeCard(route)
  const { paint } = DESIGNS.find((d) => d.id === design) ?? DESIGNS[0]
  const accent = pick('trim', custom.trim).color ?? paint.accent
  const board = pick('sign', custom.sign)
  return {
    body, accent, name: custom.name || paint.name, route: sign, via: custom.saying === 'route' ? via : custom.saying,
    signBack: board.color ?? accent, signInk: board.ink ?? (custom.trim === 'white' ? '#c4161c' : '#ffffff'),
    rims: pick('rims', custom.rims).color!, seats: pick('seats', custom.seats).color!, art: custom.art, ornament: custom.ornament, extras: custom.extras,
  }
}

export const MISSIONS: { id: string; name: string; text: string; level: number; bonus: number; done: (t: Trip) => boolean }[] = [
  { id: 'house', name: 'Full house', text: 'Carry 15 passengers in one trip.', level: 0, bonus: 50, done: (t) => t.carried >= 15 },
  { id: 'smooth', name: 'Smooth ride', text: 'Finish with 95% passenger satisfaction.', level: 0, bonus: 50, done: (t) => t.carried > 0 && t.satisfaction >= 0.95 },
  { id: 'clean', name: 'Clean record', text: 'Finish with a driving score of 100.', level: 1, bonus: 100, done: (t) => t.driving === 100 },
  { id: 'nobody', name: 'No one left behind', text: 'Serve 9 out of 10 passengers and miss no stop.', level: 2, bonus: 120, done: (t) => t.carried >= t.expected * 0.9 && !t.mistakes.missed },
  { id: 'schedule', name: 'On schedule', text: 'Average 25 km/h, stops included, with a driving score of 90.', level: 3, bonus: 150, done: (t) => t.km / (t.seconds / 3600) >= 25 && t.driving >= 90 },
  { id: 'model', name: 'Model driver', text: 'Driving score of 100 and 98% satisfaction.', level: 4, bonus: 250, done: (t) => t.driving === 100 && t.carried > 0 && t.satisfaction >= 0.98 },
]

export const ACHIEVEMENTS: { id: string; name: string; text: string; done: (p: Progress, t: Trip) => boolean }[] = [
  { id: 'first', name: 'Unang biyahe', text: 'Finish your first career trip.', done: (p) => p.trips >= 1 },
  { id: 'both', name: 'Balikan', text: 'Drive a route both ways.', done: (p) => ROUTES.some((r) => ['A', 'B'].every((d) => p.directions.includes(`${r.id} ${d}`))) },
  { id: 'balagtas', name: 'Bagong ruta', text: 'Finish a Balagtas trip.', done: (_p, t) => t.route === 'balagtas-bayan' },
  { id: 'rosario', name: 'Byaheng Rosario', text: 'Finish a Rosario trip.', done: (_p, t) => t.route === 'rosario-batangas' },
  { id: 'lipa', name: 'Byaheng Lipa', text: 'Finish a Lipa trip.', done: (_p, t) => t.route === 'lipa-batangas' },
  { id: 'perfect', name: 'Walang gasgas', text: 'Finish with a driving score of 100.', done: (_p, t) => t.driving === 100 },
  { id: 'happy', name: 'Suki', text: 'Finish with 100% passenger satisfaction.', done: (_p, t) => t.carried >= 10 && t.satisfaction > 0.995 },
  { id: 'hundred', name: 'Isang daang pasahero', text: 'Carry 100 passengers.', done: (p) => p.carried >= 100 },
  { id: 'thousand', name: 'Unang libo', text: 'Earn ₱1,000 in your career.', done: (p) => p.earned >= 1000 },
  { id: 'ten', name: 'Beterano', text: 'Finish 10 career trips.', done: (p) => p.trips >= 10 },
  { id: 'operator', name: 'May sariling dyip', text: 'Become a Jeepney Operator.', done: (p) => levelAt(p.xp) === LEVELS.length - 1 },
]

export function tripXp(t: Trip) {
  const served = Math.min(1, t.carried / Math.max(1, t.expected))
  const points = 30 + t.driving * 0.6 + t.satisfaction * (t.carried ? 40 : 0) + served * 20 + Math.min(20, Math.max(0, t.takeHome) / 10)
  return Math.round(points * Math.max(1, t.km / 9))
}

export function applyTrip(p: Progress, t: Trip): { progress: Progress; outcome: Outcome } {
  const mission = MISSIONS.find((m) => m.id === p.mission)
  const done = !!mission?.done(t)
  const bonus = done ? mission!.bonus : 0
  const xp = tripXp(t)
  const progress: Progress = {
    ...p, xp: p.xp + xp, trips: p.trips + 1, carried: p.carried + t.carried, earned: p.earned + t.takeHome + bonus,
    drivingTotal: p.drivingTotal + t.driving, satisfactionTotal: p.satisfactionTotal + t.satisfaction, best: Math.max(p.best, t.driving),
    directions: [...new Set([...p.directions, `${t.route} ${t.direction}`])], history: [t, ...p.history].slice(0, 8),
  }
  const fresh = ACHIEVEMENTS.filter((a) => !p.achievements.includes(a.id) && a.done(progress, t))
  progress.achievements = [...p.achievements, ...fresh.map((a) => a.id)]
  const before = levelAt(p.xp), now = levelAt(progress.xp)
  const items = customUnlocks().filter((c) => c.level > before && c.level <= now).length
  const opened = ({ level }: { level: number }) => level > before && level <= now
  return {
    progress,
    outcome: {
      xp, bonus, mission: mission && { name: mission.name, done }, level: now > before ? LEVELS[now].name : undefined,
      unlocked: [...DESIGNS.filter(opened).map((d) => `${d.paint.name} jeepney`), ...ROUTES.filter(opened).map((x) => `${x.name} route`), ...MISSIONS.filter(opened).map((m) => `${m.name} mission`), ...(items ? [`${items} new garage items`] : [])],
      achievements: fresh.map((a) => a.name),
    },
  }
}

export const TEST_PASS = 75
export interface TestResult { passed: boolean; driving: number; carried: number; mistakes: Partial<Record<Mistake, number>> }

export function gradeTest(driving: number, carried: number, mistakes: TestResult['mistakes']): TestResult {
  return { passed: driving >= TEST_PASS && carried > 0, driving, carried, mistakes }
}

export function section(route: RouteDirection, from: string, to: string, lead: number): RouteDirection {
  const first = route.stops.find((s) => s.name === from)!, last = route.stops.find((s) => s.name === to)!
  const start = first.along - lead
  const pts: number[] = []
  let along = 0
  const cut = (a: number[], b: number[], t: number) => pts.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
  for (let i = 2; i < route.pts.length; i += 2) {
    const a = route.pts.slice(i - 2, i), b = route.pts.slice(i, i + 2)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (along <= start && along + l > start) cut(a, b, (start - along) / l)
    if (along + l > start && along + l < last.along) pts.push(...b)
    if (along < last.along && along + l >= last.along) cut(a, b, (last.along - along) / l)
    along += l
  }
  const stops = route.stops.filter((s) => s.along >= first.along && s.along <= last.along).map((s) => ({ ...s, along: s.along - start }))
  return { ...route, from, to, pts, length: last.along - start, stops }
}

export const QUIZ_PASS = 5
export const QUIZ: { ask: string; answers: string[]; right: number; why: string }[] = [
  { ask: 'The light turns red as you reach the junction. What do you do?', answers: ['Stop at the line', 'Sound the horn and go', 'Stop on the crossing'], right: 0, why: 'Always stop before the line on red.' },
  { ask: 'A passenger calls "Para po!" in the middle of a busy junction. What do you do?', answers: ['Stop right there', 'Stop at the next safe stop', 'Ignore the passenger'], right: 1, why: 'Let people off only where it is safe.' },
  { ask: 'All 12 seats are taken and more people want to ride. What do you do?', answers: ['Let them hang at the back', 'Squeeze them in', 'Leave them for the next jeepney'], right: 2, why: 'Overloading is dangerous.' },
  { ask: 'People are waiting to cross at a pedestrian crossing. What do you do?', answers: ['Stop and let them cross', 'Speed up to pass first', 'Drive around them'], right: 0, why: 'People on the crossing go first.' },
  { ask: 'A passenger is still stepping in. When can you drive off?', answers: ['At once, slowly', 'When everyone is seated', 'When the one behind you honks'], right: 1, why: 'Moving while people board can hurt them.' },
  { ask: 'It is raining hard and the road is wet. How do you drive?', answers: ['The same as always', 'Faster, to get home', 'Slower, with more space ahead'], right: 2, why: 'Wet roads need a longer distance to stop.' },
]
