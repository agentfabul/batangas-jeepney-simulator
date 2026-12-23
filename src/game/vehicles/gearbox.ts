import { ENGINES } from './engines.ts'

const GEAR_TOP = [4.5, 8.5, 13, 18, 26]
const PULL = [3.6, 3.2, 2.7, 2.1, 1.6]
const LOW_PULL = [1, 0.55, 0.2, 0.12, 0.08]
export const TOP_RPM = 2600
export const IDLE = 650
const SHIFT_SECONDS = 0.35
const NOTICE_SECONDS = 2.5
const STALL_SECONDS = 1.2
const COASTING = 0.7

const toward = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step)

export const gearName = (gear: number) => (gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear))

export class Gearbox {
  manual = false
  engine = ENGINES[0]
  gear = 1
  rpm = IDLE
  load = 0
  stalled = false
  refused = 0
  private speed = 0
  private shifting = 0
  private labouring = 0
  private warning = ''
  private warned = 0

  get notice() {
    return this.stalled ? 'Engine stalled. Shift to 1st or neutral to restart.' : this.warned > 0 ? this.warning : ''
  }

  private get top() {
    return this.topOf(Math.max(1, Math.abs(this.gear)))
  }

  private topOf(gear: number) {
    return GEAR_TOP[gear - 1] * this.engine.top
  }

  reset() {
    Object.assign(this, { gear: 1, speed: 0, stalled: false, labouring: 0, warned: 0 })
  }

  shift(to: number) {
    if (!this.manual || to === this.gear || to < -1 || to > GEAR_TOP.length) return
    const wrongWay = to < 0 ? this.speed > 0.6 : to > 0 && this.speed < -0.6
    if (wrongWay || (to > 0 && this.speed > this.topOf(to) * 1.15)) {
      this.warning = wrongWay ? `Stop first, then shift to ${to < 0 ? 'reverse' : 'a forward gear'}.` : `Too fast for gear ${to}. Slow down first.`
      this.warned = NOTICE_SECONDS
      this.refused++
      return
    }
    this.gear = to
    this.shifting = SHIFT_SECONDS
    this.warned = this.labouring = 0
    if (to <= 2) this.stalled = false
  }

  step(speed: number, pulling: boolean, dt: number) {
    this.speed = speed
    this.shifting -= dt
    this.warned -= dt
    const moving = Math.abs(speed)
    if (!this.manual) {
      const before = this.gear = Math.max(1, this.gear)
      this.stalled = false
      if (moving > this.top * 0.94 && before < GEAR_TOP.length) this.gear++
      else if (before > 1 && moving < this.topOf(before - 1) * 0.65) this.gear--
      if (this.gear !== before) this.shifting = SHIFT_SECONDS
    } else {
      this.labouring = this.gear > 2 && pulling && moving < this.top * 0.2 ? this.labouring + dt : 0
      if (this.labouring > STALL_SECONDS) this.stalled = true
    }
    const free = this.manual && (this.gear === 0 || this.shifting > 0)
    const target = this.stalled ? 0 : free ? (pulling ? 2200 : IDLE) : Math.max(pulling ? 1100 : IDLE, (moving / this.top) * TOP_RPM)
    this.rpm += (target - this.rpm) * (1 - Math.exp(-7 * dt))
    const load = this.stalled ? 0 : this.shifting > 0 ? 0.15 : pulling ? 1 : 0.35
    this.load += (load - this.load) * (1 - Math.exp(-12 * dt))
  }

  drive(speed: number, pedal: boolean, dt: number) {
    if (this.gear === 0 || this.shifting > 0 || this.stalled) return toward(speed, 0, COASTING * dt)
    const { top } = this, way = this.gear < 0 ? -1 : 1, i = Math.abs(this.gear) - 1
    const revs = Math.abs(speed) / top
    if (revs >= 1) return toward(speed, pedal ? way * top : 0, 3 * dt)
    if (!pedal) return toward(speed, 0, (COASTING + 1.4 * revs) * dt)
    const clutch = Math.max(LOW_PULL[i], Math.min(1, revs / 0.3))
    const torque = 1.05 - 0.7 * revs ** 3
    return toward(speed, way * top, Math.max(0, PULL[i] * this.engine.pull * clutch * torque - (speed / 22) ** 2) * dt)
  }
}
