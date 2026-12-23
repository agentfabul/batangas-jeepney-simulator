import * as THREE from 'three'
import type { ChunkArea, ChunkSign, MapChunk, RoadClass } from '../../types/map.ts'
import { brandStyle } from './brands.ts'
import { addBuilding } from './buildings.ts'
import type { Climate } from './climate.ts'
import { poolMaterial, streetLight } from './lightPools.ts'
import { MeshBuilder } from './meshBuilder.ts'
import { bananaPlant, broadleafTree, coconutTree, distantBroadleaf, distantCoconut, streetLamp, utilityPole } from './nature.ts'
import { boardTexture, nameAtlas, noiseTexture, roofTexture, shopSignTexture, wallTexture } from './textures.ts'

export const ROAD_Y = 0.09
const AREA_Y = 0.02
const SIDEWALK_Y = 0.05
const PAINT_Y = 0.115
const SIDEWALK = 1.5

const color = (hex: string) => new THREE.Color(hex)
export const GRASS = color('#6f9e3f'), TOWN = color('#ad9c78')
const WHITE = color('#f3f1e6'), YELLOW = color('#f2b51c'), PAVEMENT = color('#bdb4a1')
const ROAD: Record<RoadClass, THREE.Color> = {
  trunk: color('#535457'), primary: color('#57585b'), secondary: color('#5d5e60'), tertiary: color('#656566'),
  minor: color('#7d7b75'), service: color('#89857b'), foot: color('#c2ae8c'),
}
const ROAD_ORDER = Object.keys(ROAD)
const AREA: Record<ChunkArea['k'], THREE.Color> = {
  field: color('#a9bd4c'), water: color('#3f86a3'), park: color('#6fae4a'), pitch: color('#4b8f72'), paved: color('#b3a88f'), cemetery: color('#8fb06a'),
}
const SIGN_STYLE: Record<Exclude<ChunkSign['t'], 'brand'>, [string, string]> = {
  school: ['#14532d', '#ffffff'], church: ['#5b2333', '#f7e7c1'], civic: ['#1c3f94', '#ffffff'], market: ['#b45309', '#ffffff'],
  hospital: ['#ffffff', '#b00020'], terminal: ['#ffc21a', '#14171f'], park: ['#2f6b2c', '#ffffff'],
}

const damp = { wet: { value: 0 }, shine: { value: new THREE.Color() } }

function wettable(material: THREE.MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, damp)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float wet;
uniform vec3 shine;`).replace('#include <opaque_fragment>', `
float puddle = smoothstep(0.1, 0.5, sin(vMapUv.x * 1.7 + sin(vMapUv.y * 1.1)) * sin(vMapUv.y * 1.3 + sin(vMapUv.x * 0.7)));
float graze = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);
outgoingLight = mix(outgoingLight, outgoingLight * (0.62 - puddle * 0.12) + shine * graze * (0.35 + puddle * 0.45), wet);
#include <opaque_fragment>`)
  }
  return material
}

const signGlow = new Set<THREE.MeshLambertMaterial>()
const board = (map: THREE.Texture) => {
  const material = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0 })
  signGlow.add(material)
  return material
}

export function applyClimate({ dark, night, wet, haze }: Climate) {
  damp.wet.value = wet
  damp.shine.value.copy(haze)
  if (!assets) return
  assets.walls.emissiveIntensity = night * 1.1
  assets.signs.emissiveIntensity = dark * 0.5
  assets.pools.visible = dark > 0.3
  assets.pools.opacity = Math.max(0, dark - 0.3) * (0.75 + wet * 0.3)
  for (const m of signGlow) m.emissiveIntensity = dark * 0.6
}

function createAssets() {
  const shopSigns = shopSignTexture()
  const lambert = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o })
  return {
    ground: lambert({ map: noiseTexture('#eeeeee', 0.14, 0.09) }),
    road: wettable(lambert({ map: noiseTexture('#eeeeee', 0.12, 0.12) })),
    paint: lambert({}),
    walls: lambert({ ...wallTexture(), emissive: '#ffd9a0', emissiveIntensity: 0 }),
    roofs: lambert({ map: roofTexture(), side: THREE.DoubleSide }),
    signs: lambert({ map: shopSigns, emissiveMap: shopSigns, emissive: '#ffffff', emissiveIntensity: 0 }),
    pools: poolMaterial(),
    leaves: lambert({ side: THREE.DoubleSide }),
    solid: lambert({}),
    wires: new THREE.LineBasicMaterial({ color: '#23262b' }),
    trees: [broadleafTree(), coconutTree(), bananaPlant()],
    distantTrees: [distantBroadleaf(), distantCoconut()],
    pole: utilityPole(),
    lamp: streetLamp(),
    lampLight: streetLight(),
    board: new THREE.PlaneGeometry(3.4, 0.66),
    post: new THREE.BoxGeometry(0.09, 2.6, 0.09),
    steel: new THREE.MeshLambertMaterial({ color: '#69747a' }),
  }
}

let assets: ReturnType<typeof createAssets> | undefined

function instances(geometry: THREE.BufferGeometry, material: THREE.Material, items: { x: number; z: number; angle: number; scale?: number }[], shadow: boolean) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  items.forEach(({ x, z, angle, scale = 1 }, i) =>
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, -angle), new THREE.Vector3(scale, scale, scale))))
  mesh.castShadow = shadow
  mesh.computeBoundingSphere()
  return mesh
}

function every(list: number[], size: number) {
  return Array.from({ length: list.length / size }, (_, i) => list.slice(i * size, i * size + size))
}

function wires(poles: number[]) {
  const points: number[] = []
  for (const [ax, az, bx, bz] of every(poles, 4)) {
    const l = Math.hypot(bx - ax, bz - az)
    if (l === 0) continue
    const nx = -(bz - az) / l, nz = (bx - ax) / l
    for (const [side, y, sag] of [[0.8, 7.8, 0.5], [0, 7.8, 0.6], [-0.8, 7.8, 0.5], [0.1, 6, 0.7], [0.15, 5.8, 1], [0.1, 5.6, 0.8]]) {
      const at = (t: number) => [ax + (bx - ax) * t + nx * side, y - sag * 4 * t * (1 - t), az + (bz - az) * t + nz * side]
      for (let i = 0; i < 6; i++) points.push(...at(i / 6), ...at((i + 1) / 6))
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
}

export function buildChunk(key: string, chunk: MapChunk, size: number, shadows: boolean) {
  assets ??= createAssets()
  const a = assets
  const group = new THREE.Group(), near = new THREE.Group(), far = new THREE.Group()
  group.add(near, far)
  const owned: { dispose(): void }[] = []
  const [cx, cz] = key.split('_').map(Number)

  const add = (b: MeshBuilder, material: THREE.Material, cast: boolean, parent = group, order = 0) => {
    if (b.empty) return
    const geometry = b.build()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = cast && shadows
    mesh.receiveShadow = shadows
    mesh.renderOrder = order
    parent.add(mesh)
    owned.push(geometry)
  }

  const ground = new THREE.PlaneGeometry(size, size, 8, 8).rotateX(-Math.PI / 2).translate((cx + 0.5) * size, 0, (cz + 0.5) * size)
  const p = ground.attributes.position
  const colors: number[] = [], uv: number[] = [], c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / size - cx, v = p.getZ(i) / size - cz
    const built = (chunk.g[0] * (1 - u) + chunk.g[1] * u) * (1 - v) + (chunk.g[2] * (1 - u) + chunk.g[3] * u) * v
    c.lerpColors(GRASS, TOWN, built * 0.9).toArray(colors, i * 3)
    uv.push(p.getX(i) / 9, p.getZ(i) / 9)
  }
  ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  ground.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const groundMesh = new THREE.Mesh(ground, a.ground)
  groundMesh.receiveShadow = shadows
  groundMesh.renderOrder = 2
  group.add(groundMesh)
  owned.push(ground)

  const surface = new MeshBuilder()
  for (const area of chunk.areas) surface.polygon(area.p, area.k === 'paved' ? AREA_Y - 0.008 : AREA_Y, AREA[area.k], 1 / 7)
  for (const r of chunk.roads) {
    if (r.c !== 'foot' && r.c !== 'service') surface.strip(r.p, r.w / 2 + (r.c === 'minor' ? 0.5 : SIDEWALK), SIDEWALK_Y, PAVEMENT, 1 / 5)
    surface.strip(r.p, r.w / 2, ROAD_Y - ROAD_ORDER.indexOf(r.c) * 0.003, ROAD[r.c], 1 / 6)
  }
  add(surface, a.road, false, group, 1)

  const paint = new MeshBuilder()
  const stroke = (x1: number, z1: number, x2: number, z2: number, half: number, col: THREE.Color) => {
    const l = Math.hypot(x2 - x1, z2 - z1) || 1
    const nx = -(z2 - z1) / l, nz = (x2 - x1) / l
    paint.strip([x1, z1, nx, nz, x2, z2, nx, nz], half, PAINT_Y, col)
  }
  for (const [x1, z1, x2, z2, yellow] of every(chunk.dashes, 5)) stroke(x1, z1, x2, z2, 0.07, yellow ? YELLOW : WHITE)
  for (const [x, z, angle, width] of every(chunk.crossings, 4)) {
    const fx = Math.sin(angle), fz = -Math.cos(angle)
    for (let o = -width / 2 + 0.5; o < width / 2 - 0.2; o += 0.95) {
      const sx = x + Math.cos(angle) * o, sz = z + Math.sin(angle) * o
      stroke(sx - fx * 1.4, sz - fz * 1.4, sx + fx * 1.4, sz + fz * 1.4, 0.23, WHITE)
    }
  }
  add(paint, a.paint, false, near)

  const names = [...new Set(chunk.buildings.flatMap((b) => b.n ?? []))]
  const atlas = names.length ? nameAtlas(names, brandStyle) : undefined
  const meshes = { walls: new MeshBuilder(), roofs: new MeshBuilder(), signs: new MeshBuilder(), names: new MeshBuilder(), cell: atlas?.cell ?? (() => [0, 0, 0, 0] as [number, number, number, number]) }
  for (const b of chunk.buildings) addBuilding(meshes, b)
  add(meshes.walls, a.walls, true)
  add(meshes.roofs, a.roofs, true)
  add(meshes.signs, a.signs, false, near)
  if (atlas) {
    const material = board(atlas.map)
    add(meshes.names, material, false)
    owned.push(atlas.map, material)
  }

  const place = (geometry: THREE.BufferGeometry, material: THREE.Material, items: Parameters<typeof instances>[2], parent = near) => {
    if (!items.length) return
    const mesh = instances(geometry, material, items, shadows && parent === near)
    parent.add(mesh)
    owned.push(mesh)
  }
  const trees = every(chunk.trees, 4)
  const treesOf = (kind: number) => trees.filter((t) => t[0] === kind).map(([, x, z, scale]) => ({ x, z, scale, angle: x + z }))
  a.trees.forEach((g, kind) => place(g, a.leaves, treesOf(kind)))
  a.distantTrees.forEach((g, kind) => place(g, a.leaves, treesOf(kind), far))
  place(a.pole, a.solid, every(chunk.poles, 4).map(([x, z, bx, bz]) => ({ x, z, angle: Math.atan2(bz - z, bx - x) + Math.PI / 2 })))
  const lamps = every(chunk.lamps, 3).map(([x, z, angle]) => ({ x, z, angle }))
  place(a.lamp, a.solid, lamps)
  if (lamps.length) {
    const mesh = instances(a.lampLight, a.pools, lamps, false)
    near.add(mesh)
    owned.push(mesh)
  }

  const lines = wires(chunk.poles)
  near.add(new THREE.LineSegments(lines, a.wires))
  owned.push(lines)

  for (const s of chunk.signs) {
    const map = boardTexture(s.n.toUpperCase(), ...(s.t === 'brand' ? brandStyle(s.n) : SIGN_STYLE[s.t]))
    const material = board(map)
    const sign = new THREE.Group()
    for (const turn of [0, Math.PI]) {
      const face = new THREE.Mesh(a.board, material)
      face.position.set(0, 2.9, turn ? -0.06 : 0.06)
      face.rotation.y = turn
      sign.add(face)
    }
    for (const x of [-1.4, 1.4]) {
      const post = new THREE.Mesh(a.post, a.steel)
      post.position.set(x, 1.3, 0)
      sign.add(post)
    }
    sign.position.set(s.x, 0, s.z)
    sign.rotation.y = -s.a + 0.5
    near.add(sign)
    owned.push(map, material)
  }

  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix() })
  const setNear = (close: boolean) => {
    near.visible = close
    far.visible = !close
  }
  return { group, setNear, dispose: () => owned.forEach((o) => { signGlow.delete(o as THREE.MeshLambertMaterial); o.dispose() }) }
}
