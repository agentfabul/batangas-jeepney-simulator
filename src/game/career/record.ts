import type { RoadClass } from '../../types/map.ts'

export type Mistake = 'crash' | 'people' | 'light' | 'bump' | 'harsh' | 'missed' | 'moved' | 'route' | 'speeding'

export const MISTAKES: Record<Mistake, { points: number; label: string }> = {
  people: { points: 15, label: 'Too close to people' },
  crash: { points: 12, label: 'Hit another vehicle' },
  light: { points: 10, label: 'Ran a red light' },
  missed: { points: 6, label: 'Missed a passenger stop' },
  bump: { points: 5, label: 'Hit a building or post' },
  moved: { points: 5, label: 'Moved while people were boarding' },
  route: { points: 4, label: 'Left the route' },
  harsh: { points: 3, label: 'Harsh braking with passengers' },
  speeding: { points: 3, label: 'Too fast' },
}

const MAIN_ROADS: RoadClass[] = ['trunk', 'primary', 'secondary', 'tertiary']
const MAIN_LIMIT = 60, SIDE_LIMIT = 40, ALLOWANCE = 5
const SPEEDING_SECONDS = 3
const QUIET_SECONDS = 3

export const limitFor = (road: RoadClass) => (MAIN_ROADS.includes(road) ? MAIN_LIMIT : SIDE_LIMIT)

export class DrivingRecord {
  readonly counts: Partial<Record<Mistake, number>> = {}
  notice = ''
  limit = MAIN_LIMIT
  private readonly quiet = new Map<Mistake, number>()
  private noticeLeft = 0
  private fast = 0
  private lost = false

  add = (kind: Mistake) => {
    if ((this.quiet.get(kind) ?? 0) > 0) return
    this.quiet.set(kind, QUIET_SECONDS)
    this.counts[kind] = (this.counts[kind] ?? 0) + 1
    this.notice = `${MISTAKES[kind].label}. Driving −${MISTAKES[kind].points}`
    this.noticeLeft = QUIET_SECONDS
  }

  get score() {
    return Math.max(0, 100 - Object.entries(this.counts).reduce((sum, [kind, n]) => sum + MISTAKES[kind as Mistake].points * n, 0))
  }

  tooFast(speed: number) {
    return Math.abs(speed) * 3.6 > this.limit + ALLOWANCE
  }

  watch(speed: number, offRoute: boolean, dt: number) {
    for (const [kind, left] of this.quiet) this.quiet.set(kind, left - dt)
    this.noticeLeft -= dt
    if (this.noticeLeft <= 0) this.notice = ''
    if (offRoute && !this.lost) this.add('route')
    this.lost = offRoute
    this.fast = this.tooFast(speed) ? this.fast + dt : 0
    if (this.fast > SPEEDING_SECONDS) {
      this.add('speeding')
      this.fast = 0
    }
  }
}
