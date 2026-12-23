import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Kind } from './traffic.ts'

export interface Look { kind: Kind; paint: THREE.BufferGeometry; fixed: THREE.BufferGeometry; tints: string[]; rear: [number, number, number]; front: [number, number, number] }

const GLASS = '#1c2a33', RUBBER = '#1a1b1d', METAL = '#b9bec2', TRIM = '#2a2c30', LAMP = '#fff4d2', RED = '#8c1016', AMBER = '#d9701a'

class Parts {
  private paint: THREE.BufferGeometry[] = []
  private fixed: THREE.BufferGeometry[] = []

  add(color: string | undefined, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    const flat = (g.index ? g.toNonIndexed() : g).translate(x, y, z)
    flat.deleteAttribute('uv')
    const c = new THREE.Color(color ?? '#ffffff')
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3))
    ;(color ? this.fixed : this.paint).push(flat)
    return this
  }

  side(color: string | undefined, width: number, points: number[][], x = 0, bevel = 0.05) {
    const s = new THREE.Shape(points.map(([f, y]) => new THREE.Vector2(f, y)))
    const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 })
    return this.add(color, g.rotateY(Math.PI / 2).translate(-width / 2 + bevel, 0, 0), x)
  }

  box(color: string | undefined, w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) {
    return this.add(color, new THREE.BoxGeometry(w, h, d).rotateX(tilt), x, y, z)
  }

  wheels(r: number, width: number, places: number[][]) {
    for (const [x, z] of places) {
      this.add(RUBBER, new THREE.CylinderGeometry(r, r, width, 18).rotateZ(Math.PI / 2), x, r, z)
      this.add(METAL, new THREE.CylinderGeometry(r * 0.58, r * 0.58, width + 0.02, 14).rotateZ(Math.PI / 2), x, r, z)
      this.add(TRIM, new THREE.CylinderGeometry(r * 0.2, r * 0.2, width + 0.05, 8).rotateZ(Math.PI / 2), x, r, z)
    }
    return this
  }

  rod(color: string, r: number, a: number[], b: number[]) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from)
    const g = new THREE.CylinderGeometry(r, r, dir.length(), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()))
    return this.add(color, g, ...from.add(to).multiplyScalar(0.5).toArray())
  }

  look(kind: Kind, tints: string[], rear: Look['rear'], front: Look['front']): Look {
    return { kind, tints, rear, front, paint: mergeGeometries(this.paint), fixed: mergeGeometries(this.fixed) }
  }
}

const pairs = (x: number, ...z: number[]) => z.flatMap((k) => [[-x, k], [x, k]])

function lamps(p: Parts, x: number, front: number, rear: number, frontY: number, rearY: number, size = 0.3) {
  for (const s of [-x, x]) p.box(LAMP, size, 0.15, 0.06, s, frontY, front).box(RED, size * 0.7, 0.18, 0.06, s, rearY, rear)
}

function sedan() {
  const p = new Parts()
  p.side(undefined, 1.74, [[-2.08, 0.4], [-2.1, 0.82], [-1.95, 0.93], [-1.3, 0.95], [0.95, 0.92], [1.9, 0.8], [2.08, 0.66], [2.06, 0.38], [1.7, 0.3], [-1.75, 0.3]])
  p.side(GLASS, 1.5, [[-1.62, 0.92], [-1.12, 1.36], [0.12, 1.38], [0.92, 0.92]])
  p.side(undefined, 1.44, [[-1.18, 1.34], [-0.95, 1.42], [0, 1.43], [0.2, 1.35]], 0, 0.03)
  for (const x of [-0.74, 0.74]) p.box(undefined, 0.05, 0.46, 0.09, x, 1.15, 0.42).box(undefined, 0.05, 0.02, 2.3, x, 0.96, 0.3).box(TRIM, 0.16, 0.11, 0.08, x * 1.22, 1.02, -0.72)
  p.box(TRIM, 1.1, 0.16, 0.06, 0, 0.5, -2.12).box(TRIM, 1.66, 0.1, 4.1, 0, 0.3, 0).box('#f2efe4', 0.42, 0.14, 0.03, 0, 0.6, 2.15)
  lamps(p, 0.64, -2.1, 2.11, 0.7, 0.76)
  return p.wheels(0.32, 0.2, pairs(0.79, -1.3, 1.28)).look('car', ['#e9ebec', '#1f2226', '#9aa1a6', '#a8182a', '#1d4f9a', '#c7b48a', '#2f6b57'], [0.64, 0.76, 2.15], [0.66, 0.6, -2.13])
}

function van() {
  const p = new Parts()
  p.side(undefined, 1.8, [[-2.18, 0.42], [-2.2, 1.72], [-2.08, 1.86], [0.7, 1.86], [1.36, 1.12], [2.06, 0.94], [2.16, 0.7], [2.14, 0.38], [-2, 0.32]])
  p.side(GLASS, 1.84, [[-1.95, 1.14], [-1.95, 1.66], [0.5, 1.66], [0.98, 1.14]], 0, 0.01)
  p.add(GLASS, new THREE.BoxGeometry(1.52, 0.94, 0.04).rotateX(-0.73), 0, 1.48, -1.12).box(GLASS, 1.5, 0.54, 0.04, 0, 1.4, 2.26)
  for (const x of [-0.92, 0.92]) p.box(undefined, 0.03, 0.56, 0.08, x, 1.4, 0.3).box(undefined, 0.03, 0.56, 0.08, x, 1.4, 1.1).box(TRIM, 0.16, 0.2, 0.1, x * 1.12, 1.2, -1.05)
  p.box(TRIM, 1.2, 0.2, 0.06, 0, 0.66, -2.2).box(TRIM, 1.7, 0.1, 4.2, 0, 0.32, 0).box('#f2efe4', 0.42, 0.14, 0.03, 0, 0.7, 2.27)
  lamps(p, 0.68, -2.17, 2.22, 0.82, 0.95)
  return p.wheels(0.33, 0.21, pairs(0.82, -1.38, 1.32)).look('car', ['#f0f0ec', '#c9cdd0', '#23262b', '#7b1f2b', '#2b4a78'], [0.72, 0.95, 2.27], [0.7, 0.7, -2.2])
}

function jeepney() {
  const p = new Parts()
  p.side(undefined, 1.5, [[1.5, 0.6], [1.5, 1.32], [2.7, 1.24], [2.76, 0.6]])
  p.box(METAL, 1.1, 0.6, 0.06, 0, 0.92, -2.82).box(METAL, 2, 0.22, 0.2, 0, 0.5, -2.92).box(TRIM, 1.6, 0.2, 5.4, 0, 0.5, 0)
  for (let i = -3; i <= 3; i++) p.box(TRIM, 0.05, 0.5, 0.03, i * 0.14, 0.92, -2.86)
  for (const s of [-1, 1]) {
    p.box(undefined, 0.09, 0.82, 4.3, s * 0.98, 1.02, 0.66).box(METAL, 0.1, 0.2, 4.2, s * 0.99, 0.72, 0.66).box('#f4f1e4', 0.105, 0.1, 4.1, s * 0.99, 1.24, 0.66)
    p.box('#1c3f94', 0.108, 0.05, 4.1, s * 0.99, 1.14, 0.66).box('#7d1a24', 0.4, 0.12, 3, s * 0.72, 1.02, 1.2)
    for (const z of [-1.42, -0.5, 0.35, 1.2, 2, 2.78]) p.box(undefined, 0.09, 0.8, 0.1, s * 0.98, 1.8, z)
    p.side(undefined, 0.42, [[1.05, 0.62], [1.2, 0.98], [1.55, 1.12], [2.05, 1.12], [2.4, 0.95], [2.5, 0.68], [2.3, 0.68], [2.15, 0.9], [1.45, 0.9], [1.3, 0.62]], s * 0.86, 0.02)
    p.add(LAMP, new THREE.CylinderGeometry(0.15, 0.15, 0.08, 14).rotateX(Math.PI / 2), s * 0.62, 1, -2.84)
    p.box(TRIM, 0.1, 0.3, 0.2, s * 1.14, 1.7, -1.4).box(undefined, 0.5, 1.5, 0.06, s * 0.74, 1.4, 2.82).box(RED, 0.16, 0.16, 0.05, s * 0.78, 1.1, 2.87)
  }
  p.box(undefined, 1.96, 0.1, 0.08, 0, 1.36, -1.46).box(undefined, 1.96, 0.1, 0.08, 0, 2.18, -1.46).box(GLASS, 1.8, 0.74, 0.03, 0, 1.78, -1.46)
  p.side('#f4f1e4', 2.14, [[-2.95, 2.2], [-2.95, 2.4], [-2.7, 2.5], [1.5, 2.5], [1.75, 2.36], [1.75, 2.2]])
  p.box(undefined, 1.9, 0.38, 0.3, 0, 2.52, -1.62).box('#1c3f94', 1.6, 0.24, 0.02, 0, 2.52, -1.78).box('#f7d558', 1.3, 0.06, 0.03, 0, 2.52, -1.785)
  p.box(TRIM, 1.86, 0.08, 4.3, 0, 0.64, 0.7)
  return p.wheels(0.42, 0.26, pairs(0.86, -1.78, 1.6)).look('jeepney', ['#f5b915', '#f5b915', '#c8141e'], [0.78, 1.1, 2.9], [0.9, 0.7, -2.98])
}

function rider(p: Parts, shirt: string, z: number) {
  p.side(shirt, 0.4, [[-0.12, 0.76], [-0.2, 1.05], [-0.06, 1.34], [0.1, 1.36], [0.12, 1.1], [0.1, 0.76]], 0, 0.05)
  for (const s of [-1, 1]) {
    p.rod('#26324a', 0.085, [s * 0.13, 0.82, z], [s * 0.2, 0.72, z - 0.42]).rod('#26324a', 0.065, [s * 0.2, 0.72, z - 0.42], [s * 0.18, 0.32, z - 0.24])
    p.box(TRIM, 0.1, 0.08, 0.26, s * 0.18, 0.28, z - 0.3)
    p.rod(shirt, 0.06, [s * 0.23, 1.28, z], [s * 0.3, 1.06, z - 0.26]).rod('#c08a5e', 0.045, [s * 0.3, 1.06, z - 0.26], [s * 0.3, 1.02, z - 0.55])
  }
  p.add('#c08a5e', new THREE.SphereGeometry(0.11, 12, 10), 0, 1.52, z - 0.05)
  p.add(undefined, new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, 1.9), 0, 1.56, z - 0.02).box(GLASS, 0.2, 0.09, 0.05, 0, 1.54, z - 0.16)
}

function bike(p: Parts, shirt: string) {
  p.side(undefined, 0.26, [[-0.75, 0.72], [-0.7, 0.86], [-0.1, 0.8], [0.2, 0.92], [0.45, 0.9], [0.5, 0.7], [0.1, 0.5], [-0.4, 0.5]])
  p.box(TRIM, 0.24, 0.09, 0.8, 0, 0.84, 0.3).box(METAL, 0.3, 0.26, 0.4, 0, 0.42, -0.02)
  p.rod(METAL, 0.03, [-0.08, 0.3, -0.7], [-0.08, 0.98, -0.46]).rod(METAL, 0.03, [0.08, 0.3, -0.7], [0.08, 0.98, -0.46]).rod(TRIM, 0.022, [-0.34, 1.02, -0.5], [0.34, 1.02, -0.5]).rod(METAL, 0.045, [0.16, 0.34, 0.1], [0.18, 0.42, 0.85])
  p.box(LAMP, 0.18, 0.16, 0.08, 0, 0.88, -0.58).box(RED, 0.16, 0.08, 0.05, 0, 0.8, 0.8)
  for (const z of [-0.7, 0.62]) p.wheels(0.3, 0.1, [[0, z]])
  rider(p, shirt, 0.12)
}

function motorcycle() {
  const p = new Parts()
  bike(p, '#3f6fa8')
  return p.look('motorcycle', ['#c4161c', '#1c3f94', '#1a1b1d', '#e8e8e4', '#1f8a4c'], [0.05, 0.8, 0.85], [0.18, 0.88, -0.62])
}

function tricycle() {
  const half = new Parts()
  bike(half, '#e0dccd')
  const p = half
  const x = 0.86
  p.side(undefined, 0.86, [[-0.72, 0.36], [-0.72, 0.98], [0.3, 0.92], [0.78, 0.62], [0.8, 0.36]], x, 0.04)
  p.box(METAL, 0.88, 0.12, 1.5, x, 0.44, 0).box('#7d1a24', 0.7, 0.1, 0.46, x, 0.96, 0.42).box('#7d1a24', 0.7, 0.44, 0.08, x, 1.2, 0.68)
  p.box(GLASS, 0.76, 0.5, 0.03, x, 1.26, -0.62).side(undefined, 1.72, [[-0.88, 1.62], [-0.8, 1.72], [0.7, 1.74], [0.84, 1.62]], 0.45, 0.03)
  for (const [px, z] of [[0.46, -0.64], [1.26, -0.64], [0.46, 0.7], [1.26, 0.7], [-0.34, 0.7]]) p.rod(METAL, 0.025, [px, z > 0 && px < 0 ? 0.8 : 0.9, z], [px, 1.64, z])
  p.box(LAMP, 0.16, 0.12, 0.05, x, 0.74, -0.82).box(RED, 0.14, 0.1, 0.05, x + 0.3, 0.7, 0.76)
  p.wheels(0.26, 0.1, [[1.36, 0.3]])
  const look = p.look('tricycle', ['#1f8a4c', '#1c3f94', '#c4161c', '#e07b1a', '#6d3f9c'], [0.6, 0.72, 0.84], [0.5, 0.7, -0.85])
  look.paint.translate(-0.45, 0, 0)
  look.fixed.translate(-0.45, 0, 0)
  return look
}

function bus() {
  const p = new Parts()
  p.side(undefined, 2.46, [[-5.2, 0.45], [-5.2, 2.9], [-5, 3.08], [4.9, 3.08], [5.15, 2.8], [5.22, 1.5], [5.2, 0.45]])
  p.box(GLASS, 2.5, 0.86, 9, 0, 2.1, 0.3).box(GLASS, 2.2, 1.24, 0.05, 0, 2.05, -5.25).box(GLASS, 2, 0.7, 0.05, 0, 2.25, 5.23)
  for (let z = -3.8; z < 5; z += 1.25) p.box(TRIM, 2.51, 0.86, 0.07, 0, 2.1, z)
  p.box('#f4f1e4', 2.5, 0.16, 10.2, 0, 1.36, 0).box('#1c3f94', 2.505, 0.1, 10.2, 0, 1.14, 0).box(TRIM, 2.3, 0.2, 10.2, 0, 0.4, 0).box('#ffb52e', 1.5, 0.24, 0.04, 0, 2.86, -5.25)
  p.box(TRIM, 0.05, 1.7, 0.9, 1.25, 1.35, -4.3).box('#d9dde0', 1.5, 0.22, 2.4, 0, 3.18, 1)
  for (const s of [-1, 1]) p.box(TRIM, 0.12, 0.5, 0.2, s * 1.36, 2.2, -5.3)
  lamps(p, 0.95, -5.26, 5.24, 0.86, 1.1, 0.36)
  return p.wheels(0.5, 0.3, pairs(1.1, -3.4, 3)).look('bus', ['#c4161c', '#e9ebec', '#1f7a4a', '#f0b41c'], [0.98, 1.1, 5.28], [1, 0.66, -5.28])
}

function truck() {
  const p = new Parts()
  p.side(undefined, 2.1, [[1.75, 0.6], [1.75, 2.2], [1.9, 2.32], [2.95, 2.3], [3.42, 1.4], [3.5, 0.6]])
  p.add(GLASS, new THREE.BoxGeometry(1.86, 0.86, 0.04).rotateX(-0.48), 0, 1.86, -3.25).box(GLASS, 2.13, 0.56, 0.75, 0, 1.78, -2.45)
  p.box('#e4e2d8', 2.26, 1.9, 4.9, 0, 1.86, 1.05).box('#c9c6ba', 2.3, 0.1, 4.94, 0, 0.94, 1.05).box('#c9c6ba', 2.3, 0.1, 4.94, 0, 2.8, 1.05).box(TRIM, 1.5, 0.24, 6.6, 0, 0.66, 0.1)
  for (let z = -1; z < 3.4; z += 0.7) p.box('#d2d0c5', 2.29, 1.8, 0.05, 0, 1.86, z)
  p.box(TRIM, 2, 0.24, 0.16, 0, 0.56, -3.56).box(TRIM, 1.3, 0.3, 0.05, 0, 0.98, -3.54).box(METAL, 2.1, 0.12, 0.1, 0, 0.5, 3.5)
  for (const s of [-1, 1]) p.box(TRIM, 0.14, 0.42, 0.2, s * 1.2, 1.8, -3.1).box(AMBER, 0.04, 0.08, 0.2, s * 1.15, 0.94, -1)
  lamps(p, 0.82, -3.55, 3.53, 0.86, 0.72, 0.3)
  return p.wheels(0.45, 0.28, [...pairs(0.92, -2.55, 2.1), ...pairs(0.66, 2.1)]).look('truck', ['#2563a8', '#e9ebec', '#c4161c', '#e8a51c', '#2f6b57'], [0.85, 0.72, 3.57], [0.88, 0.66, -3.6])
}

export const createLooks = () => [sedan(), van(), jeepney(), motorcycle(), tricycle(), bus(), truck()]
