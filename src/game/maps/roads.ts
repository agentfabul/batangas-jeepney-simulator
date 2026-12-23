import type { MapOverview, OverviewRoad } from '../../types/map.ts'
import { closestOnSegment } from './geometry.ts'

const CELL = 100
const FARTHEST = 80
const cellKey = (cx: number, cz: number) => cx * 100000 + cz

type Cells = Map<number, [OverviewRoad, number][]>
const indexes = new WeakMap<MapOverview, Cells>()

function cellsOf(map: MapOverview) {
  const known = indexes.get(map)
  if (known) return known
  const cells: Cells = new Map()
  for (const road of map.roads) {
    if (road.c === 'foot') continue
    const p = road.p
    for (let i = 2; i < p.length; i += 2)
      for (let cx = Math.floor(Math.min(p[i - 2], p[i]) / CELL); cx <= Math.floor(Math.max(p[i - 2], p[i]) / CELL); cx++)
        for (let cz = Math.floor(Math.min(p[i - 1], p[i + 1]) / CELL); cz <= Math.floor(Math.max(p[i - 1], p[i + 1]) / CELL); cz++) {
          const list = cells.get(cellKey(cx, cz))
          if (list) list.push([road, i])
          else cells.set(cellKey(cx, cz), [[road, i]])
        }
  }
  indexes.set(map, cells)
  return cells
}

export function nearestRoad(map: MapOverview, x: number, z: number, along?: number) {
  const cells = cellsOf(map)
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
  let best: { d: number; x: number; z: number; heading: number; road: OverviewRoad } | undefined
  for (let ring = 0; ring <= FARTHEST && (!best || best.d > (ring - 1) * CELL); ring++)
    for (let i = -ring; i <= ring; i++)
      for (let k = -ring; k <= ring; k += Math.abs(i) === ring ? 1 : ring * 2)
        for (const [road, at] of cells.get(cellKey(cx + i, cz + k)) ?? []) {
          const p = road.p
          const c = closestOnSegment(x, z, p[at - 2], p[at - 1], p[at], p[at + 1])
          if (best && c.d >= best.d) continue
          const heading = Math.atan2(p[at] - p[at - 2], -(p[at + 1] - p[at - 1]))
          if (along === undefined || Math.abs(Math.cos(heading - along)) > 0.8) best = { d: c.d, x: c.x, z: c.z, heading, road }
        }
  return best!
}

export function laneOffset(road: OverviewRoad) {
  if (road.o) return road.w > 7 ? road.w / 4 : 0
  return road.w > 12 ? road.w * 0.375 : road.w / 4
}
