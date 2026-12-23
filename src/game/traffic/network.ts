import type { MapOverview, RoadClass } from '../../types/map.ts'
import { closestOnSegment } from '../maps/geometry.ts'

export interface Place { x: number; z: number; heading: number }
export interface Junction { x: number; z: number; degree: number; out: Link[]; in: Link[] }
export interface Turn { id: number; from: Link; to: Link; node: Junction; line: Line; angle: number }

export const RANK: Record<RoadClass, number> = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, minor: 1, service: 0, foot: 0 }

const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export class Line {
  readonly pts: number[]
  readonly along: number[] = [0]
  constructor(pts: number[]) {
    this.pts = pts
    for (let i = 2; i < pts.length; i += 2) this.along.push(this.along.at(-1)! + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]))
  }

  get length() {
    return this.along.at(-1)!
  }

  at(s: number): Place {
    const { pts, along } = this
    let i = 1
    while (i < along.length - 1 && along[i] < s) i++
    const ax = pts[i * 2 - 2], az = pts[i * 2 - 1], bx = pts[i * 2], bz = pts[i * 2 + 1]
    const t = (s - along[i - 1]) / (along[i] - along[i - 1] || 1)
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, heading: Math.atan2(bx - ax, az - bz) }
  }

  nearest(x: number, z: number) {
    const { pts, along } = this
    let best = { d: Infinity, s: 0 }
    for (let i = 2; i < pts.length; i += 2) {
      const c = closestOnSegment(x, z, pts[i - 2], pts[i - 1], pts[i], pts[i + 1])
      if (c.d < best.d) best = { d: c.d, s: along[i / 2 - 1] + c.t * (along[i / 2] - along[i / 2 - 1]) }
    }
    return best
  }

  slice(from: number, to: number) {
    const a = this.at(from), b = this.at(to)
    const pts = [a.x, a.z]
    this.along.forEach((s, i) => { if (s > from + 0.2 && s < to - 0.2) pts.push(this.pts[i * 2], this.pts[i * 2 + 1]) })
    return new Line([...pts, b.x, b.z])
  }

  beside(offset: number) {
    const { pts } = this
    const out: number[] = []
    for (let i = 0; i < pts.length; i += 2) {
      const a = Math.max(0, i - 2), b = Math.min(pts.length - 2, i + 2)
      const before = Math.atan2(pts[i] - pts[a], pts[a + 1] - pts[i + 1]), after = Math.atan2(pts[b] - pts[i], pts[i + 1] - pts[b + 1])
      const first = i === 0 ? after : before, bend = i === 0 || b === i ? 0 : turnBetween(before, after)
      const heading = first + bend / 2, reach = offset / Math.max(0.6, Math.cos(bend / 2))
      out.push(pts[i] + Math.cos(heading) * reach, pts[i + 1] + Math.sin(heading) * reach)
    }
    return new Line(out)
  }
}

export interface Link {
  id: number; c: RoadClass; w: number; oneway: boolean; name?: string
  from: Junction; to: Junction; centre: Line; lane: Line
}

const LIST_AFTER = 150, LIST_REACH = 420

export class RoadNetwork {
  readonly links: Link[] = []
  readonly nodes = new Map<string, Junction>()
  readonly crossings = new Map<Link, number[]>()
  private readonly turns = new Map<Link, Turn[]>()
  private readonly clashes = new Map<number, boolean>()
  private turnCount = 0

  private middle = { x: Infinity, z: Infinity }
  private close: Link[] = []

  around(x: number, z: number) {
    if (Math.hypot(x - this.middle.x, z - this.middle.z) > LIST_AFTER) {
      this.middle = { x, z }
      this.close = this.links.filter(({ from, to, centre }) => Math.hypot((from.x + to.x) / 2 - x, (from.z + to.z) / 2 - z) < LIST_REACH + centre.length / 2)
    }
    return this.close
  }

  constructor(map: MapOverview) {
    const roads = map.roads.filter((r) => r.c !== 'foot' && r.c !== 'service')
    const key = (p: number[], i: number) => `${p[i]},${p[i + 1]}`
    for (const { p } of roads) {
      for (let i = 0; i < p.length; i += 2) {
        const k = key(p, i)
        const node = this.nodes.get(k) ?? { x: p[i], z: p[i + 1], degree: 0, out: [], in: [] }
        node.degree += i === 0 || i === p.length - 2 ? 1 : 2
        this.nodes.set(k, node)
      }
    }
    for (const r of roads) {
      const { p } = r
      let start = 0
      for (let i = 2; i < p.length; i += 2) {
        if (i < p.length - 2 && this.nodes.get(key(p, i))!.degree < 3) continue
        const pts = p.slice(start, i + 2)
        const from = this.nodes.get(key(p, start))!, to = this.nodes.get(key(p, i))!
        start = i
        this.add(r, from, to, pts)
        if (!r.o) this.add(r, to, from, pts.flatMap((_, k) => (k % 2 ? [] : [pts[pts.length - 2 - k], pts[pts.length - 1 - k]])))
      }
    }
    for (const link of this.links) {
      const { length } = link.centre
      const offset = link.oneway ? (link.w > 7 ? link.w / 4 : 0) : link.w > 12 ? link.w * 0.375 : link.w / 4
      const trim = (node: Junction) => {
        if (node.degree < 3) return 2
        const others = [...node.in, ...node.out].filter((l) => l.name !== link.name || l.c !== link.c)
        const least = Math.max(...others.map((l) => l.w), 5) / 2 + 2.5
        for (let back = least; back < least + 10 && back < length; back++) {
          const p = link.centre.at(node === link.from ? back : length - back)
          const x = p.x + Math.cos(p.heading) * offset, z = p.z + Math.sin(p.heading) * offset
          if (others.every((l) => l.centre.nearest(x, z).d > l.w / 2 + 1)) return back
        }
        return least
      }
      const room = Math.max(length * 0.7, length - 1), junctionFirst = link.from.degree > 2, junctionLast = link.to.degree > 2
      const most = (here: boolean, there: boolean) => here && !there ? room - Math.min(2, length * 0.1) : there && !here ? length * 0.1 : length * 0.35
      const first = Math.min(trim(link.from), most(junctionFirst, junctionLast)), last = Math.min(trim(link.to), most(junctionLast, junctionFirst))
      link.lane = link.centre.slice(first, length - last).beside(offset)

      const marks: number[] = []
      for (let i = 0; i < map.crossings.length; i += 2) {
        const [x, z] = [map.crossings[i], map.crossings[i + 1]]
        if (Math.hypot(x - link.from.x, z - link.from.z) > length + 1) continue
        const { d, s } = link.centre.nearest(x, z)
        if (d < 1 && s > 6 && s < length - 6) marks.push(s)
      }
      if (marks.length) this.crossings.set(link, marks)
    }
  }

  private add(r: { c: RoadClass; w: number; o: 0 | 1; n?: string }, from: Junction, to: Junction, pts: number[]) {
    const centre = new Line(pts)
    if (centre.length < 0.5) return
    const link: Link = { id: this.links.length, c: r.c, w: r.w, oneway: !!r.o, name: r.n, from, to, centre, lane: centre }
    this.links.push(link)
    from.out.push(link)
    to.in.push(link)
  }

  turnsFrom(link: Link) {
    let turns = this.turns.get(link)
    if (!turns) {
      const a = link.lane.at(link.lane.length)
      turns = link.to.out.filter((to) => !(to.to === link.from && to.c === link.c && to.name === link.name)).map((to) => {
        const b = to.lane.at(0)
        const k = Math.hypot(b.x - a.x, b.z - a.z) * 0.45
        const c = [a.x + Math.sin(a.heading) * k, a.z - Math.cos(a.heading) * k, b.x - Math.sin(b.heading) * k, b.z + Math.cos(b.heading) * k]
        const pts: number[] = []
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, u = 1 - t
          const mix = (p: number, q: number, r: number, s: number) => u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s
          pts.push(mix(a.x, c[0], c[2], b.x), mix(a.z, c[1], c[3], b.z))
        }
        return { id: this.turnCount++, from: link, to, node: link.to, line: new Line(pts), angle: turnBetween(a.heading, b.heading) }
      })
      this.turns.set(link, turns)
    }
    return turns
  }

  clash(a: Turn, b: Turn) {
    if (a.from === b.from || Math.hypot(a.node.x - b.node.x, a.node.z - b.node.z) > 16) return false
    if (a.to === b.to) return true
    const key = Math.min(a.id, b.id) * 100000 + Math.max(a.id, b.id)
    let hit = this.clashes.get(key)
    if (hit === undefined) {
      hit = false
      for (let i = 0; i < a.line.pts.length && !hit; i += 2)
        for (let k = 0; k < b.line.pts.length && !hit; k += 2) hit = Math.hypot(a.line.pts[i] - b.line.pts[k], a.line.pts[i + 1] - b.line.pts[k + 1]) < 2.6
      this.clashes.set(key, hit)
    }
    return hit
  }
}
