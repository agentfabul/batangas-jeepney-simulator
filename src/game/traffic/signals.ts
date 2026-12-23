import { type Junction, type Link, type Place, RANK, type RoadNetwork } from './network.ts'

export type Light = 'green' | 'yellow' | 'red'
export interface Approach { link: Link; stop: Place; pole: Place; group: 0 | 1; offset: number }

const SAME_CROSSING = 45
const REACH = 26
const GREEN = 15, YELLOW = 3, ALL_RED = 1.5
const HALF = GREEN + YELLOW + ALL_RED

export class Signals {
  time = 0
  readonly approaches: Approach[] = []
  private readonly byLink = new Map<Link, Approach>()

  constructor(network: RoadNetwork, points: number[]) {
    const groups: { x: number; z: number }[][] = []
    for (let i = 0; i < points.length; i += 2) {
      const p = { x: points[i], z: points[i + 1] }
      const home = groups.find((g) => g.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < SAME_CROSSING))
      if (home) home.push(p)
      else groups.push([p])
    }
    const junctions = [...network.nodes.values()].filter((n) => n.degree > 2)
    groups.forEach((group, index) => {
      const x = group.reduce((a, p) => a + p.x, 0) / group.length, z = group.reduce((a, p) => a + p.z, 0) / group.length
      const far = (n: Junction) => Math.hypot(n.x - x, n.z - z)
      const centre = junctions.reduce((a, b) => (far(b) < far(a) ? b : a))
      const nodes = new Set(junctions.filter((n) => Math.hypot(n.x - centre.x, n.z - centre.z) < REACH))
      const links = [...nodes].flatMap((n) => n.in).filter((l) => !nodes.has(l.from))
      const main = links.reduce((a, b) => (RANK[b.c] > RANK[a.c] ? b : a))
      const heading = main.lane.at(main.lane.length).heading
      for (const link of links) {
        const stop = link.lane.at(link.lane.length)
        const mid = link.centre.at(link.centre.nearest(stop.x, stop.z).s), out = link.w / 2 + 0.7
        const pole = { x: mid.x + Math.cos(stop.heading) * out, z: mid.z + Math.sin(stop.heading) * out, heading: stop.heading }
        const approach: Approach = { link, stop, pole, group: Math.abs(Math.cos(stop.heading - heading)) > 0.7 ? 0 : 1, offset: index * 7 }
        this.approaches.push(approach)
        this.byLink.set(link, approach)
      }
    })
  }

  light(a: Approach): Light {
    const t = (this.time + a.offset + a.group * HALF) % (HALF * 2)
    return t < GREEN ? 'green' : t < GREEN + YELLOW ? 'yellow' : 'red'
  }

  at(link: Link): Light | undefined {
    const a = this.byLink.get(link)
    return a && this.light(a)
  }
}
