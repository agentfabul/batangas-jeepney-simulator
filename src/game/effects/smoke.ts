import type { DriveInput, VehicleState } from '../vehicles/driving.ts'

export type PuffKind = 'exhaust' | 'soot' | 'tire' | 'dust'

const LOOK: Record<PuffKind, { color: [number, number, number]; alpha: number; life: number; from: number; to: number; rise: number }> = {
  exhaust: { color: [0.74, 0.75, 0.77], alpha: 0.34, life: 1.3, from: 0.22, to: 1.1, rise: 0.55 },
  soot: { color: [0.23, 0.23, 0.25], alpha: 0.4, life: 1.7, from: 0.25, to: 1.9, rise: 0.8 },
  tire: { color: [0.93, 0.93, 0.94], alpha: 0.48, life: 1.1, from: 0.4, to: 1.9, rise: 0.5 },
  dust: { color: [0.71, 0.6, 0.43], alpha: 0.42, life: 1.4, from: 0.45, to: 2.2, rise: 0.35 },
}
const EXHAUST = [[-0.78, 0.4, 3.15]]
const REAR_TIRES = [[-0.88, 0.25, 1.75], [0.88, 0.25, 1.75]]

export function smokeRates(s: VehicleState, input: DriveInput, offRoad: boolean): Record<PuffKind, number> {
  const speed = Math.abs(s.speed)
  const pulling = !s.braking && (input.forward || input.back)
  return {
    exhaust: pulling ? 0 : 6,
    soot: pulling ? 24 - Math.min(speed, 15) : 0,
    tire: s.braking && speed > 5 ? 36 : 0,
    dust: offRoad && speed > 2 ? Math.min(30, speed * 4) : 0,
  }
}

export class SmokePool {
  readonly position: Float32Array
  readonly color: Float32Array
  readonly shape: Float32Array
  private readonly velocity: Float32Array
  private readonly age: Float32Array
  private readonly kind: PuffKind[]
  private readonly owed: Record<PuffKind, number> = { exhaust: 0, soot: 0, tire: 0, dust: 0 }
  private readonly count: number
  private next = 0

  constructor(count: number) {
    this.count = count
    this.position = new Float32Array(count * 3)
    this.velocity = new Float32Array(count * 3)
    this.color = new Float32Array(count * 4)
    this.shape = new Float32Array(count * 2)
    this.age = new Float32Array(count).fill(Infinity)
    this.kind = Array(count).fill('exhaust')
  }

  get alive() {
    return this.age.filter((a) => a < Infinity).length
  }

  emit(rates: Record<PuffKind, number>, s: VehicleState, dt: number) {
    for (const kind of Object.keys(rates) as PuffKind[]) {
      this.owed[kind] += rates[kind] * dt
      while (this.owed[kind] >= 1) {
        this.owed[kind] -= 1
        const spots = kind === 'tire' || kind === 'dust' ? REAR_TIRES : EXHAUST
        this.puff(kind, spots[this.next % spots.length], s)
      }
    }
  }

  private puff(kind: PuffKind, [side, y, back]: number[], s: VehicleState) {
    const i = this.next
    this.next = (i + 1) % this.count
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading)
    const drift = s.speed * 0.6 - (kind === 'exhaust' || kind === 'soot' ? 1 : 0)
    const loose = () => (Math.random() - 0.5) * 1.1
    this.position.set([s.x + cos * side - sin * back, y, s.z + sin * side + cos * back], i * 3)
    this.velocity.set([sin * drift + loose(), LOOK[kind].rise * (0.7 + Math.random() * 0.6), -cos * drift + loose()], i * 3)
    this.shape[i * 2 + 1] = Math.random() * Math.PI * 2
    this.kind[i] = kind
    this.age[i] = 0
  }

  update(dt: number) {
    const slow = Math.exp(-1.6 * dt)
    for (let i = 0; i < this.count; i++) {
      if (this.age[i] === Infinity) continue
      const { color, alpha, life, from, to } = LOOK[this.kind[i]]
      this.age[i] += dt
      const t = this.age[i] / life
      if (t >= 1) {
        this.age[i] = Infinity
        this.color[i * 4 + 3] = 0
        continue
      }
      for (let k = i * 3; k < i * 3 + 3; k++) this.position[k] += this.velocity[k] * dt
      this.velocity[i * 3] *= slow
      this.velocity[i * 3 + 2] *= slow
      this.shape[i * 2] = from + (to - from) * Math.sqrt(t)
      this.color.set([...color, alpha * Math.min(1, t * 8) * (1 - t)], i * 4)
    }
  }
}
