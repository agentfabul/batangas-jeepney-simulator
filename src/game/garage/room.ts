import * as THREE from 'three'
import { boardTexture, noiseTexture } from '../environment/textures.ts'

const HALF = 12, HEIGHT = 7
const FLAGS = ['#c4161c', '#ffc21a', '#1c3f94', '#1f8a4c', '#fffaec']

export function createRoom() {
  const root = new THREE.Group()
  const owned: { dispose(): void }[] = []
  const paint = (color: string, more: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...more })
    owned.push(m)
    return m
  }
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn = 0) => {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    o.rotation.y = turn
    o.receiveShadow = true
    owned.push(g)
    root.add(o)
    return o
  }
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, turn = 0) => put(new THREE.BoxGeometry(w, h, d), m, x, y, z, turn)

  const concrete = noiseTexture('#a9a59c', 0.05, 0.07)
  concrete.repeat.set(8, 8)
  owned.push(concrete)
  put(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), paint('#ffffff', { map: concrete, roughness: 0.55 }), 0, 0, 0)
  put(new THREE.CylinderGeometry(3.9, 3.9, 0.05, 64), paint('#3a3d45', { roughness: 0.35, metalness: 0.4 }), 0, 0.02, 0)
  put(new THREE.TorusGeometry(3.9, 0.05, 8, 80).rotateX(Math.PI / 2), paint('#ffc21a', { roughness: 0.4 }), 0, 0.05, 0)

  const upper = paint('#e9e0c8'), lower = paint('#2f6d63'), line = paint('#ffc21a'), steel = paint('#6f767d', { metalness: 0.5, roughness: 0.45 })
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, x = Math.sin(a) * HALF, z = Math.cos(a) * HALF
    box(HALF * 2, HEIGHT, 0.2, upper, x, HEIGHT / 2, z, a)
    box(HALF * 2, 1.5, 0.3, lower, x, 0.75, z, a)
    box(HALF * 2, 0.1, 0.34, line, x, 1.54, z, a)
    for (const along of [-8, 0, 8]) box(0.36, HEIGHT, 0.4, steel, x + Math.cos(a) * along, HEIGHT / 2, z - Math.sin(a) * along, a)
  }
  put(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(Math.PI / 2), paint('#4a4f57'), 0, HEIGHT, 0)

  const tube = paint('#ffffff', { emissive: '#fff3d6', emissiveIntensity: 1.6 })
  for (const x of [-5, 0, 5]) {
    box(0.5, 0.12, 9, steel, x, 6.3, 0)
    box(0.26, 0.06, 8.6, tube, x, 6.2, 0)
  }

  const sign = (text: string, back: string, ink: string, w: number, x: number, z: number, turn: number) => {
    const map = boardTexture(text, back, ink, 1400, 220)
    owned.push(map)
    put(new THREE.PlaneGeometry(w, w * 0.157), paint('#ffffff', { map, roughness: 0.5 }), x, 4.3, z, turn)
  }
  sign('TALYER NG DYIP', '#c4161c', '#ffffff', 7, 0, HALF - 0.32, Math.PI)
  sign('ALA EH, GANDA!', '#1c3f94', '#ffd23c', 7, 0, -HALF + 0.32, 0)
  sign('BIYAHENG BATANGAS', '#ffc21a', '#14171f', 7, -HALF + 0.32, 0, Math.PI / 2)
  sign('INGAT SA BIYAHE', '#1f7a45', '#ffffff', 7, HALF - 0.32, 0, -Math.PI / 2)

  const rubber = paint('#1d1e21', { roughness: 0.9 })
  const tyre = new THREE.TorusGeometry(0.36, 0.15, 10, 28).rotateX(Math.PI / 2)
  for (const [x, z, n] of [[-9.8, -9.6, 5], [-8.8, -10.2, 3], [9.9, 9.6, 4], [10.2, -6.4, 5], [-10.2, 5.6, 3]]) for (let i = 0; i < n; i++) put(tyre, rubber, x, 0.16 + i * 0.29, z)

  const red = paint('#b3161b', { roughness: 0.35, metalness: 0.3 })
  for (const [x, z, turn] of [[-4.6, -11, 0], [11, 3.6, -Math.PI / 2], [4.6, 11, Math.PI]]) {
    const cabinet = new THREE.Group()
    cabinet.position.set(x, 0, z)
    cabinet.rotation.y = turn
    root.add(cabinet)
    cabinet.add(box(1.7, 1.5, 0.8, red, 0, 0.85, 0), box(1.8, 0.08, 0.9, steel, 0, 1.64, 0))
    for (let i = 0; i < 4; i++) cabinet.add(box(1.5, 0.05, 0.05, steel, 0, 0.42 + i * 0.32, 0.43))
  }
  const drum = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 24)
  for (const [x, z, m] of [[9.6, -10, lower], [10.6, -9.2, red], [-10.6, 9.8, line]] as const) put(drum, m, x, 0.6, z)

  const flag = new THREE.Shape([[-0.2, 0], [0.2, 0], [0, -0.42]].map(([x, y]) => new THREE.Vector2(x, y)))
  const flagShape = new THREE.ShapeGeometry(flag)
  const flagPaints = FLAGS.map((color) => paint(color, { side: THREE.DoubleSide }))
  for (const z of [-7, 7]) for (let i = 0; i < 40; i++) {
    const x = -11 + i * 0.565
    put(flagShape, flagPaints[i % FLAGS.length], x, 5.9 - 0.7 * (1 - ((x % 5.6) / 2.8) ** 2) * 0.6, z)
  }
  return { root, tube, dispose: () => owned.forEach((o) => o.dispose()) }
}
