import type { Pt } from '../../types/map.ts'
import { closestOnSegment } from './geometry.ts'

export interface GraphWay { id: number; nodes: number[]; pts: Pt[]; oneway: boolean }

interface Edge { from: number; to: number; len: number; way: number }

const OTHER_ROAD_COST = 6

export class RoadGraph {
  private edges: Edge[] = []
  private out = new Map<number, number[]>()
  private at = new Map<number, Pt>()

  constructor(ways: GraphWay[]) {
    for (const w of ways) {
      for (let i = 0; i < w.nodes.length; i++) this.at.set(w.nodes[i], w.pts[i])
      for (let i = 1; i < w.nodes.length; i++) {
        this.add(w.nodes[i - 1], w.nodes[i], w.id)
        if (!w.oneway) this.add(w.nodes[i], w.nodes[i - 1], w.id)
      }
    }
  }

  private add(from: number, to: number, way: number) {
    const a = this.at.get(from)!, b = this.at.get(to)!
    const list = this.out.get(from) ?? []
    list.push(this.edges.length)
    this.out.set(from, list)
    this.edges.push({ from, to, way, len: Math.hypot(a[0] - b[0], a[1] - b[1]) })
  }

  private snap(p: Pt, preferred: Set<number>): number {
    let best = Infinity, node = -1
    for (const e of this.edges) {
      if (preferred.size && !preferred.has(e.way)) continue
      const a = this.at.get(e.from)!, b = this.at.get(e.to)!
      const c = closestOnSegment(p[0], p[1], a[0], a[1], b[0], b[1])
      if (c.d < best) { best = c.d; node = c.t < 0.5 ? e.from : e.to }
    }
    if (node < 0) throw new Error('No road to snap to')
    return node
  }

  route(via: Pt[], preferred: Set<number>): { pts: Pt[]; filledMetres: number } {
    const nodes = via.map((p) => this.snap(p, preferred))
    const path: number[] = []
    for (let i = 1; i < nodes.length; i++) {
      if (nodes[i] === nodes[i - 1]) continue
      path.push(...this.leg(nodes[i - 1], nodes[i], path.at(-1), preferred))
    }
    const pts: Pt[] = [this.at.get(nodes[0])!]
    let filledMetres = 0
    for (const i of path) {
      pts.push(this.at.get(this.edges[i].to)!)
      if (!preferred.has(this.edges[i].way)) filledMetres += this.edges[i].len
    }
    return { pts, filledMetres }
  }

  private leg(from: number, to: number, arrivedBy: number | undefined, preferred: Set<number>): number[] {
    const cost = new Map<number, number>()
    const prev = new Map<number, number>()
    const heap: [number, number][] = []
    const push = (item: [number, number]) => {
      let i = heap.push(item) - 1
      while (i > 0) {
        const p = (i - 1) >> 1
        if (heap[p][0] <= heap[i][0]) break
        ;[heap[p], heap[i]] = [heap[i], heap[p]]
        i = p
      }
    }
    const pop = () => {
      const top = heap[0], last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        for (let i = 0; ;) {
          let m = i
          for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c
          if (m === i) break
          ;[heap[m], heap[i]] = [heap[i], heap[m]]
          i = m
        }
      }
      return top
    }
    const expand = (node: number, by: number | undefined, base: number) => {
      for (const i of this.out.get(node) ?? []) {
        const e = this.edges[i]
        if (by !== undefined && e.to === this.edges[by].from) continue
        const c = base + e.len * (preferred.has(e.way) ? 1 : OTHER_ROAD_COST)
        if (c >= (cost.get(i) ?? Infinity)) continue
        cost.set(i, c)
        if (by === undefined || by === arrivedBy) prev.delete(i)
        else prev.set(i, by)
        push([c, i])
      }
    }
    expand(from, arrivedBy, 0)
    while (heap.length) {
      const [c, i] = pop()
      if (c > cost.get(i)!) continue
      if (this.edges[i].to === to) {
        const path = [i]
        while (prev.has(path[0])) path.unshift(prev.get(path[0])!)
        return path
      }
      expand(this.edges[i].to, i, c)
    }
    throw new Error(`No legal road path between nodes ${from} and ${to}`)
  }
}
