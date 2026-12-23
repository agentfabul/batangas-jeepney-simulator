import type { Mistake } from '../career/record.ts'
import type { MapOverview } from '../../types/map.ts'
import type { VehicleState } from '../vehicles/driving.ts'
import { type Line, type Link, type Place, RANK, RoadNetwork, type Turn } from './network.ts'
import { type Mover, Pedestrians } from './pedestrians.ts'
import { Signals } from './signals.ts'

export type Kind = 'car' | 'jeepney' | 'motorcycle' | 'tricycle' | 'bus' | 'truck'
export type Density = 'off' | 'light' | 'normal' | 'heavy'

export const SIZE: Record<Kind, { l: number; w: number; pace: number; pull: number }> = {
  car: { l: 4.3, w: 1.75, pace: 1, pull: 2.4 }, jeepney: { l: 6, w: 2.1, pace: 0.88, pull: 1.8 }, motorcycle: { l: 2, w: 0.8, pace: 1.05, pull: 3 },
  tricycle: { l: 2.6, w: 1.75, pace: 0.65, pull: 1.6 }, bus: { l: 10.5, w: 2.5, pace: 0.85, pull: 1.3 }, truck: { l: 7.2, w: 2.3, pace: 0.8, pull: 1.3 },
}
export const DENSITY: Record<Density, { vehicles: number; walkers: number }> = {
  off: { vehicles: 0, walkers: 0 }, light: { vehicles: 10, walkers: 6 }, normal: { vehicles: 18, walkers: 12 }, heavy: { vehicles: 28, walkers: 18 },
}
const MAIN_ROAD: [Kind, number][] = [['car', 34], ['jeepney', 20], ['motorcycle', 20], ['tricycle', 8], ['bus', 6], ['truck', 12]]
const SIDE_ROAD: [Kind, number][] = [['tricycle', 45], ['motorcycle', 35], ['car', 20]]
const PACE = [5, 6.5, 6.5, 9.5, 10.5, 11.5, 12.5]

const SPAWN_NEAR = 60, SPAWN_FAR = 190, FORGET = 235, IN_VIEW = 140
const LOOK_BUILT = 60
const BRAKE = 3, HARD_BRAKE = 7.5, CORNER_GRIP = 2.4
const HEADWAY = 2.2
const PATIENCE = { yield: 12, room: 18, all: 28 }
const PASS_AFTER = 3, PASS_CLEAR = 45, QUEUE_AHEAD = 20
const NOTICE_SECONDS = 3
const THINK = 0.1

interface Blob { x: number; z: number; r: number; heading: number; speed: number; owner?: Vehicle; player?: boolean; soft?: boolean }
interface Piece { line: Line; link?: Link; turn?: Turn }

export class Vehicle implements Place {
  x = 0
  z = 0
  heading = 0
  speed = 0
  allowed = 0
  shift = 0
  aside = 0
  braking = false
  waited = 0
  stunned = 0
  signal: -1 | 0 | 1 = 0
  holding: Turn[] = []
  next: { turn: Turn; gap: number } | undefined
  passing = false
  waiting = false
  path: Piece[]
  index = 0
  s: number
  readonly id: number
  readonly kind: Kind
  readonly tint: number
  readonly size: (typeof SIZE)[Kind]

  constructor(id: number, kind: Kind, tint: number, link: Link, s: number) {
    this.id = id
    this.kind = kind
    this.tint = tint
    this.size = SIZE[kind]
    this.path = [{ line: link.lane, link }]
    this.s = s
  }

  at(distance: number, shift = this.shift): Place {
    let i = this.index, s = this.s + distance
    while (s < 0 && i > 0) s += this.path[--i].line.length
    while (s > this.path[i].line.length && i < this.path.length - 1) s -= this.path[i++].line.length
    const p = this.path[i].line.at(s)
    return { x: p.x + Math.cos(p.heading) * shift, z: p.z + Math.sin(p.heading) * shift, heading: p.heading }
  }

  get ahead() {
    return this.path.slice(this.index).reduce((a, p) => a + p.line.length, -this.s)
  }

  place() {
    const reach = this.size.l * 0.32
    const a = this.at(-reach), b = this.at(reach)
    this.x = (a.x + b.x) / 2
    this.z = (a.z + b.z) / 2
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.2) this.heading = Math.atan2(b.x - a.x, a.z - b.z)
  }

  *blobs(): Generator<Blob> {
    const { l, w } = this.size
    const r = w / 2 + 0.05, reach = Math.max(0, l / 2 - r), n = Math.max(1, Math.ceil((reach * 2) / (r * 1.5)))
    for (let i = 0; i <= n; i++) {
      const d = reach - (i * reach * 2) / n
      yield { x: this.x + Math.sin(this.heading) * d, z: this.z - Math.cos(this.heading) * d, r, heading: this.heading, speed: this.speed, owner: this }
    }
  }
}

const pickFrom = <T>(list: [T, number][], random: () => number) => {
  let left = random() * list.reduce((a, [, w]) => a + w, 0)
  return list.find(([, w]) => (left -= w) <= 0)?.[0] ?? list[0][0]
}

export class Traffic {
  vehicles: Vehicle[] = []
  notice = ''
  prompt = ''
  density: Density = 'normal'
  onMistake: (kind: Mistake) => void = () => {}
  readonly signals: Signals
  readonly pedestrians: Pedestrians
  private readonly network: RoadNetwork
  private readonly random: () => number
  private nearby: [Link, number][] = []
  private refresh = 0
  private count = 0
  private noticeLeft = 0
  private think = 0
  private readonly lastGap = new Map<number, number>()

  constructor(map: MapOverview, network: RoadNetwork, random = Math.random) {
    this.network = network
    this.random = random
    this.signals = new Signals(network, map.signals)
    this.pedestrians = new Pedestrians(network, random)
  }

  private say(text: string) {
    this.notice = text
    this.noticeLeft = NOTICE_SECONDS
  }

  fill(player: VehicleState) {
    this.look(player)
    for (let i = 0; i < 400 && this.vehicles.length < DENSITY[this.density].vehicles; i++) this.spawn(player, 35, false)
    for (let i = 0; i < 200 && this.pedestrians.list.length < DENSITY[this.density].walkers; i++) this.pedestrians.update(player, [], DENSITY[this.density].walkers, 1 / 60, 10)
  }

  clear(x: number, z: number, radius = 14) {
    this.vehicles = this.vehicles.filter((v) => Math.hypot(v.x - x, v.z - z) > radius + v.size.l / 2)
  }

  private look(player: VehicleState) {
    const close = this.network.around(player.x, player.z).filter(({ lane, from, to }) => lane.length > 12
      && Math.hypot((from.x + to.x) / 2 - player.x, (from.z + to.z) / 2 - player.z) < SPAWN_FAR + lane.length / 2)
    this.nearby = close.map((l) => [l, Math.min(l.lane.length, SPAWN_FAR) * (RANK[l.c] < 3 ? 0.1 : RANK[l.c])])
  }

  private spawn(player: VehicleState, near: number, hidden: boolean) {
    if (!this.nearby.length) return
    const link = pickFrom(this.nearby, this.random)
    const kind = pickFrom(RANK[link.c] < 3 ? SIDE_ROAD : MAIN_ROAD, this.random)
    const { l } = SIZE[kind]
    if (link.lane.length < l + 4) return
    const s = link.lane.nearest(player.x, player.z).s + (this.random() * 2 - 1) * SPAWN_FAR
    if (s < l / 2 || s > link.lane.length - l / 2) return
    const p = link.lane.at(s), dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz)
    const inFront = dx * Math.sin(player.heading) - dz * Math.cos(player.heading) > 0
    if (d < near || d > SPAWN_FAR || (hidden && inFront && d < IN_VIEW)) return
    if (this.vehicles.some((v) => Math.hypot(v.x - p.x, v.z - p.z) < 12 + (l + v.size.l) / 2)) return
    const v = new Vehicle(this.count++, kind, this.random(), link, s)
    v.speed = PACE[RANK[link.c]] * 0.6
    v.place()
    this.extend(v)
    this.vehicles.push(v)
  }

  private extend(v: Vehicle) {
    while (v.ahead < LOOK_BUILT) {
      const options = this.network.turnsFrom(v.path.at(-1)!.link!).filter((t) => Math.abs(t.angle) < 2.4)
      const open = options.filter((t) => t.to.to.out.length > 1 || t.to.to.degree === 1 && t.to.lane.length > 150)
      const wide = (open.length ? open : options).filter((t) => RANK[t.to.c] >= 3)
      const big = v.kind !== 'tricycle' && v.kind !== 'motorcycle'
      const list = big && wide.length ? wide : open.length ? open : options
      if (!list.length) return
      const turn = pickFrom(list.map((t): [Turn, number] => [t, (RANK[t.to.c] + 1) * (1.15 + Math.cos(t.angle)) ** 2]), this.random)
      v.path.push({ line: turn.line, turn }, { line: turn.to.lane, link: turn.to })
    }
    while (v.index > 3) {
      v.path.shift()
      v.index--
    }
  }

  update(player: VehicleState, dt: number) {
    const wanted = DENSITY[this.density]
    this.signals.time += dt
    this.noticeLeft -= dt
    if (this.noticeLeft <= 0) this.notice = ''
    if ((this.refresh -= dt) <= 0) {
      this.refresh = 0.5
      this.look(player)
      this.vehicles = this.vehicles.filter((v) => {
        const d = Math.hypot(v.x - player.x, v.z - player.z)
        return d < FORGET && !(v.waited > 40 && d > 70)
      })
      if (this.vehicles.length > wanted.vehicles) this.vehicles = this.vehicles.filter((v, i) => i < wanted.vehicles || Math.hypot(v.x - player.x, v.z - player.z) < SPAWN_NEAR)
      for (let i = 0; i < 20 && this.vehicles.length < wanted.vehicles; i++) this.spawn(player, SPAWN_NEAR, true)
    }

    const driver: Mover = player
    this.pedestrians.update(player, [driver, ...this.vehicles], wanted.walkers, dt)
    if ((this.think -= dt) <= 0) {
      this.think = THINK
      this.plan(player)
    }
    for (const v of this.vehicles) this.move(v, dt)
    this.vehicles = this.vehicles.filter((v) => v.ahead > 0.3)
    this.watchLights(player)
  }

  private plan(player: VehicleState) {
    const blobs: Blob[] = this.vehicles.flatMap((v) => [...v.blobs()])
    for (const [d, r] of [[2, 1.1], [0, 1.1], [-1.9, 1.1], [-3.2, 0.8]])
      blobs.push({ x: player.x + Math.sin(player.heading) * d, z: player.z - Math.cos(player.heading) * d, r, heading: player.heading, speed: player.speed, player: true })
    for (const p of this.pedestrians.list) blobs.push({ x: p.x, z: p.z, r: 0.3, heading: p.heading, speed: 0 })
    for (const p of this.pedestrians.asking()) {
      const at = p.link.centre.at(p.s)
      blobs.push({ x: at.x, z: at.z, r: p.link.w / 2, heading: at.heading, speed: 0, soft: true })
    }
    for (const v of this.vehicles) this.drive(v, player, blobs)
  }

  private gap(v: Vehicle, blobs: Blob[], look: number, shift = v.shift, from = v.size.l / 2) {
    const half = v.size.w / 2 + 0.12
    const close = blobs.filter((b) => b.owner !== v && Math.hypot(b.x - v.x, b.z - v.z) < look + 6)
    if (!close.length) return
    const leaving = new Set<Blob>()
    for (let d = from; d < look; d += 0.8) {
      const p = v.at(d, shift)
      for (const b of close) {
        if (leaving.has(b) || Math.hypot(b.x - p.x, b.z - p.z) > b.r + half) continue
        const along = Math.cos(b.heading - p.heading)
        if (b.owner && along < -0.5) continue
        if (b.owner && v.waited > 6 && b.owner.waited > 6 && Math.abs(along) < 0.8 && v.id < b.owner.id) continue
        const free = d - v.size.l / 2
        if (b.soft && free < Math.max(0.5, (v.speed * v.speed) / (2 * BRAKE))) {
          leaving.add(b)
          continue
        }
        return { free, speed: Math.max(0, b.speed * along), blob: b }
      }
    }
  }

  private may(v: Vehicle, turn: Turn, player: VehicleState, front: number) {
    const light = turn.from && this.signals.at(turn.from)
    if (light === 'red' || (light === 'yellow' && front > (v.speed * v.speed) / (2 * BRAKE + 2))) return false
    if (turn.node.degree < 3) return true
    const dx = turn.node.x - player.x, dz = turn.node.z - player.z
    const toward = dx * Math.sin(player.heading) - dz * Math.cos(player.heading)
    const crossing = Math.cos(player.heading - turn.line.at(0).heading) < 0.85 || turn.from.centre.nearest(player.x, player.z).d > turn.from.w / 2
    if (crossing && player.speed > 1.5 && toward > 0 && Math.abs(dx * Math.cos(player.heading) + dz * Math.sin(player.heading)) < 8 && toward / player.speed < 3.5) return false
    if (v.waited < PATIENCE.all && this.vehicles.some((o) => o !== v && o.holding.some((t) => this.network.clash(t, turn)))) return false
    if (v.waited < PATIENCE.room && this.vehicles.some((o) => o !== v && o.speed < 1 && o.path[o.index].link === turn.to && o.s - o.size.l / 2 < v.size.l + 1.5)) return false
    if (v.waited > PATIENCE.yield) return true
    const claim = (t: Turn) => (light ? 0 : RANK[t.from.c] * 3) + Math.cos(t.angle)
    for (const o of this.vehicles) {
      if (o === v || !o.next || o.speed < 1 || !this.network.clash(o.next.turn, turn)) continue
      if (light && this.signals.at(o.next.turn.from) !== 'green') continue
      if (claim(o.next.turn) > claim(turn) + 0.3 && o.next.gap / o.speed < 3) return false
    }
    return true
  }

  private drive(v: Vehicle, player: VehicleState, blobs: Blob[]) {
    const half = v.size.l / 2
    this.extend(v)
    const { link, turn: turning } = v.path[v.index]
    let allowed = PACE[RANK[(link ?? turning!.to).c]] * v.size.pace * (0.92 + v.tint * 0.16)
    const limit = (speed: number, free: number) => { allowed = Math.min(allowed, Math.sqrt(speed * speed + 2 * BRAKE * Math.max(0, free))) }

    let heading = v.at(0, 0).heading
    for (let d = 5; d <= 25; d += 5) {
      const next = v.at(d, 0).heading
      const bend = Math.abs(Math.atan2(Math.sin(next - heading), Math.cos(next - heading)))
      if (bend > 0.06) limit(Math.max(2.4, Math.sqrt((CORNER_GRIP * 5) / bend)), d - 5)
      heading = next
    }

    const stopping = (v.speed * v.speed) / (2 * BRAKE) + 5
    let start = -v.s
    v.next = undefined
    v.signal = turning && Math.abs(turning.angle) > 0.5 && turning.node.degree > 2 ? (Math.sign(turning.angle) as 1 | -1) : 0
    v.path.forEach(({ line }, i) => {
      if (i < v.index) start -= line.length
    })
    const held: Turn[] = []
    let blocked = false
    for (const { line, turn } of v.path) {
      if (turn) {
        const front = start - half
        if (start + line.length > -half) {
          if (v.holding.includes(turn) || front < -0.6) held.push(turn)
          else if (!blocked) {
            v.next ??= { turn, gap: front }
            if (!v.signal && front < 28 && Math.abs(turn.angle) > 0.5 && turn.node.degree > 2) v.signal = Math.sign(turn.angle) as 1 | -1
            if (front < stopping && this.may(v, turn, player, front)) held.push(turn)
            else {
              limit(0, front - 0.6)
              if (front < 0.8) allowed = 0
              blocked = true
            }
          }
        }
      }
      start += line.length
    }
    v.holding = held

    const near = this.gap(v, blobs, half + stopping + 6 + v.speed * 0.6)
    if (near) {
      limit(near.speed, near.free - HEADWAY - near.speed * 0.5)
      if (near.free < 1) allowed = near.speed * 0.5
    }
    this.pass(v, near, blobs, blocked)
    v.allowed = allowed
    v.waiting = v.speed < 0.3 && !(v.next && blocked && this.signals.at(v.next.turn.from) === 'red')
  }

  private move(v: Vehicle, dt: number) {
    v.stunned -= dt
    const allowed = v.stunned > 0 ? 0 : v.allowed
    const step = Math.min(1.6, 0.35 + v.speed * 0.35) * dt
    if (v.passing && Math.abs(v.shift - v.aside) > 0.4 && v.speed < 1.5) v.speed = 1.5
    v.shift += Math.max(-step, Math.min(step, v.aside - v.shift))
    const before = v.speed
    v.speed = allowed < v.speed ? Math.max(allowed, v.speed - HARD_BRAKE * dt) : Math.min(allowed, v.speed + v.size.pull * dt)
    v.braking = v.speed < before - 0.6 * dt || (v.speed < 0.3 && allowed < 0.5)
    v.waited = v.waiting && v.speed < 0.3 ? v.waited + dt : v.speed > 1 ? 0 : v.waited
    v.s += v.speed * dt
    while (v.s > v.path[v.index].line.length && v.index < v.path.length - 1) v.s -= v.path[v.index++].line.length
    v.place()
  }

  private pass(v: Vehicle, near: ReturnType<Traffic['gap']>, blobs: Blob[], blocked: boolean) {
    const { link } = v.path[v.index]
    const room = link && link.w >= 7.4 && link.lane.length - v.s > PASS_CLEAR
    const parked = near?.blob.player && Math.abs(near.blob.speed) < 0.3 && !this.gap(v, blobs.filter((b) => !b.player), v.size.l / 2 + near.free + QUEUE_AHEAD)
    const aside = -(link?.w === 7.5 || link?.w === 8 || link?.w === 8.5 ? link.w / 2 : 3.4)
    if (!v.passing && room && !blocked && parked && v.waited > PASS_AFTER) v.passing = this.open(v, blobs, aside)
    else if (v.passing && !(this.gap(v, blobs, v.size.l / 2 + 7, 0, -v.size.l / 2 - 1)) ) v.passing = false
    v.aside = v.passing ? aside : 0
  }

  private open(v: Vehicle, blobs: Blob[], shift: number) {
    for (let d = -6; d < PASS_CLEAR; d += 1.2) {
      const p = v.at(d, shift)
      for (const b of blobs) {
        const reach = b.r + v.size.w / 2 + 0.2 + (Math.cos(b.heading - p.heading) < -0.5 ? Math.abs(b.speed) * 3 : 0)
        if (b.owner !== v && Math.hypot(b.x - p.x, b.z - p.z) < reach) return false
      }
    }
    return true
  }

  hit(s: VehicleState) {
    for (const d of [2, 0, -1.9]) {
      const fx = Math.sin(s.heading), fz = -Math.cos(s.heading)
      for (const v of this.vehicles) {
        if (Math.hypot(v.x - s.x, v.z - s.z) > 12) continue
        for (const b of v.blobs()) {
          const dx = s.x + fx * d - b.x, dz = s.z + fz * d - b.z, l = Math.hypot(dx, dz) || 0.01
          const overlap = 1.1 + b.r - l
          if (overlap <= 0) continue
          const nx = dx / l, nz = dz / l
          s.x += nx * overlap
          s.z += nz * overlap
          const along = nx * fx + nz * fz
          const closing = s.speed * along - v.speed * (nx * Math.sin(v.heading) - nz * Math.cos(v.heading))
          if (closing >= 0) continue
          if (closing < -1.5) {
            this.say('Ingat! You hit another vehicle.')
            if (Math.abs(s.speed) > 1.5) this.onMistake('crash')
          }
          s.speed -= closing * along
          if (closing < -1) v.stunned = 1.5
        }
      }
      for (const p of this.pedestrians.list) {
        const dx = p.x - (s.x + fx * d), dz = p.z - (s.z + fz * d), l = Math.hypot(dx, dz) || 0.01
        if (l > 1.45) continue
        if (Math.abs(s.speed) > 2) {
          this.say('Careful! Watch out for people.')
          this.onMistake('people')
        }
        s.speed = Math.max(-1.5, Math.min(1.5, s.speed))
        const at = p.link.centre.at(p.s), side = ((dx * Math.cos(at.heading) + dz * Math.sin(at.heading)) / l) * (1.45 - l)
        p.dodge += side || 0.1
        p.x += (dx / l) * (1.45 - l)
        p.z += (dz / l) * (1.45 - l)
      }
    }
  }

  private watchLights(player: VehicleState) {
    this.prompt = ''
    this.signals.approaches.forEach((a, i) => {
      const dx = player.x + Math.sin(player.heading) * 2.5 - a.stop.x, dz = player.z - Math.cos(player.heading) * 2.5 - a.stop.z
      const sin = Math.sin(a.stop.heading), cos = Math.cos(a.stop.heading)
      const along = dx * sin - dz * cos, side = Math.abs(dx * cos + dz * sin)
      const before = this.lastGap.get(i)
      if (along < 0 && along > -40 && side < a.link.w / 2 + 1 && Math.cos(player.heading - a.stop.heading) > 0.9 && this.signals.light(a) === 'red') this.prompt = 'Red light. Stop at the line.'
      const lined = Math.abs(along) < 6 && side < a.link.w / 2 + 1 && Math.cos(player.heading - a.stop.heading) > 0.7
      if (!lined) return void this.lastGap.delete(i)
      if (before !== undefined && before < 0 && along >= 0 && player.speed > 1 && this.signals.light(a) === 'red') {
        this.say('You ran a red light.')
        this.onMistake('light')
      }
      this.lastGap.set(i, along)
    })
  }
}
