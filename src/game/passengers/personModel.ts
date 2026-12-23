import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const HIP = 0.9, THIGH = 0.43, SHOULDER = 1.35, UPPER_ARM = 0.265

export type Part =
  | 'shirt' | 'blouse' | 'collar' | 'head' | 'eyes' | 'short' | 'long' | 'bun' | 'sleeve' | 'arm' | 'forearm'
  | 'thigh' | 'shin' | 'bareShin' | 'shoe' | 'skirt' | 'bag' | 'cap' | 'glasses' | 'bill'

type Section = [y: number, rx: number, rz: number, z?: number, shade?: number]
type Tone = [number, number, number]

const WHITE: Tone = [1, 1, 1]
const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)
const step = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function toned(g: THREE.BufferGeometry, tone: Tone = WHITE) {
  const flat = g.index ? g.toNonIndexed() : g
  flat.deleteAttribute('uv')
  return flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: flat.attributes.position.count }, () => tone).flat(), 3))
}

function loft(sections: Section[], sides: number, form = (_angle: number, _y: number) => 1) {
  const pos: number[] = [], color: number[] = [], index: number[] = []
  sections.forEach(([y, rx, rz, z = 0, shade = 1], i) => {
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2, r = form(a, y)
      pos.push(Math.sin(a) * rx * r, y, z - Math.cos(a) * rz * r)
      color.push(shade, shade, shade)
      if (i && k) {
        const c = i * (sides + 1) + k, d = c - sides - 1
        index.push(d - 1, c - 1, c, d - 1, c, d)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g.toNonIndexed()
}

const ball = (r: number, x: number, y: number, z: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h).translate(x, y, z)
const rod = (r: number, a: number[], b: number[], sides = 6) => {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from)
  return new THREE.CapsuleGeometry(r, dir.length(), 2, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())).translate(from.x + dir.x / 2, from.y + dir.y / 2, from.z + dir.z / 2)
}

const SKULL = { y: 1.572, x: 0.076, up: 0.128, z: 0.097 }

function skull(x: number, y: number, z: number, grow = 0) {
  const front = step(0.1, 0.8, -z), low = Math.max(0, -y)
  let sx = SKULL.x * (1 - 0.3 * low ** 1.6 * (0.6 + 0.4 * front)), sz = SKULL.z * (1 - 0.1 * low), dz = 0
  if (z > 0) sz *= 1.06 - 0.3 * low
  if (y > 0) sx *= 1 + 0.05 * Math.sin(y * 3)
  if (!grow) {
    dz -= front * (0.019 * bump(x, y, 0, -0.17, 0.13, 0.12) + 0.01 * bump(x, y, 0, 0.02, 0.09, 0.2))
    dz += front * 0.011 * (bump(x, y, -0.4, 0.09, 0.2, 0.1) + bump(x, y, 0.4, 0.09, 0.2, 0.1))
    dz -= front * (0.005 * bump(x, y, 0, 0.26, 0.6, 0.09) + 0.007 * bump(x, y, 0, -0.44, 0.24, 0.05) + 0.006 * bump(x, y, 0, -0.55, 0.2, 0.045) + 0.009 * bump(x, y, 0, -0.86, 0.3, 0.13))
    dz -= front * 0.005 * (bump(x, y, -0.55, -0.12, 0.22, 0.2) + bump(x, y, 0.55, -0.12, 0.22, 0.2))
  }
  return [x * (sx + grow), SKULL.y + y * (SKULL.up + grow), z * (sz + grow) + dz]
}

function skin(x: number, y: number, z: number): Tone {
  const front = step(0.2, 0.7, -z)
  const cheek = front * 0.12 * (bump(x, y, -0.55, -0.2, 0.25, 0.2) + bump(x, y, 0.55, -0.2, 0.25, 0.2))
  const socket = front * 0.1 * (bump(x, y, -0.4, 0.1, 0.2, 0.09) + bump(x, y, 0.4, 0.1, 0.2, 0.09))
  const shade = 1 - socket - 0.12 * step(0.55, 1, -y)
  return [shade, shade * (1 - cheek), shade * (1 - cheek)]
}

function onSkull(w: number, h: number, place: (x: number, y: number, z: number) => number[], tone: (x: number, y: number, z: number) => Tone, focus = 0) {
  const g = new THREE.SphereGeometry(1, w, h, Math.PI / 2)
  const p = g.attributes.position, color: number[] = []
  for (let i = 0; i < p.count; i++) {
    const around = Math.atan2(p.getX(i), -p.getZ(i)), down = Math.acos(Math.max(-1, Math.min(1, p.getY(i))))
    const turn = around - focus * Math.sin(around), drop = down + focus * 0.4 * Math.sin(down * 2)
    const x = Math.sin(turn) * Math.sin(drop), y = Math.cos(drop), z = -Math.cos(turn) * Math.sin(drop)
    const [a, b, c] = place(x, y, z)
    p.setXYZ(i, a, b, c)
    color.push(...tone(x, y, z))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g.toNonIndexed()
}

const onFace = (x: number, y: number, out = 0) => {
  const z = -Math.sqrt(Math.max(0, 1 - x * x - y * y))
  const p = skull(x, y, z)
  return [p[0], p[1], p[2] - out]
}

function mouth(fine: boolean) {
  const line = (points: number[][], r: number, out: number, tone: Tone) => points.slice(1).map((p, i) => toned(rod(r, onFace(points[i][0], points[i][1], out), onFace(p[0], p[1], out), 6), tone))
  const gap = line([[-0.23, -0.475], [-0.1, -0.482], [0, -0.488], [0.1, -0.482], [0.23, -0.475]], 0.0012, 0.0022, [0.45, 0.24, 0.22])
  if (!fine) return gap
  return [
    ...gap,
    ...line([[-0.2, -0.462], [-0.06, -0.445], [0, -0.452], [0.06, -0.445], [0.2, -0.462]], 0.0032, -0.0012, [0.88, 0.6, 0.57]),
    ...line([[-0.17, -0.508], [-0.07, -0.525], [0.07, -0.525], [0.17, -0.508]], 0.004, -0.0014, [0.93, 0.66, 0.63]),
  ]
}

function head(fine: boolean) {
  const parts = [
    onSkull(fine ? 40 : 14, fine ? 34 : 12, skull, skin, fine ? 0.6 : 0.3),
    ...mouth(fine),
    loft([[1.36, 0.062, 0.058, 0.012, 0.86], [1.42, 0.052, 0.052, 0.012, 0.86], [1.49, 0.052, 0.056, 0.014, 0.8]], fine ? 14 : 8),
  ]
  for (const s of [-1, 1]) {
    parts.push(toned(new THREE.SphereGeometry(1, fine ? 10 : 6, fine ? 8 : 5).scale(0.012, 0.031, 0.019).rotateZ(s * -0.12).translate(s * 0.079, 1.573, 0.012), [0.94, 0.86, 0.84]))
    const brow = [0.2, 0.42, 0.62].map((x, i) => onFace(s * x, [0.27, 0.305, 0.245][i], 0.001))
    parts.push(...[0, 1].map((i) => toned(rod(0.0042 - i * 0.0008, brow[i], brow[i + 1], 5), [0.13, 0.1, 0.09])))
    if (!fine) continue
    const lid = [0.2, 0.31, 0.43, 0.55].map((x, i) => onFace(s * x, [0.1, 0.155, 0.155, 0.1][i], 0.0035))
    parts.push(...[0, 1, 2].map((i) => toned(rod(0.0022, lid[i], lid[i + 1], 5), [0.34, 0.22, 0.18])))
    parts.push(toned(ball(0.0062, s * 0.0098, onFace(0, -0.22)[1], onFace(0, -0.2)[2] + 0.0085), [0.95, 0.86, 0.84]), toned(ball(0.0022, s * 0.007, onFace(0, -0.265)[1], onFace(0, -0.22)[2] + 0.006, 6, 5), [0.4, 0.26, 0.22]))
  }
  return mergeGeometries(parts)
}

function eyes(fine: boolean) {
  return mergeGeometries([-1, 1].flatMap((s) => {
    const [x, y, z] = onFace(s * 0.385, 0.095)
    const r = 0.0125
    return [
      toned(new THREE.SphereGeometry(1, fine ? 12 : 6, fine ? 8 : 5).scale(0.0135, 0.0085, r).translate(x, y, z + 0.008), [0.93, 0.92, 0.9]),
      toned(new THREE.SphereGeometry(1, 10, 8).scale(0.0064, 0.0074, 0.004).translate(x, y, z - 0.003), [0.16, 0.09, 0.05]),
      ...(fine ? [toned(ball(0.0014, x + 0.002, y + 0.0025, z - 0.0068, 5, 4), [1.6, 1.6, 1.6])] : []),
    ]
  }))
}

function hair(fine: boolean, style: 'short' | 'long' | 'bun') {
  const strands = (x: number, z: number) => 0.0022 * Math.sin(Math.atan2(x, z) * 26) + 0.0018 * Math.sin(x * 60 + z * 23)
  const line = (x: number, z: number) => {
    const front = step(-0.1, 0.75, -z)
    const side = step(0.55, 0.95, Math.abs(x))
    return style === 'short' ? front * 0.72 - (1 - front) * 0.42 + side * (0.12 - front * 0.4) : front * 0.68 - (1 - front) * (style === 'long' ? 0.8 : 0.5) - side * front * 0.35 + (1 - Math.abs(x)) * front * 0.06
  }
  const cap = onSkull(fine ? 34 : 14, fine ? 26 : 12, (x, y, z) => {
    const over = step(-0.07, 0.07, y - line(x, z))
    const volume = (style === 'short' ? 0.012 + 0.012 * Math.max(0, y) : 0.013) + strands(x, z)
    return skull(x, y, z, over > 0 ? -0.012 + over * (volume + 0.012) : -0.012)
  }, (x, _y, z) => {
    const s = 0.86 + 0.22 * Math.sin(Math.atan2(x, z) * 21) * Math.sin(x * 34 + 1)
    return [s, s, s]
  })
  if (style === 'short') return cap
  if (style === 'bun') return mergeGeometries([cap, toned(new THREE.SphereGeometry(0.045, 12, 10).scale(1, 0.9, 0.85).translate(0, 1.6, 0.125))])
  const fall = loft([[1.22, 0.075, 0.022, 0.105, 0.8], [1.3, 0.1, 0.03, 0.1, 0.9], [1.42, 0.1, 0.045, 0.082, 1], [1.54, 0.092, 0.065, 0.055, 1], [1.62, 0.08, 0.06, 0.04, 1]], fine ? 26 : 10, (a) => 1 + 0.025 * Math.sin(a * 11))
  const locks = [-1, 1].map((s) => loft([[1.27, 0.014, 0.018, 0, 0.85], [1.38, 0.02, 0.028, 0, 0.95], [1.5, 0.018, 0.034, 0, 1], [1.62, 0.012, 0.03, 0, 1]], 8).translate(s * 0.083, 0, 0.018))
  return mergeGeometries([cap, fall, ...locks])
}

const torso = (woman: boolean, sides: number) => loft(woman
  ? [[0.81, 0.176, 0.128, 0.004, 0.8], [0.9, 0.172, 0.124, 0.006], [1.02, 0.128, 0.093], [1.12, 0.134, 0.1, -0.004], [1.2, 0.142, 0.112, -0.012], [1.28, 0.146, 0.1, -0.004], [1.335, 0.15, 0.082], [1.365, 0.138, 0.072, 0.004], [1.392, 0.1, 0.064, 0.008], [1.41, 0.066, 0.06, 0.01, 0.9]]
  : [[0.8, 0.177, 0.126, 0.002, 0.8], [0.92, 0.17, 0.12, 0.002], [1.04, 0.15, 0.105], [1.16, 0.158, 0.112, -0.004], [1.25, 0.165, 0.114, -0.005], [1.325, 0.172, 0.094], [1.362, 0.16, 0.08, 0.004], [1.395, 0.112, 0.067, 0.008], [1.415, 0.068, 0.062, 0.01, 0.9]],
sides, (a, y) => 1 + 0.012 * Math.sin(a * 5 + y * 22) * step(1.15, 0.9, y))

function collar(sides: number) {
  const ring = loft([[1.375, 0.082, 0.07, 0.008, 0.95], [1.41, 0.074, 0.068, 0.012], [1.425, 0.064, 0.06, 0.014, 0.8]], sides)
  const flaps = [-1, 1].map((s) => toned(new THREE.BoxGeometry(0.05, 0.034, 0.008).rotateZ(s * 0.55).rotateX(-0.5).translate(s * 0.036, 1.378, -0.068)))
  const buttons = [1.31, 1.23, 1.15, 1.07, 0.99].map((y, i) => toned(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 8).rotateX(Math.PI / 2).translate(0, y, [-0.107, -0.119, -0.118, -0.11, -0.107][i]), [0.75, 0.75, 0.72]))
  return mergeGeometries([ring, ...flaps, ...buttons])
}

function hand(fine: boolean) {
  const y = -0.27
  if (!fine) return [toned(new THREE.SphereGeometry(1, 7, 6).scale(0.02, 0.075, 0.036).translate(0, y - 0.045, 0))]
  return [
    toned(new THREE.SphereGeometry(1, 10, 8).scale(0.017, 0.05, 0.037).translate(0, y - 0.03, 0)),
    ...[-0.027, -0.009, 0.009, 0.026].map((z, i) => toned(rod(0.0088, [0, y - 0.062, z], [0.004, y - [0.112, 0.122, 0.116, 0.1][i], z * 1.05], 6))),
    toned(rod(0.0098, [0, y - 0.012, -0.03], [0.004, y - 0.062, -0.054], 6)),
  ]
}

const shoe = (sides: number) => mergeGeometries([
  loft([[-0.13, 0.03, 0.028, 0], [-0.1, 0.044, 0.04, -0.002], [-0.02, 0.042, 0.042, 0], [0.05, 0.038, 0.05, -0.012], [0.09, 0.03, 0.045, -0.014], [0.1, 0.01, 0.02, -0.01]], sides).rotateX(Math.PI / 2).translate(0, -0.418, -0.01),
  toned(new THREE.BoxGeometry(0.084, 0.018, 0.24).translate(0, -0.459, -0.028), [0.4, 0.4, 0.4]),
])

export function createParts(fine: boolean): Record<Part, THREE.BufferGeometry> {
  const n = fine ? 18 : 9, limb = fine ? 14 : 7
  const blob = (g: THREE.BufferGeometry) => toned(g)
  return {
    shirt: torso(false, n), blouse: torso(true, n), collar: collar(fine ? 16 : 8),
    head: head(fine), eyes: eyes(fine), short: hair(fine, 'short'), long: hair(fine, 'long'), bun: hair(fine, 'bun'),
    sleeve: loft([[-0.168, 0.036, 0.04, 0, 0.5], [-0.176, 0.05, 0.055, 0, 0.85], [-0.165, 0.051, 0.056], [-0.08, 0.049, 0.056], [-0.02, 0.047, 0.057], [0.008, 0.042, 0.053], [0.024, 0.032, 0.043], [0.034, 0.018, 0.026], [0.037, 0.003, 0.005]], limb),
    arm: loft([[-0.275, 0.034, 0.036, 0, 0.94], [-0.2, 0.038, 0.041], [-0.1, 0.042, 0.047], [0, 0.04, 0.045]], limb),
    forearm: mergeGeometries([loft([[-0.255, 0.021, 0.026], [-0.2, 0.024, 0.029], [-0.09, 0.035, 0.038], [-0.03, 0.035, 0.037], [0.02, 0.03, 0.032, 0, 0.94], [0.035, 0.008, 0.01]], limb), ...hand(fine)]),
    thigh: loft([[-0.45, 0.056, 0.06, 0, 0.92], [-0.3, 0.068, 0.073], [-0.12, 0.083, 0.09], [-0.05, 0.08, 0.086], [0, 0.076, 0.076], [0.05, 0.06, 0.06], [0.08, 0.03, 0.04]], limb),
    shin: loft([[-0.395, 0.052, 0.062, 0.004, 0.75], [-0.38, 0.053, 0.063, 0.004], [-0.2, 0.053, 0.063, 0.01], [-0.08, 0.056, 0.064, 0.008], [0.01, 0.055, 0.06], [0.05, 0.02, 0.03]], limb),
    bareShin: loft([[-0.4, 0.03, 0.034, 0.004], [-0.3, 0.034, 0.038, 0.008], [-0.16, 0.05, 0.055, 0.016], [-0.06, 0.047, 0.05, 0.006], [0.01, 0.048, 0.052], [0.05, 0.02, 0.03]], limb),
    shoe: shoe(fine ? 12 : 7),
    skirt: loft([[0.5, 0.215, 0.185, 0, 0.8], [0.52, 0.213, 0.183], [0.72, 0.182, 0.145], [0.8, 0.155, 0.112], [0.88, 0.145, 0.104], [0.97, 0.135, 0.098]], fine ? 40 : 14, (a, y) => 1 + 0.035 * Math.sin(a * 14) * step(0.95, 0.6, y)),
    bag: mergeGeometries([
      loft([[0.98, 0.12, 0.05, 0.165, 0.9], [1.0, 0.135, 0.065, 0.17], [1.14, 0.138, 0.07, 0.172], [1.28, 0.125, 0.058, 0.165], [1.33, 0.08, 0.035, 0.155], [1.335, 0.01, 0.01, 0.15]], n),
      blob(new THREE.CapsuleGeometry(0.07, 0.07, 3, 10).rotateZ(Math.PI / 2).scale(1, 0.75, 0.32).translate(0, 1.07, 0.24)),
      ...[-1, 1].flatMap((s) => [toned(rod(0.013, [s * 0.09, 1.38, 0.05], [s * 0.1, 1.33, -0.098], 6), [0.6, 0.6, 0.6]), toned(rod(0.013, [s * 0.1, 1.33, -0.098], [s * 0.125, 1.1, -0.085], 6), [0.6, 0.6, 0.6])]),
    ]),
    cap: mergeGeometries([
      onSkull(fine ? 26 : 12, fine ? 18 : 10, (x, y, z) => skull(x, Math.max(y, 0.36), z, 0.017), () => WHITE),
      blob(new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.075, 0.014, 0.085).rotateX(-0.12).translate(0, 1.618, -0.115)), blob(ball(0.007, 0, 1.722, 0, 6, 5)),
    ]),
    glasses: mergeGeometries([-1, 1].flatMap((s) => {
      const [x, y, z] = onFace(s * 0.385, 0.085, 0.016)
      return [toned(new THREE.TorusGeometry(0.019, 0.0018, 5, 18).scale(1.1, 0.85, 1).translate(x, y, z)), toned(rod(0.0016, [x + s * 0.02, y, z], [s * 0.08, y + 0.004, 0.02], 4)), toned(rod(0.0016, [0, y + 0.004, z - 0.004], [s * 0.012, y + 0.003, z], 4))]
    })),
    bill: toned(new THREE.BoxGeometry(0.004, 0.066, 0.16).translate(0.012, -0.36, -0.05)),
  }
}
