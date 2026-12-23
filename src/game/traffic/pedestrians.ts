import type { VehicleState } from '../vehicles/driving.ts'
import { type Link, type Place, RANK, type RoadNetwork } from './network.ts'

export interface Walker extends Place {
  id: number; seed: number; link: Link; dir: 1 | -1; s: number; off: number; side: 1 | -1
  crossing: number | undefined; waited: number; walking: boolean; dodge: number
}
export interface Mover { x: number; z: number; heading: number; speed: number }

const WALK = 1.25
const DODGE = 4
const KERB = 0.8
const SPAWN = [45, 130]
const FORGET = 150
const PATIENCE = 2.5

export class Pedestrians {
  list: Walker[] = []
  private readonly network: RoadNetwork
  private readonly paths = new Map<string, [number, number][]>()
  private readonly crossings: Map<Link, number[]>
  private readonly random: () => number
  private count = 0
  private nearby: Link[] = []
  private refresh = 0

  constructor(network: RoadNetwork, random: () => number) {
    this.random = random
    this.network = network
    this.crossings = network.crossings
  }

  path(link: Link, side: 1 | -1, s: number) {
    const key = `${link.id} ${side}`
    let runs = this.paths.get(key)
    if (!runs) {
      runs = []
      const { from, to, centre, w } = link
      const others = this.network.links.filter((l) => l !== link && !(l.from === to && l.to === from) && Math.hypot(l.from.x - from.x, l.from.z - from.z) < l.centre.length + centre.length + 20)
      for (let at = 3; at < centre.length - 3; at += 2) {
        const p = centre.at(at), off = side * (w / 2 + KERB)
        const x = p.x + Math.cos(p.heading) * off, z = p.z + Math.sin(p.heading) * off
        if (others.some((l) => l.centre.nearest(x, z).d < l.w / 2 + KERB)) continue
        const last = runs.at(-1)
        if (last?.[1] === at - 2) last[1] = at
        else runs.push([at, at])
      }
      this.paths.set(key, runs)
    }
    return runs.find(([a, b]) => s >= a - 0.1 && s <= b + 0.1)
  }

  private spawn(x: number, z: number, near: number) {
    const link = this.nearby[Math.floor(this.random() * this.nearby.length)]
    if (!link || (RANK[link.c] < 3 && this.random() < 0.5)) return
    const s = this.random() * link.centre.length
    const p = link.centre.at(s), d = Math.hypot(p.x - x, p.z - z)
    if (d < near || d > SPAWN[1]) return
    const side = this.random() < 0.5 ? 1 : -1
    if (!this.path(link, side, s)) return
    this.list.push({ ...p, id: this.count++, seed: this.random(), link, dir: this.random() < 0.5 ? 1 : -1, s, side, off: side * (link.w / 2 + KERB), crossing: undefined, waited: 0, walking: true, dodge: 0 })
  }

  update(player: VehicleState, movers: Mover[], wanted: number, dt: number, near = SPAWN[0]) {
    if ((this.refresh -= dt) <= 0) {
      this.refresh = 1
      this.nearby = this.network.around(player.x, player.z).filter(({ centre: { pts, length } }) => length > 40 && Math.hypot(pts[0] - player.x, pts[1] - player.z) < 260)
    }
    this.list = this.list.filter((p) => Math.hypot(p.x - player.x, p.z - player.z) < FORGET)
    if (this.list.length < wanted) this.spawn(player.x, player.z, near)
    for (const p of this.list) this.walk(p, player, movers, dt)
  }

  private walk(p: Walker, player: VehicleState, movers: Mover[], dt: number) {
    const { link } = p
    const kerb = link.w / 2 + KERB
    p.walking = true
    if (p.crossing === undefined) {
      const before = p.s
      p.s += p.dir * WALK * dt
      const [first, last] = this.path(link, p.side, before) ?? [before, before]
      if (p.s < first || p.s > last) p.dir = p.s < first ? 1 : -1
      const mark = this.crossings.get(link)?.find((c) => this.path(link, -p.side as 1 | -1, c) && (before - c) * (p.s - c) <= 0 && before !== p.s)
      if (mark !== undefined && this.random() < 0.6) Object.assign(p, { crossing: mark, waited: 0, side: -p.side })
    } else if (Math.abs(p.off - p.side * kerb) < 0.05) p.crossing = undefined
    else if (Math.abs(p.off) > kerb - 0.1 && !this.safe(p, movers)) {
      p.waited += dt
      p.walking = false
    } else p.off += Math.sign(p.side * kerb - p.off) * WALK * 1.15 * dt

    const at = link.centre.at(p.s)
    const away = this.fleeing(p, player)
    p.dodge += Math.max(-DODGE * dt, Math.min(DODGE * dt, away - p.dodge))
    if (away) p.walking = true
    const out = p.off + p.dodge
    p.x = at.x + Math.cos(at.heading) * out
    p.z = at.z + Math.sin(at.heading) * out
    p.heading = p.crossing === undefined ? at.heading + (p.dir < 0 ? Math.PI : 0) : at.heading + (p.side > 0 ? Math.PI / 2 : -Math.PI / 2)
  }

  private fleeing(p: Walker, v: VehicleState) {
    const dx = p.x - v.x, dz = p.z - v.z, dir = Math.sign(v.speed) || 1
    const ahead = (dx * Math.sin(v.heading) - dz * Math.cos(v.heading)) * dir, side = dx * Math.cos(v.heading) + dz * Math.sin(v.heading)
    if (Math.abs(v.speed) < 1.5 || ahead < 0 || ahead > 4 + Math.abs(v.speed) * 0.9 || Math.abs(side) > 1.9) return 0
    const facing = Math.cos(p.link.centre.at(p.s).heading - v.heading) > 0 ? 1 : -1
    return (side >= 0 ? 2.6 : -2.6) * facing
  }

  private safe(p: Walker, movers: Mover[]) {
    const { x, z } = p.link.centre.at(p.s)
    const seconds = Math.max(4.5, p.link.w / (WALK * 1.15))
    return movers.every((m) => {
      const dx = x - m.x, dz = z - m.z
      const ahead = dx * Math.sin(m.heading) - dz * Math.cos(m.heading), side = Math.abs(dx * Math.cos(m.heading) + dz * Math.sin(m.heading))
      return side > p.link.w / 2 + 1 || ahead < -4 || (Math.abs(m.speed) < 0.6 ? ahead > 2.5 : ahead > 4 + m.speed * seconds)
    })
  }

  *asking() {
    for (const p of this.list) if (p.crossing !== undefined && !p.walking && p.waited > PATIENCE) yield p
  }
}
