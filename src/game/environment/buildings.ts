import * as THREE from 'three'
import type { ChunkBuilding } from '../../types/map.ts'
import { polygonArea } from '../maps/geometry.ts'
import { brandStyle } from './brands.ts'
import { MeshBuilder, type UV, type Vec3 } from './meshBuilder.ts'
import { SHOP_SIGN_COUNT, WALL_ROW_COUNT, WALL_ROWS, type WallRow } from './textures.ts'

const palette = (...hex: string[]) => hex.map((h) => new THREE.Color(h))
const PAINT = palette('#f4e3bd', '#cfe5cf', '#f5cba7', '#bcd9e8', '#f3c6c9', '#f7dd7f', '#f6f3ea', '#c9c4ba', '#d8cbe6', '#e8b58a', '#a9d5c3')
const ROOF = palette('#a5402d', '#8c3a2b', '#3f7a55', '#3a6ea0', '#a9adb0', '#8b5a3c', '#c26a45', '#7c8b94')
const SHOP_PAINT = palette('#f6f3ea', '#f4d9a0', '#cfe0ea', '#e9c7b0', '#d6e6cb', '#e8e1d3', '#f2b8a0')
const CONCRETE = palette('#bdb8ad', '#a9a59c', '#cbc5b8')
const AWNING = palette('#c8102e', '#1c6fb8', '#1f8a4c', '#f0a500', '#7b2d8b')
const [WHITE, STEEL, TANK, GOLD, CIVIC, SCHOOL_WALL, SCHOOL_ROOF, MALL] = palette('#ffffff', '#c5ccd1', '#2f6fb5', '#d9b24c', '#f3ecd6', '#f7efcf', '#2f7a4d', '#eef0f2')

const pick = <T,>(list: T[], s: number) => list[Math.floor(s * 997) % list.length]

type Cell = [number, number, number, number]
export interface BuildingMeshes { walls: MeshBuilder; roofs: MeshBuilder; signs: MeshBuilder; names: MeshBuilder; cell: (name: string) => Cell }

function signPanel(m: MeshBuilder, p: number[], i: number, mid: number, y: number, width: number, height: number, [u0, v0, u1, v1]: Cell) {
  const j = (i + 2) % p.length
  const l = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1])
  const ux = (p[j] - p[i]) / l, uz = (p[j + 1] - p[i + 1]) / l
  const at = (along: number, h: number): Vec3 => [p[i] + ux * along + uz * 0.16, h, p[i + 1] + uz * along - ux * 0.16]
  m.quad(at(mid + width / 2, y), at(mid - width / 2, y), at(mid - width / 2, y + height), at(mid + width / 2, y + height), WHITE, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]])
}

function mallSigns(m: BuildingMeshes, b: ChunkBuilding, top: number) {
  const { p } = b
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    const length = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1])
    if (length < 18 && i !== b.f * 2) continue
    const slot = length / b.n!.length
    b.n!.forEach((name, k) => {
      const width = Math.min(slot * 0.8, 28, (top - 4.8) * 4), height = width / 4
      signPanel(m.names, p, i, slot * (k + 0.5), top - height - 0.1, width, height, m.cell(name))
    })
  }
}

function wall(m: MeshBuilder, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, row: WallRow, color: THREE.Color) {
  const length = Math.hypot(bx - ax, bz - az)
  const u = Math.max(1, Math.round(length / 4)) / 2
  const v1 = 1 - WALL_ROWS[row] / WALL_ROW_COUNT - 0.002, v0 = v1 - 1 / WALL_ROW_COUNT + 0.004
  m.quad([bx, y0, bz], [ax, y0, az], [ax, y1, az], [bx, y1, bz], color, [[0, v0], [u, v0], [u, v1], [0, v1]])
}

function boundingBoxAlongLongestWall(p: number[]) {
  let ux = 1, uz = 0, longest = 0
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const l = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1])
    if (l > longest) { longest = l; ux = (p[i] - p[j]) / l; uz = (p[i + 1] - p[j + 1]) / l }
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
  for (let i = 0; i < p.length; i += 2) {
    const u = p[i] * ux + p[i + 1] * uz, v = -p[i] * uz + p[i + 1] * ux
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
  }
  if (u1 - u0 < v1 - v0) return { ux: -uz, uz: ux, u0: v0, u1: v1, v0: -u1, v1: -u0 }
  return { ux, uz, u0, u1, v0, v1 }
}

function pitchedRoof(m: BuildingMeshes, p: number[], y: number, steep: number, hip: boolean, roof: THREE.Color, gable: THREE.Color) {
  const b = boundingBoxAlongLongestWall(p)
  const over = 0.45
  const u0 = b.u0 - over, u1 = b.u1 + over, v0 = b.v0 - over, v1 = b.v1 + over
  const half = (v1 - v0) / 2, rise = Math.min(half * steep, 6), mid = (v0 + v1) / 2
  const inset = hip ? Math.min(half, (u1 - u0) / 2 - 0.1) : 0
  const low = y - 0.12
  const at = (u: number, v: number, h: number): Vec3 => [u * b.ux - v * b.uz, h, u * b.uz + v * b.ux]
  const A = at(u0, v0, low), B = at(u1, v0, low), C = at(u1, v1, low), D = at(u0, v1, low)
  const R0 = at(u0 + inset, mid, y + rise), R1 = at(u1 - inset, mid, y + rise)
  const slope = Math.hypot(half, rise) / 2
  const face = (a: Vec3, c: Vec3, d: Vec3, e: Vec3) =>
    m.roofs.quad(a, c, d, e, roof, [[0, 0], [(u1 - u0) / 2, 0], [(u1 - u0 - inset) / 2, slope], [inset / 2, slope]])
  face(C, D, R0, R1)
  face(A, B, R1, R0)
  if (m && hip) {
    const uv: UV[] = [[0, 0], [half, 0], [half / 2, slope]]
    m.roofs.tri(D, A, R0, roof, uv)
    m.roofs.tri(B, C, R1, roof, uv)
  } else {
    const plain: UV[] = [[0.01, 0.34], [0.1, 0.34], [0.05, 0.36]]
    const g = (u: number, v: number, h: number) => at(u, v, h)
    m.walls.tri(g(b.u0, b.v1, y), g(b.u0, b.v0, y), g(b.u0, mid, y + rise * 0.93), gable, plain)
    m.walls.tri(g(b.u1, b.v0, y), g(b.u1, b.v1, y), g(b.u1, mid, y + rise * 0.93), gable, plain)
  }
  return { peak: y + rise, end0: at(b.u0, mid, 0), end1: at(b.u1, mid, 0), angle: Math.atan2(b.uz, b.ux) }
}

function flatRoof(m: BuildingMeshes, b: ChunkBuilding, y: number, color: THREE.Color) {
  const { p, s } = b
  m.roofs.polygon(p, y, pick(CONCRETE, s))
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    wall(m.walls, p[j], p[j + 1], p[i], p[i + 1], y, y + 0.6, 'plain', color)
    wall(m.walls, p[i], p[i + 1], p[j], p[j + 1], y, y + 0.6, 'plain', color)
  }
  const cx = p.filter((_, i) => i % 2 === 0).reduce((a, v) => a + v, 0) / (p.length / 2)
  const cz = p.filter((_, i) => i % 2 === 1).reduce((a, v) => a + v, 0) / (p.length / 2)
  if (s > 0.35) {
    m.roofs.box(cx, y + 0.5, cz, 1.3, 1, 1.3, pick(CONCRETE, s))
    m.roofs.box(cx, y + 1.6, cz, 1.05, 1.2, 1.05, s > 0.65 ? TANK : STEEL, s)
  }
}

function shopFront(m: BuildingMeshes, b: ChunkBuilding, floor: number) {
  const { p, f, s } = b
  const i = f * 2, j = (i + 2) % p.length
  const ax = p[i], az = p[i + 1], dx = p[j] - ax, dz = p[j + 1] - az
  const length = Math.hypot(dx, dz)
  const ux = dx / length, uz = dz / length, nx = uz, nz = -ux
  const at = (along: number, out: number, y: number): Vec3 => [ax + ux * along + nx * out, y, az + uz * along + nz * out]
  const a = 0.15, c = length - 0.15
  const awning = b.n ? new THREE.Color(brandStyle(b.n[0])[0]) : pick(AWNING, s)
  const stripes = Math.max(2, Math.round((c - a) / 0.8))
  for (let k = 0; k < stripes; k++) {
    const l = a + ((c - a) * k) / stripes, r = a + ((c - a) * (k + 1)) / stripes
    const color = k % 2 ? WHITE : awning
    m.roofs.quad(at(r, 1.3, floor - 0.75), at(l, 1.3, floor - 0.75), at(l, 0.02, floor - 0.25), at(r, 0.02, floor - 0.25), color)
    m.roofs.quad(at(r, 1.3, floor - 0.95), at(l, 1.3, floor - 0.95), at(l, 1.3, floor - 0.75), at(r, 1.3, floor - 0.75), color)
  }
  const names = b.n?.slice(0, Math.max(1, Math.floor(length / 3)))
  if (names) {
    const slot = length / names.length
    names.forEach((name, k) => {
      const width = Math.min(slot * 0.9, 6)
      signPanel(m.names, p, i, slot * (k + 0.5), floor - 0.12, width, width / 4, m.cell(name))
    })
    return
  }
  const width = Math.min(length * 0.85, 5.2)
  const sign = Math.floor(s * 577) % SHOP_SIGN_COUNT
  const u0 = (sign % 2) / 2, v1 = 1 - Math.floor(sign / 2) / 8
  signPanel(m.signs, p, i, length / 2, floor - 0.12, width, width / 4.6, [u0, v1 - 1 / 8, u0 + 0.5, v1])
}

function canopy(m: BuildingMeshes, p: number[], s: number) {
  const color = pick(ROOF, s)
  m.roofs.polygon(p, 5, color)
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    wall(m.walls, p[j], p[j + 1], p[i], p[i + 1], 4.5, 5, 'plain', color)
    m.roofs.box(p[i], 2.25, p[i + 1], 0.3, 4.5, 0.3, STEEL)
  }
}

const ROWS: Record<Exclude<ChunkBuilding['k'], 'canopy'>, [WallRow, WallRow, number]> = {
  mall: ['shopGround', 'plain', 4.6], house: ['houseGround', 'houseUpper', 3], shop: ['shopGround', 'shopUpper', 3.4], block: ['shopGround', 'shopUpper', 3.6], school: ['school', 'school', 3.4],
  church: ['church', 'church', 3.6], civic: ['houseGround', 'shopUpper', 3.4], market: ['shopGround', 'warehouse', 3.6], warehouse: ['warehouse', 'warehouse', 3.6],
}

export function addBuilding(m: BuildingMeshes, b: ChunkBuilding) {
  const { p, k, l, s } = b
  if (k === 'canopy') return canopy(m, p, s)
  const [ground, upper, floor] = ROWS[k]
  const area = polygonArea(p)
  const color = k === 'house' ? pick(PAINT, s) : k === 'school' ? SCHOOL_WALL : k === 'church' || k === 'civic' ? CIVIC : k === 'warehouse' ? STEEL : k === 'mall' ? MALL : pick(SHOP_PAINT, s)
  const front = b.f * 2
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    const long = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) > 2
    const blank = !long || ((k === 'shop' || k === 'block') && i !== front)
    for (let y = 0; y < l; y++) {
      const row = y > 0 ? (long ? upper : 'plain') : blank ? 'plain' : ground
      wall(m.walls, p[i], p[i + 1], p[j], p[j + 1], y * floor, (y + 1) * floor, row, color)
    }
  }
  const top = l * floor
  const box = boundingBoxAlongLongestWall(p)
  const boxy = area / ((box.u1 - box.u0) * (box.v1 - box.v0)) > 0.8
  const pitched = k !== 'mall' && boxy && l <= 3 && area < 1500 && (k === 'house' ? s < 0.88 : k !== 'block' && (k !== 'shop' || s < 0.45) && (k !== 'civic' || s < 0.6))
  if (pitched) {
    const roof = k === 'school' ? SCHOOL_ROOF : pick(ROOF, s * 1.7)
    const r = pitchedRoof(m, p, top, k === 'church' ? 1 : k === 'warehouse' || k === 'market' ? 0.35 : 0.55, k !== 'church' && k !== 'warehouse' && s > 0.45, roof, color)
    if (k === 'church') {
      const end = r.end0
      m.roofs.box(end[0], r.peak + 0.9, end[2], 0.16, 1.8, 0.16, GOLD, r.angle)
      m.roofs.box(end[0], r.peak + 1.2, end[2], 0.16, 0.16, 1, GOLD, r.angle)
    }
  } else flatRoof(m, b, top, k === 'mall' && b.n ? new THREE.Color(brandStyle(b.n[0])[0]) : color)
  if (k === 'mall' && b.n) mallSigns(m, b, top)
  if ((k === 'shop' || k === 'block' || k === 'market') && b.f >= 0 && Math.hypot(p[(front + 2) % p.length] - p[front], p[(front + 3) % p.length] - p[front + 1]) > 2.5) shopFront(m, b, floor)
}
