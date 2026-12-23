import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { isKnownBrand } from '../src/game/environment/brands.ts'
import { closestOnSegment, pointInPolygon, polygonArea, seededRandom } from '../src/game/maps/geometry.ts'
import { RoadGraph, type GraphWay } from '../src/game/maps/graph.ts'
import { ORIGIN, project } from '../src/game/maps/projection.ts'
import type {
  BuildingKind, ChunkBuilding, ChunkSign, MapChunk, MapOverview, OverviewRoad, Pt, RoadClass, RouteData, RouteStop,
} from '../src/types/map.ts'

interface OsmElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  nodes?: number[]
  geometry?: { lat: number; lon: number }[]
  tags?: Record<string, string>
  members?: { type: string; ref: number; role: string }[]
}
interface RouteConfig {
  id: string; code: string; note: string; osmRelation?: number; roadRefs?: string[]
  directions: { id: 'A' | 'B'; from: string; to: string; stops: number[]; osmRelation?: number; extraWays?: number[] }[]
}

const CHUNK = 250
const CORRIDOR = 380
const root = new URL('..', import.meta.url)
const read = (f: string): OsmElement[] => JSON.parse(readFileSync(new URL(`data/osm-raw/${f}`, root), 'utf8')).elements
const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100

const [cityMinX, cityMinZ] = project(13.803, 121.046)
const [cityMaxX, cityMaxZ] = project(13.744, 121.079)

const CLASS: Record<string, RoadClass> = {
  trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary',
  unclassified: 'minor', residential: 'minor', living_street: 'minor', service: 'service', pedestrian: 'foot',
}
const TWO_WAY_WIDTH: Record<RoadClass, number> = { trunk: 9, primary: 8.5, secondary: 8, tertiary: 7.5, minor: 5.6, service: 4, foot: 3 }
const MAJOR = new Set<RoadClass>(['trunk', 'primary', 'secondary', 'tertiary'])

interface Road { id: number; cls: RoadClass; width: number; lanes: number; oneway: boolean; name?: string; refs: string[]; nodes: number[]; pts: Pt[] }

const roadElements = read('roads.json')
const wholeRoads: Road[] = []
for (const e of roadElements) {
  if (e.type !== 'way' || !e.geometry || !e.nodes) continue
  const t = e.tags!
  const cls = CLASS[t.highway.replace('_link', '')]
  const reversed = t.oneway === '-1'
  const oneway = t.oneway === 'yes' || reversed || t.junction === 'roundabout' || t.junction === 'circular'
  const lanes = Number.parseInt(t.lanes ?? '') || (oneway ? (MAJOR.has(cls) ? 2 : 1) : MAJOR.has(cls) ? 2 : 1)
  const width = MAJOR.has(cls) ? Math.max(lanes * 3.4 + 0.6, oneway ? 5 : TWO_WAY_WIDTH[cls]) : TWO_WAY_WIDTH[cls]
  const pts = e.geometry.map((g) => project(g.lat, g.lon))
  wholeRoads.push({
    id: e.id, cls, width: r1(width), lanes, oneway, name: t.name, refs: (t.ref ?? '').split(';'),
    nodes: reversed ? [...e.nodes].reverse() : e.nodes, pts: reversed ? pts.reverse() : pts,
  })
}

const routeElements = read('routes.json')
const stopNodes = new Map(routeElements.filter((e) => e.type === 'node').map((e) => [e.id, e]))
const graphWays: GraphWay[] = wholeRoads.filter((r) => r.cls !== 'foot')
const graph = new RoadGraph(graphWays)

const routes: RouteData[] = readdirSync(new URL('data/routes/', root)).filter((f) => f.endsWith('.json')).map((file) => {
  const cfg: RouteConfig = JSON.parse(readFileSync(new URL(`data/routes/${file}`, root), 'utf8'))
  const mapped = (id?: number) => {
    if (!id) return wholeRoads.filter((r) => r.refs.some((ref) => cfg.roadRefs!.includes(ref))).map((r) => r.id)
    const relation = routeElements.find((e) => e.type === 'relation' && e.id === id)
    if (!relation) throw new Error(`Relation ${id} is not in the extract`)
    return relation.members!.filter((m) => m.type === 'way').map((m) => m.ref)
  }
  return {
    id: cfg.id, code: cfg.code, note: cfg.note, osmRelation: cfg.osmRelation,
    directions: cfg.directions.map((dir) => {
      const via = dir.stops.map((id): Pt => {
        const n = stopNodes.get(id)
        if (!n) throw new Error(`Stop ${id} is not in the extract`)
        return project(n.lat!, n.lon!)
      })
      const { pts, filledMetres } = graph.route(via, new Set([...mapped(dir.osmRelation ?? cfg.osmRelation), ...(dir.extraWays ?? [])]))
      const along = [0]
      for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
      let from = 0
      const stops = dir.stops.map((id, n): RouteStop => {
        let best = { d: Infinity, along: 0, x: 0, z: 0 }
        for (let i = 1; i < pts.length; i++) {
          if (along[i] < from) continue
          if (best.d < 30 && along[i - 1] > best.along + 150) break
          const c = closestOnSegment(via[n][0], via[n][1], pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])
          const a = along[i - 1] + c.t * (along[i] - along[i - 1])
          if (a >= from && c.d < best.d - 0.01) best = { d: c.d, along: a, x: c.x, z: c.z }
        }
        if (best.d > 45) throw new Error(`Stop ${id} is ${best.d.toFixed(0)} m from route ${cfg.id} ${dir.id}`)
        from = best.along + 1
        return { name: (stopNodes.get(id)!.tags?.name ?? 'Unnamed stop').replace(/ PUV Stop.*| \((SB|NB|pa-).*\)/, ''), along: r1(best.along), x: r1(best.x), z: r1(best.z) }
      })
      return { id: dir.id, from: dir.from, to: dir.to, pts: pts.flat().map(r1), length: r1(along.at(-1)!), stops, filledMetres: r1(filledMetres) }
    }),
  }
})

const known = new Set<string>()
const keyAt = (x: number, z: number) => `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`
for (let x = cityMinX + 1; x < cityMaxX; x += CHUNK / 2) for (let z = cityMinZ + 1; z < cityMaxZ; z += CHUNK / 2) known.add(keyAt(x, z))
for (const { pts } of routes.flatMap((r) => r.directions))
  for (let i = 2; i < pts.length; i += 2) {
    const steps = Math.ceil(Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]) / 50)
    for (let s = 1; s <= steps; s++) {
      const x = pts[i - 2] + ((pts[i] - pts[i - 2]) * s) / steps, z = pts[i - 1] + ((pts[i + 1] - pts[i - 1]) * s) / steps
      for (let ox = -CORRIDOR; ox <= CORRIDOR; ox += CORRIDOR / 2) for (let oz = -CORRIDOR; oz <= CORRIDOR; oz += CORRIDOR / 2) known.add(keyAt(x + ox, z + oz))
    }
  }
const inBounds = (x: number, z: number) => known.has(keyAt(x, z))
const corners = [...known].map((k) => k.split('_').map((n) => Number(n) * CHUNK))
const bounds = {
  minX: Math.min(...corners.map((c) => c[0])), maxX: Math.max(...corners.map((c) => c[0])) + CHUNK,
  minZ: Math.min(...corners.map((c) => c[1])), maxZ: Math.max(...corners.map((c) => c[1])) + CHUNK,
}

const roads = wholeRoads.flatMap((road) => {
  const parts: Road[] = []
  let start = -1
  for (let i = 1; i <= road.pts.length; i++) {
    const inside = i < road.pts.length && inBounds((road.pts[i - 1][0] + road.pts[i][0]) / 2, (road.pts[i - 1][1] + road.pts[i][1]) / 2)
    if (inside && start < 0) start = i - 1
    if (inside || start < 0) continue
    parts.push({ ...road, nodes: road.nodes.slice(start, i), pts: road.pts.slice(start, i) })
    start = -1
  }
  return parts
})

const degree = new Map<number, number>()
for (const r of roads) {
  if (r.cls === 'foot') continue
  r.nodes.forEach((n, i) => degree.set(n, (degree.get(n) ?? 0) + (i === 0 || i === r.nodes.length - 1 ? 1 : 2)))
}

interface Seg { road: Road; i: number; ax: number; az: number; bx: number; bz: number }
const CELL = 40
const segGrid = new Map<string, Seg[]>()
for (const road of roads) {
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i]
    const seg = { road, i, ax, az, bx, bz }
    for (let cx = Math.floor(Math.min(ax, bx) / CELL); cx <= Math.floor(Math.max(ax, bx) / CELL); cx++)
      for (let cz = Math.floor(Math.min(az, bz) / CELL); cz <= Math.floor(Math.max(az, bz) / CELL); cz++) {
        const k = `${cx}_${cz}`
        const list = segGrid.get(k)
        if (list) list.push(seg)
        else segGrid.set(k, [seg])
      }
  }
}
function segsNear(x: number, z: number, radius: number): Set<Seg> {
  const found = new Set<Seg>()
  for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++)
    for (let cz = Math.floor((z - radius) / CELL); cz <= Math.floor((z + radius) / CELL); cz++)
      for (const s of segGrid.get(`${cx}_${cz}`) ?? []) found.add(s)
  return found
}
function roadClearance(x: number, z: number, radius = 30, skip?: Road): number {
  let best = radius
  for (const s of segsNear(x, z, radius)) {
    if (s.road === skip) continue
    best = Math.min(best, closestOnSegment(x, z, s.ax, s.az, s.bx, s.bz).d - s.road.width / 2)
  }
  return best
}

const chunks = new Map<string, MapChunk>()
function chunkAt(x: number, z: number): MapChunk | undefined {
  const k = keyAt(x, z)
  if (!known.has(k)) return undefined
  let c = chunks.get(k)
  if (!c) {
    c = { g: [0, 0, 0, 0], roads: [], dashes: [], buildings: [], areas: [], trees: [], poles: [], lamps: [], crossings: [], signs: [] }
    chunks.set(k, c)
  }
  return c
}
for (const [x, z] of corners) chunkAt(x + 1, z + 1)

function mitres(pts: Pt[]): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const n = (u: Pt, v: Pt): Pt => {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1
      return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]
    }
    const n1 = i > 0 ? n(a, p) : n(p, b), n2 = i < pts.length - 1 ? n(p, b) : n1
    const mx = n1[0] + n2[0], mz = n1[1] + n2[1]
    const k = 2 / Math.max(0.5, mx * mx + mz * mz)
    return [mx * k, mz * k]
  })
}

for (const road of roads) {
  const m = mitres(road.pts)
  let piece: number[] = [], home: MapChunk | undefined
  const flush = () => { if (home && piece.length >= 8) home.roads.push({ c: road.cls, w: road.width, p: piece }); piece = [] }
  const add = (i: number) => piece.push(r2(road.pts[i][0]), r2(road.pts[i][1]), r2(m[i][0]), r2(m[i][1]))
  for (let i = 1; i < road.pts.length; i++) {
    const c = chunkAt((road.pts[i - 1][0] + road.pts[i][0]) / 2, (road.pts[i - 1][1] + road.pts[i][1]) / 2)
    if (c !== home) { flush(); home = c }
    if (!piece.length) add(i - 1)
    add(i)
  }
  flush()
}

function* walk(road: Road, step: number, start = step / 2) {
  let next = start, along = 0
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i]
    const l = Math.hypot(bx - ax, bz - az)
    while (next <= along + l && l > 0) {
      const t = (next - along) / l
      yield { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / l, dz: (bz - az) / l }
      next += step
    }
    along += l
  }
}

const junctions: { x: number; z: number; r: number }[] = []
for (const road of roads) {
  if (road.cls === 'foot' || road.cls === 'service') continue
  road.nodes.forEach((n, i) => { if ((degree.get(n) ?? 0) > 2) junctions.push({ x: road.pts[i][0], z: road.pts[i][1], r: road.width / 2 + 2 }) })
}
const junctionGrid = new Map<string, typeof junctions>()
for (const j of junctions) {
  const k = `${Math.floor(j.x / CELL)}_${Math.floor(j.z / CELL)}`
  junctionGrid.set(k, [...(junctionGrid.get(k) ?? []), j])
}
function nearJunction(x: number, z: number, extra = 0): boolean {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++)
    for (const j of junctionGrid.get(`${cx + i}_${cz + k}`) ?? []) if (Math.hypot(j.x - x, j.z - z) < j.r + extra) return true
  return false
}

for (const road of roads) {
  if (!MAJOR.has(road.cls)) continue
  const laneW = road.width / road.lanes
  const offsets: [number, 0 | 1][] = []
  for (let i = 1; i < road.lanes; i++) {
    const centre = !road.oneway && i === road.lanes / 2
    offsets.push([(i - road.lanes / 2) * laneW, centre && road.lanes >= 4 ? 1 : 0])
  }
  for (const p of walk(road, 7.5)) {
    if (nearJunction(p.x, p.z)) continue
    for (const [o, yellow] of offsets) {
      const x = p.x - p.dz * o, z = p.z + p.dx * o
      const half = yellow ? 3.75 : 1.5
      chunkAt(x, z)?.dashes.push(r2(x - p.dx * half), r2(z - p.dz * half), r2(x + p.dx * half), r2(z + p.dz * half), yellow)
    }
  }
}

function nearestRoad(x: number, z: number, radius: number, ok: (r: Road) => boolean = () => true) {
  let best: { d: number; seg: Seg; x: number; z: number } | undefined
  for (const s of segsNear(x, z, radius)) {
    if (!ok(s.road)) continue
    const c = closestOnSegment(x, z, s.ax, s.az, s.bx, s.bz)
    if (c.d <= radius && (!best || c.d < best.d)) best = { d: c.d, seg: s, x: c.x, z: c.z }
  }
  return best
}

const signals: number[] = [], crossings: number[] = []
for (const e of roadElements) {
  if (e.type !== 'node') continue
  const [x, z] = project(e.lat!, e.lon!)
  const near = nearestRoad(x, z, 12, (r) => r.cls !== 'foot' && r.cls !== 'service')
  if (!near) continue
  const { ax, az, bx, bz, road } = near.seg
  const a = Math.atan2(bx - ax, -(bz - az))
  if (e.tags?.highway === 'crossing') {
    chunkAt(x, z)?.crossings.push(r1(near.x), r1(near.z), r2(a), road.width)
    crossings.push(r1(near.x), r1(near.z))
  } else if (inBounds(x, z)) signals.push(r1(near.x), r1(near.z))
}

const siteElements = read('buildings.json')
const flat = (g: { lat: number; lon: number }[]) => g.flatMap((q) => project(q.lat, q.lon))

function cleanRing(p: number[]): number[] {
  const n = p.length
  const open = Math.hypot(p[0] - p[n - 2], p[1] - p[n - 1]) < 0.05 ? p.slice(0, -2) : [...p]
  if (polygonArea(open) < 0) {
    const rev: number[] = []
    for (let i = open.length - 2; i >= 0; i -= 2) rev.push(open[i], open[i + 1])
    return rev
  }
  return open
}
function centre(p: number[]): Pt {
  let x = 0, z = 0
  for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1] }
  return [x / (p.length / 2), z / (p.length / 2)]
}

const siteKind = (t: Record<string, string>): { k: BuildingKind; sign?: ChunkSign['t'] } | undefined => {
  switch (t.amenity) {
    case 'school': case 'university': case 'college': case 'kindergarten': return { k: 'school', sign: 'school' }
    case 'place_of_worship': return { k: 'church', sign: 'church' }
    case 'townhall': return { k: 'civic', sign: 'civic' }
    case 'marketplace': return { k: 'market', sign: 'market' }
    case 'hospital': case 'clinic': return { k: 'civic', sign: 'hospital' }
    case 'bus_station': return { k: 'canopy', sign: 'terminal' }
    case 'fuel': return { k: 'canopy', sign: 'brand' }
  }
  return undefined
}
const sites = siteElements.flatMap((e) => {
  const kind = e.tags && !e.tags.building && e.geometry && e.geometry.length > 3 ? siteKind(e.tags) : undefined
  return kind ? [{ p: cleanRing(flat(e.geometry!)), ...kind }] : []
})

function roadOverlap(p: number[], c: Pt, reach: number) {
  let worst = 0, px = 0, pz = 0
  for (const s of segsNear(c[0], c[1], reach + 14)) {
    if (s.road.cls === 'foot') continue
    const need = s.road.width / 2 + (s.road.cls === 'service' ? 0.1 : 0.6)
    let d = Infinity, qx = 0, qz = 0, q = { x: 0, z: 0 }
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const v = closestOnSegment(p[i], p[i + 1], s.ax, s.az, s.bx, s.bz)
      if (v.d < d) { d = v.d; qx = p[i]; qz = p[i + 1]; q = v }
      for (const [ex, ez] of [[s.ax, s.az], [s.bx, s.bz]]) {
        const w = closestOnSegment(ex, ez, p[j], p[j + 1], p[i], p[i + 1])
        if (w.d < d) { d = w.d; qx = w.x; qz = w.z; q = { x: ex, z: ez } }
      }
      const den = (p[i] - p[j]) * (s.bz - s.az) - (p[i + 1] - p[j + 1]) * (s.bx - s.ax)
      if (den !== 0) {
        const t = ((s.ax - p[j]) * (s.bz - s.az) - (s.az - p[j + 1]) * (s.bx - s.ax)) / den
        const u = ((s.ax - p[j]) * (p[i + 1] - p[j + 1]) - (s.az - p[j + 1]) * (p[i] - p[j])) / den
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { crosses: true, worst: 99, px: 0, pz: 0 }
      }
    }
    if (need - d > worst) {
      worst = need - d
      const l = Math.hypot(qx - q.x, qz - q.z) || 1
      px = (qx - q.x) / l; pz = (qz - q.z) / l
    }
  }
  return { crosses: false, worst, px, pz }
}

interface Placed { id: number; b: ChunkBuilding; c: Pt; area: number }
const placed: Placed[] = []
const counts = { buildings: 0, moved: 0, shrunk: 0, dropped: 0 }
const buildingGrid = new Map<string, number[][]>()
const builtUp = new Map<string, number>()
let seed = 1
for (const e of siteElements) {
  const t = e.tags
  if (!t?.building || !e.geometry || e.geometry.length < 4) continue
  let p = cleanRing(flat(e.geometry))
  let c = centre(p)
  if (!inBounds(c[0], c[1])) continue
  const area = Math.abs(polygonArea(p))
  if (area < 8) continue
  const site = siteKind(t) ?? sites.find((s) => pointInPolygon(c[0], c[1], s.p))
  const isRoof = t.building === 'roof' || site?.k === 'canopy'

  if (!isRoof) {
    const reach = Math.max(...Array.from({ length: p.length / 2 }, (_, i) => Math.hypot(p[i * 2] - c[0], p[i * 2 + 1] - c[1])))
    let o = roadOverlap(p, c, reach), moved = false, shrunk = false
    for (let i = 0; i < 6 && o.worst > 0 && !o.crosses; i++) {
      if (i < 3) { p = p.map((v, k) => v + (k % 2 ? o.pz : o.px) * (o.worst + 0.05)); moved = true }
      else { p = p.map((v, k) => c[k % 2] + (v - c[k % 2]) * 0.82); shrunk = true }
      c = centre(p)
      o = roadOverlap(p, c, reach)
    }
    if (o.worst > 0) { counts.dropped++; continue }
    if (shrunk) counts.shrunk++
    else if (moved) counts.moved++
  }

  const rnd = seededRandom(seed++)
  const s = rnd()
  const near = nearestRoad(c[0], c[1], 45, (r) => r.cls !== 'foot')
  const gap = near ? near.d - near.seg.road.width / 2 - Math.sqrt(area) / 2 : 99
  const onMajor = !!near && MAJOR.has(near.seg.road.cls) && gap < 9
  let k: BuildingKind
  if (isRoof) k = 'canopy'
  else if (site) k = site.k
  else if (/church|chapel|cathedral/.test(t.building)) k = 'church'
  else if (/school|university|college/.test(t.building)) k = 'school'
  else if (/hospital|public|civic|government/.test(t.building)) k = 'civic'
  else if (/warehouse|industrial|storage_tank/.test(t.building)) k = 'warehouse'
  else if (/house|residential|terrace/.test(t.building)) k = onMajor && s < 0.3 ? 'shop' : 'house'
  else if (/commercial|retail|office|hotel|apartments/.test(t.building) || t.shop || t.amenity) k = area > 500 ? 'block' : 'shop'
  else if (area > 700) k = onMajor || s < 0.5 ? 'block' : 'warehouse'
  else if (onMajor) k = s < 0.8 ? 'shop' : 'house'
  else k = near && gap < 5 && s < 0.12 ? 'shop' : 'house'

  const tagged = Number.parseInt(t['building:levels'] ?? '')
  const q = rnd()
  const guess = { house: q < 0.6 ? 1 : 2, shop: q < 0.3 ? 1 : q < 0.8 ? 2 : 3, block: q < 0.4 ? 2 : q < 0.8 ? 3 : 4, school: q < 0.3 ? 1 : q < 0.7 ? 2 : 3, church: 2, civic: q < 0.5 ? 1 : 2, market: 2, warehouse: 2, canopy: 1, mall: 3 }[k]
  const l = Math.min(tagged || (area < 30 ? 1 : guess), 14)

  let f = -1
  if (near) {
    let best = Infinity
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      const len = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1])
      if (len < 2) continue
      const d = Math.hypot((p[i] + p[j]) / 2 - near.x, (p[i + 1] + p[j + 1]) / 2 - near.z)
      if (d < best) { best = d; f = i / 2 }
    }
  }
  const building: ChunkBuilding = { p: p.map(r1), k, l, f, s: r2(s) }
  chunkAt(c[0], c[1])?.buildings.push(building)
  placed.push({ id: e.id, b: building, c, area })
  counts.buildings++
  const cellKeys = new Set<string>()
  for (let i = 0; i < p.length; i += 2) cellKeys.add(`${Math.floor(p[i] / CELL)}_${Math.floor(p[i + 1] / CELL)}`)
  cellKeys.add(`${Math.floor(c[0] / CELL)}_${Math.floor(c[1] / CELL)}`)
  for (const key of cellKeys) buildingGrid.set(key, [...(buildingGrid.get(key) ?? []), p])
  const cornerKey = `${Math.round(c[0] / CHUNK)}_${Math.round(c[1] / CHUNK)}`
  builtUp.set(cornerKey, (builtUp.get(cornerKey) ?? 0) + Math.min(area, 1500))
}

function buildingClearance(x: number, z: number, max: number): number {
  let best = max
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++)
    for (const p of buildingGrid.get(`${cx + i}_${cz + k}`) ?? []) {
      if (pointInPolygon(x, z, p)) return -1
      for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2)
        best = Math.min(best, closestOnSegment(x, z, p[b], p[b + 1], p[a], p[a + 1]).d)
    }
  return best
}

function areaKind(t: Record<string, string>): MapChunk['areas'][number]['k'] | undefined {
  if (t.natural === 'water') return 'water'
  if (t.leisure === 'pitch') return 'pitch'
  if (t.leisure || t.landuse === 'grass' || t.landuse === 'meadow') return 'park'
  if (t.landuse === 'farmland') return 'field'
  if (t.landuse === 'cemetery') return 'cemetery'
  if (t.amenity) return 'paved'
  return undefined
}
interface Place { id: number; name: string; at: Pt; ring?: number[]; mall: boolean; anchor: boolean }
const places: Place[] = read('places.json').flatMap((e) => {
  const t = e.tags!
  if (!t.name || t.amenity === 'atm' || t.amenity === 'fuel' || !(t.shop || t.amenity || t.tourism)) return []
  const ring = e.geometry && e.geometry.length > 3 ? cleanRing(flat(e.geometry)) : undefined
  const at = ring ? centre(ring) : e.lat ? project(e.lat, e.lon!) : undefined
  if (!at || !inBounds(at[0], at[1])) return []
  const size = ring ? Math.abs(polygonArea(ring)) : 0
  const anchor = /supermarket|department_store/.test(t.shop ?? '')
  return [{ id: e.id, name: t.name, at, ring, mall: size > 700 && (anchor || /mall|wholesale|doityourself/.test(t.shop ?? '')), anchor }]
})
const placedNear = new Map<string, Placed[]>()
const bucket = (x: number, z: number) => `${Math.floor(x / 120)}_${Math.floor(z / 120)}`
for (const b of placed) placedNear.set(bucket(...b.c), [...(placedNear.get(bucket(...b.c)) ?? []), b])
const around = ([x, z]: Pt) => [-120, 0, 120].flatMap((i) => [-120, 0, 120].flatMap((k) => placedNear.get(bucket(x + i, z + k)) ?? []))
const reachTo = (b: Placed, [x, z]: Pt) => {
  if (pointInPolygon(x, z, b.b.p)) return 0
  let d = Infinity
  for (let i = 0, j = b.b.p.length - 2; i < b.b.p.length; j = i, i += 2) d = Math.min(d, closestOnSegment(x, z, b.b.p[j], b.b.p[j + 1], b.b.p[i], b.b.p[i + 1]).d)
  return d
}
const boards: { name: string; at: Pt }[] = []
const malls = places.filter((p) => p.mall)
for (const m of malls) {
  const inside = placed.filter((b) => b.id === m.id || pointInPolygon(b.c[0], b.c[1], m.ring!)).sort((a, b) => b.area - a.area)
  const home = placed.find((b) => b.id === m.id) ?? inside[0]
  boards.push({ name: m.name, at: m.at })
  if (!home) continue
  home.b.k = 'mall'
  home.b.l = Math.max(home.b.l, home.area > 4000 ? 3 : 2)
  home.b.n = [...new Set([...(home.b.n ?? []), m.name])]
}
let unhoused = 0
for (const p of places.filter((q) => !q.mall).sort((a, b) => Number(isKnownBrand(b.name)) - Number(isKnownBrand(a.name)))) {
  const near = around(p.at)
    .map((b) => ({ b, d: reachTo(b, p.at) })).filter((o) => o.d < 20 && !['church', 'school', 'canopy'].includes(o.b.b.k)).sort((a, b) => a.d - b.d)[0]
  if (!near) {
    unhoused++
    if (isKnownBrand(p.name)) boards.push({ name: p.name, at: p.at })
    continue
  }
  const { b } = near.b
  if (b.k === 'mall' && !p.anchor && !/7-eleven/i.test(p.name)) continue
  if (b.k !== 'mall' && b.k !== 'block') b.k = 'shop'
  if ((b.n?.length ?? 0) < 4 && !b.n?.includes(p.name)) b.n = [...(b.n ?? []), p.name]
}
console.log('places', places.length, 'malls', malls.length, 'without a building nearby', unhoused, 'named buildings', placed.filter((b) => b.b.n).length)

const areaPolys: { k: string; p: number[] }[] = []
const signed = new Set<string>()
function addBoard(name: string, t: ChunkSign['t'], c: Pt) {
  const near = nearestRoad(c[0], c[1], 160, (r) => r.cls !== 'foot' && r.cls !== 'service')
  if (!near) return
  const d = Math.hypot(c[0] - near.x, c[1] - near.z) || 1
  const off = near.seg.road.width / 2 + 1.6
  const x = near.x + ((c[0] - near.x) / d) * off, z = near.z + ((c[1] - near.z) / d) * off
  if (roadClearance(x, z) < 0.8) return
  const { ax, az, bx, bz } = near.seg
  chunkAt(x, z)?.signs.push({ x: r1(x), z: r1(z), a: r2(Math.atan2(bx - ax, -(bz - az))), n: name, t })
}
for (const b of boards) addBoard(b.name, 'brand', b.at)
for (const e of siteElements) {
  const t = e.tags
  if (!t) continue
  if (e.type === 'way' && e.geometry && !t.building && t.waterway !== 'river') {
    const k = areaKind(t)
    if (k && e.geometry.length > 3) {
      const p = cleanRing(flat(e.geometry))
      const c = centre(p)
      chunkAt(c[0], c[1])?.areas.push({ k, p: p.map(r1) })
      areaPolys.push({ k, p })
    }
  }
  if (t.waterway === 'river' && e.geometry) {
    const pts = e.geometry.map((g) => project(g.lat, g.lon)), m = mitres(pts)
    for (let i = 1; i < pts.length; i++) {
      const p = cleanRing([
        pts[i - 1][0] + m[i - 1][0] * 4.5, pts[i - 1][1] + m[i - 1][1] * 4.5, pts[i][0] + m[i][0] * 4.5, pts[i][1] + m[i][1] * 4.5,
        pts[i][0] - m[i][0] * 4.5, pts[i][1] - m[i][1] * 4.5, pts[i - 1][0] - m[i - 1][0] * 4.5, pts[i - 1][1] - m[i - 1][1] * 4.5,
      ])
      chunkAt(pts[i][0], pts[i][1])?.areas.push({ k: 'water', p: p.map(r1) })
      areaPolys.push({ k: 'water', p })
    }
  }
  const sign = t.leisure === 'park' ? 'park' : siteKind(t)?.sign
  const c: Pt | undefined = e.geometry ? centre(flat(e.geometry)) : e.lat ? project(e.lat, e.lon!) : undefined
  if (!sign || !t.name || !c || (sign !== 'brand' && signed.has(t.name))) continue
  addBoard(t.name, sign, c)
  signed.add(t.name)
}

for (const road of roads) {
  if (road.cls === 'foot' || road.cls === 'service') continue
  const major = MAJOR.has(road.cls)
  const side = road.id % 2 ? 1 : -1
  const off = road.width / 2 + 0.9
  let last: { x: number; z: number; c: MapChunk } | undefined
  for (const p of walk(road, major ? 32 : 38)) {
    const x = p.x - p.dz * off * side, z = p.z + p.dx * off * side
    const c = chunkAt(x, z)
    if (!c || roadClearance(x, z) < 0.6 || buildingClearance(x, z, 2) < 0.3) continue
    if (last && Math.hypot(last.x - x, last.z - z) < 75) last.c.poles.push(r1(last.x), r1(last.z), r1(x), r1(z))
    else if (last) last.c.poles.push(r1(last.x), r1(last.z), r1(last.x), r1(last.z))
    last = { x, z, c }
  }
  if (last) last.c.poles.push(r1(last.x), r1(last.z), r1(last.x), r1(last.z))
  if (!major) continue
  for (const p of walk(road, 36, 26)) {
    const x = p.x + p.dz * off * side, z = p.z - p.dx * off * side
    if (roadClearance(x, z) < 0.6 || buildingClearance(x, z, 2) < 0.3) continue
    chunkAt(x, z)?.lamps.push(r1(x), r1(z), r2(Math.atan2(-p.dz * side, -(p.dx * side))))
  }
}

const cornerDensity = (cx: number, cz: number) => r2(Math.min(1, (builtUp.get(`${cx}_${cz}`) ?? 0) / 13000))
for (const [key, c] of chunks) {
  const [cx, cz] = key.split('_').map(Number)
  c.g = [cornerDensity(cx, cz), cornerDensity(cx + 1, cz), cornerDensity(cx, cz + 1), cornerDensity(cx + 1, cz + 1)]
  const rnd = seededRandom((cx + 500) * 1000 + cz + 500)
  const density = (c.g[0] + c.g[1] + c.g[2] + c.g[3]) / 4
  const wanted = Math.round(95 - density * 45)
  for (let i = 0, placed = 0; i < wanted * 4 && placed < wanted; i++) {
    const x = (cx + rnd()) * CHUNK, z = (cz + rnd()) * CHUNK
    if (!inBounds(x, z) || roadClearance(x, z) < 2.4 || buildingClearance(x, z, 4) < 2.2) continue
    const on = areaPolys.find((a) => pointInPolygon(x, z, a.p))?.k
    if (on === 'water' || on === 'pitch' || on === 'paved' || (on === 'field' && rnd() < 0.85)) continue
    const q = rnd()
    c.trees.push(q < 0.55 ? 0 : q < 0.85 ? 1 : 2, r1(x), r1(z), r2(0.75 + rnd() * 0.6))
    placed++
  }
}

const out = new URL('public/map/', root)
rmSync(new URL('chunks/', out), { recursive: true, force: true })
mkdirSync(new URL('chunks/', out), { recursive: true })
let bytes = 0
for (const [k, c] of chunks) {
  const s = JSON.stringify(c)
  bytes += s.length
  writeFileSync(new URL(`chunks/${k}.json`, out), s)
}
const overview: MapOverview = {
  origin: ORIGIN, bounds, chunkSize: CHUNK, chunks: [...chunks.keys()],
  roads: roads.map((r): OverviewRoad => ({ c: r.cls, w: r.width, o: r.oneway ? 1 : 0, n: r.name, p: r.pts.flat().map(r1) })),
  routes, signals, crossings,
}
writeFileSync(new URL('overview.json', out), JSON.stringify(overview))
console.log(`roads ${roads.length}, chunks ${chunks.size}, ${(bytes / 1e6).toFixed(1)} MB`)
console.log('buildings', counts)
for (const r of routes) for (const d of r.directions)
  console.log(r.id, d.id, `${(d.length / 1000).toFixed(2)} km, filled ${d.filledMetres} m`, d.stops.map((s) => `${s.name}@${Math.round(s.along)}`).join(' > '))
