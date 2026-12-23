import * as THREE from 'three'

export type Vec3 = [number, number, number]
export type UV = [number, number]

const NO_UV: UV[] = [[0.01, 0.01], [0.01, 0.01], [0.01, 0.01], [0.01, 0.01]]

export class MeshBuilder {
  private pos: number[] = []
  private normal: number[] = []
  private uv: number[] = []
  private color: number[] = []

  tri(a: Vec3, b: Vec3, c: Vec3, color: THREE.Color, uv: UV[] = NO_UV) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const l = Math.hypot(...n) || 1
    this.pos.push(...a, ...b, ...c)
    this.uv.push(...uv[0], ...uv[1], ...uv[2])
    for (let i = 0; i < 3; i++) {
      this.normal.push(n[0] / l, n[1] / l, n[2] / l)
      this.color.push(color.r, color.g, color.b)
    }
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: THREE.Color, uv: UV[] = NO_UV) {
    this.tri(a, b, c, color, [uv[0], uv[1], uv[2]])
    this.tri(a, c, d, color, [uv[0], uv[2], uv[3]])
  }

  flatTri(a: UV, b: UV, c: UV, y: number, color: THREE.Color, uvScale = 0) {
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0
    const [p, q, r] = up ? [a, b, c] : [a, c, b]
    const at = (v: UV): Vec3 => [v[0], y, v[1]]
    const uv = uvScale ? [p, q, r].map((v): UV => [v[0] * uvScale, v[1] * uvScale]) : NO_UV
    this.tri(at(p), at(q), at(r), color, uv)
  }

  polygon(p: number[], y: number, color: THREE.Color, uvScale = 0) {
    const points: THREE.Vector2[] = []
    for (let i = 0; i < p.length; i += 2) points.push(new THREE.Vector2(p[i], p[i + 1]))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, []))
      this.flatTri([p[i * 2], p[i * 2 + 1]], [p[j * 2], p[j * 2 + 1]], [p[k * 2], p[k * 2 + 1]], y, color, uvScale)
  }

  strip(p: number[], halfWidth: number, y: number, color: THREE.Color, uvScale = 0) {
    for (let i = 4; i < p.length; i += 4) {
      const side = (k: number, s: number): UV => [p[k] + p[k + 2] * halfWidth * s, p[k + 1] + p[k + 3] * halfWidth * s]
      const a = side(i - 4, 1), b = side(i - 4, -1), c = side(i, -1), d = side(i, 1)
      this.flatTri(a, b, c, y, color, uvScale)
      this.flatTri(a, c, d, y, color, uvScale)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.Color, angle = 0) {
    const c = Math.cos(angle), s = Math.sin(angle)
    const at = (i: number, j: number, k: number): Vec3 => {
      const lx = (i * w) / 2, lz = (k * d) / 2
      return [x + lx * c - lz * s, y + (j * h) / 2, z + lx * s + lz * c]
    }
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), color)
    this.quad(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1), color)
    this.quad(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), color)
    this.quad(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1), color)
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), color)
    this.quad(at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1), color)
  }

  get empty() {
    return this.pos.length === 0
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    return g
  }
}
