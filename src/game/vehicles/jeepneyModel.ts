import * as THREE from 'three'
import { headlightPool, poolMaterial } from '../environment/lightPools.ts'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { boardTexture, headerTexture } from '../environment/textures.ts'
import { artTexture, garlandBeads, partyLights, starShape, trumpet } from './decorations.ts'

export interface JeepneyLook { body: string; accent: string; name: string; route: string; via: string; signBack: string; signInk: string; rims: string; seats: string; art: string; ornament: string; extras: string[] }

export const DRIVER_EYE = new THREE.Vector3(-0.42, 1.98, -0.32)
export type MirrorName = 'left' | 'inside' | 'right'
export const MIRRORS: Record<MirrorName, { at: number[]; turn: number; size: number[] }> = {
  left: { at: [-1.24, 1.96, -1.16], turn: 0.35, size: [0.26, 0.4] },
  inside: { at: [-0.24, 2.17, -0.96], turn: -0.2, size: [0.36, 0.13] },
  right: { at: [1.24, 1.96, -1.16], turn: -0.35, size: [0.26, 0.4] },
}
const WHEEL_RADIUS = 0.5
const FRONT_AXLE = -1.75, REAR_AXLE = 1.45

type Paint = 'body' | 'accent' | 'silver' | 'chrome' | 'black' | 'vinyl' | 'glass' | 'seat' | 'light' | 'orangeLeft' | 'orangeRight' | 'red' | 'rims' | 'white'

const v3 = (points: number[][]) => points.map(([x, y, z]) => new THREE.Vector3(x, y, z))

function extrude(shape: THREE.Shape, depth: number, bevel = 0) {
  return new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 14, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 })
}

function roundedPanel(w: number, h: number, top: number, bottom: number) {
  const s = new THREE.Shape()
  const x = w / 2
  s.moveTo(-x + bottom, 0)
  s.lineTo(x - bottom, 0)
  s.quadraticCurveTo(x, 0, x, bottom)
  s.lineTo(x, h - top)
  s.quadraticCurveTo(x, h, x - top, h)
  s.lineTo(-x + top, h)
  s.quadraticCurveTo(-x, h, -x, h - top)
  s.lineTo(-x, bottom)
  s.quadraticCurveTo(-x, 0, -x + bottom, 0)
  return s
}

function hoodSection(grow = 0) {
  const s = new THREE.Shape()
  const w = 0.78 + grow, h = 1.44 + grow
  s.moveTo(-w, 0.62)
  s.lineTo(-w, 1.02)
  s.quadraticCurveTo(-w, h, -0.36, h)
  s.lineTo(0.36, h)
  s.quadraticCurveTo(w, h, w, 1.02)
  s.lineTo(w, 0.62)
  return s
}

function arch(inner: number, outer: number, width: number) {
  const s = new THREE.Shape()
  s.absarc(0, 0, outer, -0.1, Math.PI + 0.1, false)
  s.absarc(0, 0, inner, Math.PI + 0.1, -0.1, true)
  return extrude(s, width - 0.06, 0.03).rotateY(Math.PI / 2).translate(-width / 2 + 0.03, 0, 0)
}

const TYRE = new THREE.LatheGeometry(
  [[0.31, -0.16], [0.43, -0.17], [0.48, -0.13], [0.5, -0.07], [0.5, 0.07], [0.48, 0.13], [0.43, 0.17], [0.31, 0.16]].map(([r, y]) => new THREE.Vector2(r, y)), 30,
).rotateZ(Math.PI / 2)

export function createJeepney(look: JeepneyLook) {
  const standard = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)
  const materials: Record<Paint, THREE.MeshStandardMaterial> = {
    body: standard({ color: look.body, roughness: 0.32, metalness: 0.3 }),
    accent: standard({ color: look.accent, roughness: 0.32, metalness: 0.3 }),
    silver: standard({ color: '#c9cdd0', roughness: 0.38, metalness: 0.75 }),
    chrome: standard({ color: '#eceff1', roughness: 0.13, metalness: 1 }),
    black: standard({ color: '#1b1c1f', roughness: 0.5, side: THREE.DoubleSide }),
    vinyl: standard({ color: '#26272b', roughness: 0.75 }),
    glass: standard({ color: '#cfe8ee', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.14, depthWrite: false }),
    seat: standard({ color: look.seats, roughness: 0.6 }),
    rims: standard({ color: look.rims, roughness: 0.2, metalness: look.rims === '#2a2b2f' ? 0.4 : 0.9 }),
    white: standard({ color: '#fbf8ee', roughness: 0.7 }),
    light: standard({ color: '#fffdf0', roughness: 0.2, emissive: '#fff6d6', emissiveIntensity: 0.55 }),
    orangeLeft: standard({ color: '#ff6a13', roughness: 0.3, emissive: '#ff5a00', emissiveIntensity: 0.35 }),
    orangeRight: standard({ color: '#ff6a13', roughness: 0.3, emissive: '#ff5a00', emissiveIntensity: 0.35 }),
    red: standard({ color: '#c01020', roughness: 0.3, emissive: '#ff1020', emissiveIntensity: 0.1 }),
  }
  const parts = new Map<Paint, THREE.BufferGeometry[]>()
  const add = (paint: Paint, g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => {
    const flat = (g.index ? g.toNonIndexed() : g).translate(x, y, z)
    parts.set(paint, [...(parts.get(paint) ?? []), flat])
  }
  const box = (paint: Paint, w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) =>
    add(paint, new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < 0.15 ? 1 : 2, Math.min(w, h, d) * 0.3).rotateX(tilt), x, y, z)
  const pipe = (paint: Paint, r: number, points: number[][], closed = false) =>
    add(paint, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v3(points), closed, 'catmullrom', 0.2), points.length * 5, r, 6, closed))
  const disc = (paint: Paint, r: number, depth: number, x: number, y: number, z: number) =>
    add(paint, new THREE.CylinderGeometry(r, r, depth, 22).rotateX(Math.PI / 2), x, y, z)

  box('black', 1.3, 0.18, 5.2, 0, 0.5, 0)
  add('body', extrude(hoodSection(), 1.42), 0, 0, -2.48)
  add('silver', extrude(hoodSection(-0.03), 0.05), 0, 0, -2.53)
  add('accent', extrude(hoodSection(0.012), 0.2), 0, 0, -1.3)
  for (const x of [-0.36, 0.36]) box('chrome', 0.2, 0.03, 0.1, x, 1.46, -1.32)

  const outline = (points: number[][]) => points.map(([x, y]) => new THREE.Vector2(x, y))
  const surround = new THREE.Shape(outline([[-0.32, 0.6], [0.32, 0.6], [0.32, 1.42], [0, 1.54], [-0.32, 1.42]]))
  surround.holes.push(new THREE.Path(outline([[-0.23, 0.68], [-0.23, 1.3], [0.23, 1.3], [0.23, 0.68]])))
  add('accent', extrude(surround, 0.14, 0.015), 0, 0, -2.69)
  box('black', 0.5, 0.68, 0.03, 0, 1, -2.55)
  for (let i = 0; i < 7; i++) add('chrome', new THREE.CapsuleGeometry(0.027, 0.56, 4, 8), -0.195 + i * 0.065, 0.99, -2.64)
  add('chrome', new THREE.SphereGeometry(0.07, 16, 10).scale(1.3, 0.7, 0.3), 0, 1.4, -2.71)

  const horse = new THREE.Shape()
  horse.setFromPoints(outline([
    [-0.2, 0.17], [-0.16, 0.24], [-0.1, 0.27], [-0.03, 0.2], [0.09, 0.19], [0.16, 0.2], [0.27, 0.23], [0.19, 0.16], [0.16, 0.12],
    [0.24, 0.07], [0.25, 0], [0.22, 0.05], [0.13, 0.09], [0.15, 0.02], [0.12, 0], [0.09, 0.1], [-0.03, 0.1],
    [-0.12, 0.05], [-0.09, -0.01], [-0.13, 0], [-0.16, 0.06], [-0.07, 0.12], [-0.16, 0.11], [-0.22, 0.05], [-0.2, 0.12], [-0.09, 0.16], [-0.12, 0.2], [-0.18, 0.14],
  ]))
  const horses: Record<string, number[]> = { horse: [0], horses: [-0.24, 0.24] }
  for (const x of horses[look.ornament] ?? []) add('chrome', extrude(horse, 0.03, 0.008).rotateY(-Math.PI / 2), x, 1.6, -2.5)
  if (look.ornament === 'star') add('chrome', extrude(starShape(), 0.03, 0.01), 0, 1.72, -2.5)
  for (const x of horses[look.ornament] ?? (look.ornament === 'star' ? [0] : [])) add('chrome', new THREE.CylinderGeometry(0.01, 0.014, 0.2, 8), x, 1.6, -2.48)

  box('body', 2.12, 0.42, 0.26, 0, 0.55, -2.82)
  box('black', 2.16, 0.09, 0.34, 0, 0.31, -2.82)
  pipe('chrome', 0.028, [[-0.86, 0.84, -2.98], [0.86, 0.84, -2.98], [0.94, 0.95, -2.95], [0.86, 1.07, -2.98], [-0.86, 1.07, -2.98], [-0.94, 0.95, -2.95]], true)
  pipe('chrome', 0.024, [[-0.92, 0.955, -2.97], [0, 0.955, -2.99], [0.92, 0.955, -2.97]])

  for (const side of [-1, 1]) {
    const orange = side < 0 ? 'orangeLeft' : 'orangeRight'
    box('black', 0.13, 0.42, 0.12, side * 0.4, 0.96, -3.02, -0.14)
    box('black', 0.13, 0.46, 0.12, side * 0.4, 0.6, -3.01, 0.14)
    pipe('chrome', 0.022, [[side * 1, 0.7, -2.84], [side * 1, 1.02, -2.84], [side * 1, 1.36, -2.84]])
    add(orange, new THREE.CapsuleGeometry(0.06, 0.09, 6, 14), side * 1, 1.46, -2.84)
    disc(orange, 0.06, 0.05, side * 0.52, 0.8, -2.55)

    add('black', extrude(roundedPanel(0.38, 0.34, 0.09, 0.09), 0.05, 0.012), side * 0.53, 0.93, -2.58)
    add('light', extrude(roundedPanel(0.31, 0.27, 0.07, 0.07), 0.05, 0.01), side * 0.53, 0.965, -2.61)

    add('black', arch(0.57, 0.68, 0.48), side * 0.92, WHEEL_RADIUS, FRONT_AXLE)
    box('body', 0.46, 0.07, 1.2, side * 0.92, 1.2, -1.76)
    pipe('chrome', 0.016, [[side * 0.94, 1.2, -2.15], [side * 0.94, 1.3, -2.15], [side * 0.94, 1.36, -2.15]])
    disc('black', 0.135, 0.07, side * 0.94, 1.46, -2.15)
    disc('light', 0.115, 0.03, side * 0.94, 1.46, -2.2)

    box('black', 0.44, 0.16, 1.75, side * 0.92, 0.45, -0.3)
    box('body', 0.4, 0.07, 1.6, side * 0.92, 0.55, -0.3)
    box('black', 0.42, 0.12, 0.75, side * 0.92, 0.86, -1.05, 0.98)
    box('body', 0.07, 0.62, 1.05, side * 0.93, 0.92, -0.5)

    add('black', arch(0.56, 0.74, 0.3), side * 1, WHEEL_RADIUS, REAR_AXLE)
    box('silver', 0.06, 0.72, 2.62, side * 0.93, 1.02, 1.4)
    box('body', 0.09, 0.36, 2.66, side * 0.94, 1.5, 1.4)
    box('black', 0.03, 0.27, 2.2, side * 0.99, 1.5, 1.4)
    for (const [z, d] of [[0.17, 0.22], [1.05, 0.09], [1.8, 0.09], [2.58, 0.3]]) box('body', 0.08, 0.86, d, side * 0.94, 2, z)
    box('body', 0.08, 0.16, 3.7, side * 0.94, 2.33, 0.88)
    box('chrome', 0.03, 0.04, 2.3, side * 0.95, 1.71, 1.4)
    box('black', 0.14, 0.26, 0.72, side * 0.93, 0.6, 2.38)

    box('silver', 0.05, 0.2, 3.9, side * 1.05, 2.43, 0.85)
    pipe('chrome', 0.028, [[side * 0.93, 1.5, -1.12], [side * 1.02, 1.58, -1.14], [side * 1.04, 1.75, -1.14], [side * 1.04, 2.36, -1.14]])
    pipe('chrome', 0.018, [[side * 1.04, 1.98, -1.14], [side * 1.12, 1.98, -1.14]])

    box('seat', 0.4, 0.12, 2.3, side * 0.68, 1.08, 1.4)
    box('seat', 0.08, 0.36, 2.3, side * 0.86, 1.36, 1.4)
    box('black', 0.34, 0.34, 2.2, side * 0.7, 0.85, 1.4)
    pipe('chrome', 0.02, [[side * 0.36, 2.28, 0.2], [side * 0.36, 2.26, 1.4], [side * 0.36, 2.28, 2.6]])

    box('body', 0.5, 1.72, 0.07, side * 0.7, 1.5, 2.72)
    disc('red', 0.09, 0.05, side * 0.74, 1.3, 2.77)
    disc(orange, 0.065, 0.05, side * 0.74, 1.08, 2.77)
    box('seat', 0.5, 0.14, 0.48, side * 0.42, 1.12, -0.18)
    box('black', 0.5, 0.62, 0.12, side * 0.42, 1.5, 0.06)
    box('black', 0.3, 0.2, 0.1, side * 0.42, 1.93, 0.08)
  }

  box('body', 1.94, 0.82, 0.08, 0, 1.22, -1.06)
  for (const x of [-0.89, 0.89]) box('body', 0.18, 0.85, 0.1, x, 1.99, -1.07)
  box('body', 1.94, 0.12, 0.1, 0, 2.35, -1.07)
  const rubber = roundedPanel(1.66, 0.7, 0.1, 0.1)
  rubber.holes.push(new THREE.Path(roundedPanel(1.56, 0.6, 0.08, 0.08).getPoints(6).map((p) => new THREE.Vector2(p.x, p.y + 0.05))))
  add('black', extrude(rubber, 0.06), 0, 1.62, -1.15)
  box('glass', 1.6, 0.62, 0.012, 0, 1.97, -1.1)
  pipe('black', 0.009, [[-0.1, 2.32, -1.17], [0.12, 2.18, -1.17], [0.36, 2.02, -1.16]])

  add('accent', extrude(roundedPanel(2.16, 0.62, 0.2, 0.05), 0.42, 0.02), 0, 2.34, -1.5)
  const roof = roundedPanel(2.08, 0.4, 0.26, 0.04)
  add('vinyl', extrude(roof, 3.7, 0.05), 0, 2.45, -1)
  box('silver', 2.14, 0.2, 0.05, 0, 2.43, 2.79)
  box('body', 1.94, 0.04, 3.7, 0, 2.4, 0.88)
  box('black', 1.86, 0.06, 3.8, 0, 0.66, 0.82)
  pipe('chrome', 0.024, [[-0.62, 0.62, 2.75], [-0.62, 0.62, 3.1], [0.62, 0.62, 3.1], [0.62, 0.62, 2.75]])
  for (const z of [2.86, 2.94, 3.02]) box('chrome', 1.2, 0.02, 0.03, 0, 0.62, z)
  for (const x of [-0.44, 0.44]) pipe('chrome', 0.022, [[x, 0.7, 2.78], [x, 1.5, 2.8], [x, 2.25, 2.78]])
  pipe('chrome', 0.055, [[-0.72, 0.36, 2.2], [-0.74, 0.36, 2.7], [-0.78, 0.38, 3.05]])

  for (const { at: [x, y, z], turn, size: [w, h] } of Object.values(MIRRORS)) add('black', new RoundedBoxGeometry(w + 0.04, h + 0.04, 0.08, 2, 0.03).rotateY(turn), x, y, z)
  pipe('chrome', 0.012, [[-0.24, 2.32, -1.02], [-0.24, 2.26, -1.01], [-0.24, 2.18, -0.99]])

  box('black', 1.8, 0.2, 0.3, 0, 1.52, -0.88)
  for (const x of [-0.58, -0.42, -0.26]) {
    disc('chrome', 0.062, 0.03, x, 1.55, -0.73)
    disc('light', 0.05, 0.034, x, 1.55, -0.728)
  }
  pipe('chrome', 0.016, [[0, 0.7, -0.6], [0, 1, -0.6], [0.02, 1.28, -0.56]])
  add('black', new THREE.SphereGeometry(0.05, 12, 8), 0.02, 1.32, -0.55)

  const has = (extra: string) => look.extras.includes(extra)
  if (has('rack')) {
    pipe('chrome', 0.024, [[-0.8, 3.06, -0.75], [0.8, 3.06, -0.75], [0.86, 3.06, -0.7], [0.86, 3.06, 2.4], [0.8, 3.06, 2.45], [-0.8, 3.06, 2.45], [-0.86, 3.06, 2.4], [-0.86, 3.06, -0.7]], true)
    for (let z = -0.7; z < 2.5; z += 0.62) {
      box('chrome', 1.7, 0.025, 0.035, 0, 2.93, z)
      for (const x of [-0.86, 0.86]) box('chrome', 0.025, 0.34, 0.025, x, 2.9, z)
    }
  }
  if (has('horns')) for (const [x, length] of [[-0.3, 0.62], [-0.1, 0.78], [0.1, 0.7], [0.3, 0.54]]) {
    add('chrome', trumpet(length), x, 3.07, -0.72)
    box('chrome', 0.03, 0.22, 0.03, x, 2.96, -0.95)
  }
  if (has('antennas')) for (const side of [-1, 1]) {
    pipe('chrome', 0.009, [[side * 1.05, 1.22, -1.55], [side * 1.12, 2.3, -1.6], [side * 1.24, 3.3, -1.5]])
    for (const [y, x, paint] of [[2.95, 1.2, 'accent'], [2.72, 1.17, 'white'], [2.49, 1.145, 'body']] as const) box(paint, 0.012, 0.09, 0.3, side * x, y, -1.4)
  }
  if (has('garland')) {
    for (const bead of garlandBeads()) add('white', bead)
    box('accent', 0.018, 0.07, 0.01, -0.24, 1.92, -0.95)
  }

  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const disposables: { dispose(): void }[] = Object.values(materials)
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = body) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = m !== materials.glass
    o.receiveShadow = true
    o.renderOrder = -1
    parent.add(o)
    disposables.push(g)
    return o
  }
  for (const [paint, list] of parts) mesh(mergeGeometries(list), materials[paint])

  const printed = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, turn: number) => {
    const material = standard({ map, roughness: 0.4, transparent: true })
    const o = mesh(new THREE.PlaneGeometry(w, h), material)
    o.castShadow = false
    o.position.set(x, y, z)
    o.rotation.y = turn
    disposables.push(map, material)
  }
  if (look.art !== 'plain') for (const side of [-1, 1]) {
    printed(artTexture(look.art, look.accent, look.body, 1024, 280), 2.58, 0.7, side * 0.964, 1.02, 1.4, (side * Math.PI) / 2)
    printed(artTexture(look.art, look.accent, look.body, 2048, 104), 3.86, 0.19, side * 1.078, 2.43, 0.85, (side * Math.PI) / 2)
  }
  const bulbs = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  if (has('lights')) mesh(partyLights(), bulbs).castShadow = false
  disposables.push(bulbs)
  printed(headerTexture(look.name, look.body), 1.9, 0.56, 0, 2.65, -1.53, Math.PI)
  printed(boardTexture(look.via, look.signBack, look.signInk, 1400, 130), 1.92, 0.178, 0, 1.53, -1.112, Math.PI)
  printed(boardTexture('BTG 2026', '#f3c93a', '#1b1c1f', 512, 220), 0.5, 0.215, 0, 0.56, -2.96, Math.PI)
  printed(boardTexture(look.route, look.signBack, look.signInk, 1024, 190), 0.98, 0.18, 0, 2.33, 2.83, 0)
  for (const side of [-1, 1]) printed(boardTexture(look.route, look.signBack, look.signInk, 1400, 150), 2.14, 0.23, side * 1.008, 1.5, 1.4, (side * Math.PI) / 2)

  const wheel = (parent: THREE.Object3D) => {
    mesh(TYRE.clone(), materials.black, parent)
    const rim = (r: number, w: number, m: THREE.Material) => mesh(new THREE.CylinderGeometry(r, r, w, 26, 1, m === materials.rims).rotateZ(Math.PI / 2), m, parent)
    rim(0.32, 0.31, materials.rims)
    for (const x of [-0.14, 0.14]) mesh(new THREE.TorusGeometry(0.3, 0.032, 8, 30).rotateY(Math.PI / 2).translate(x, 0, 0), materials.rims, parent)
    rim(0.31, 0.16, materials.black)
    rim(0.075, 0.27, materials.rims)
    const spokes = Array.from({ length: 5 }, (_, i) => new RoundedBoxGeometry(0.25, 0.27, 0.075, 1, 0.02).translate(0, 0.17, 0).rotateX((i * Math.PI * 2) / 5))
    mesh(mergeGeometries(spokes), materials.rims, parent)
  }
  const wheels = [[-0.88, FRONT_AXLE], [0.88, FRONT_AXLE], [-0.88, REAR_AXLE], [0.88, REAR_AXLE]].map(([x, z]) => {
    const hub = new THREE.Group()
    hub.position.set(x, WHEEL_RADIUS, z)
    hub.rotation.order = 'YXZ'
    wheel(hub)
    root.add(hub)
    return hub
  })
  const spare = new THREE.Group()
  spare.position.set(-1.08, 1.06, -0.38)
  wheel(spare)
  body.add(spare)

  const column = new THREE.Group()
  column.position.set(-0.42, 1.6, -0.62)
  column.rotation.x = -0.45
  const steering = new THREE.Group()
  column.add(steering)
  mesh(new THREE.TorusGeometry(0.19, 0.018, 10, 32), materials.black, steering)
  for (const a of [0, 2.1, 4.2]) {
    const spoke = mesh(new THREE.BoxGeometry(0.19, 0.025, 0.012), materials.chrome, steering)
    spoke.position.set(Math.cos(a - 1.57) * 0.095, Math.sin(a - 1.57) * 0.095, 0)
    spoke.rotation.z = a - 1.57
  }
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14).rotateX(Math.PI / 2), materials.chrome, steering)
  body.add(column)

  const beam = new THREE.SpotLight('#fff1cf', 0, 70, 0.62, 0.7, 1.1)
  beam.position.set(0, 1.35, -2.4)
  beam.target.position.set(0, -0.6, -16)
  const cabin = new THREE.PointLight('#ffdca8', 0, 4.5, 1.6)
  cabin.position.set(0, 2.2, 0.9)
  body.add(beam, beam.target, cabin)
  const glow = poolMaterial()
  const pool = new THREE.Mesh(headlightPool().scale(1.5, 1, 1.5), glow)
  pool.position.set(0, 0.06, 0.5)
  root.add(pool)
  disposables.push(glow, pool.geometry)

  let spin = 0
  return {
    root,
    body,
    cabin,
    animate(speed: number, steer: number, braking: boolean, signal: number, lights: boolean, night: number, dt: number) {
      spin -= (speed * dt) / WHEEL_RADIUS
      wheels.forEach((w, i) => w.rotation.set(spin, i < 2 ? -steer : 0, 0))
      steering.rotation.z = -steer * 5
      materials.red.emissiveIntensity = braking ? 2.2 : lights ? 0.8 : 0.1
      materials.light.emissiveIntensity = lights ? 2.6 : 0.55 * (1 - night)
      bulbs.color.setScalar(lights ? 1.25 : 0.5)
      glow.visible = lights
      glow.opacity = night * 0.75
      beam.intensity = lights ? 38 * Math.max(0.25, night) : 0
      cabin.intensity = night * 2.2
      materials.orangeLeft.emissiveIntensity = signal < 0 ? 3 : 0.35
      materials.orangeRight.emissiveIntensity = signal > 0 ? 3 : 0.35
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  }
}
