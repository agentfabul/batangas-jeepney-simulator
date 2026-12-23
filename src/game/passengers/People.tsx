import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import type { PassengerType } from './fares.ts'
import { createParts, HIP, type Part, SHOULDER, THIGH, UPPER_ARM } from './personModel.ts'
import type { Passenger } from './service.ts'

const MOST_PEOPLE = 60
const VISIBLE_WITHIN = 140
const SIGNAL_WITHIN = 80
const DETAIL_WITHIN = 16
const MOST_DETAILED = 24
const GROUND = 0.06
const FLOOR = 0.62
const SEAT_ROOT = 0.34

interface Pose { root: THREE.Matrix4; thighs: [number, number]; knees: [number, number]; arms: [number, number]; elbows: [number, number] }
interface Outfit { shirt: string; pants: string; skin: string; hair: string; style: 'short' | 'long' | 'bun'; woman: boolean; shoes: string; collar?: string; skirt?: string; bag?: string; cap?: string; glasses?: boolean; bill?: string; size: number }

const SHADOWED: Part[] = ['shirt', 'blouse', 'head', 'thigh', 'shin', 'forearm', 'skirt']
const BILL: Record<number, string> = { 20: '#e8893a', 50: '#d8545c', 100: '#8a72b8' }
const WALKERS: PassengerType[] = ['commuter', 'student', 'worker', 'commuter', 'senior']
const SKIN = ['#d9a071', '#c98d5e', '#e6b48a', '#b67a4e', '#cf9668']
const SHIRTS = ['#b8323c', '#2f8076', '#3b6aa6', '#d8a24a', '#6d5a94', '#e6e0d0', '#4f7350', '#c77d86', '#7d8794', '#2d3440']
const PANTS = ['#2f3a52', '#3a3a3e', '#6b5742', '#23303f', '#7a7f86', '#8c7b5e']
const HAIR = ['#17120f', '#1d1613', '#2a1d16', '#120f0e']
const SHOES = ['#26221f', '#e4e2dc', '#5a3c28', '#33373d']
const DRIVER: Outfit = { shirt: '#efe9d8', pants: '#2f3a52', skin: SKIN[1], hair: HAIR[0], style: 'short', woman: false, shoes: SHOES[0], collar: '#efe9d8', cap: '#a81c22', size: 1 }

function outfit(type: PassengerType, seed: number): Outfit {
  const roll = (salt: number) => (seed * salt) % 1
  const pick = <T,>(list: T[], salt: number) => list[Math.floor(roll(salt) * list.length)]
  const woman = roll(53) < 0.5
  const base: Outfit = {
    shirt: pick(SHIRTS, 17), pants: pick(PANTS, 29), skin: pick(SKIN, 41), hair: pick(HAIR, 67), shoes: pick(SHOES, 37), woman,
    style: woman ? (roll(97) < 0.65 ? 'long' : 'bun') : 'short', size: (woman ? 0.93 : 0.98) + roll(71) * 0.07, glasses: roll(83) < 0.15,
  }
  if (roll(61) < 0.45) base.collar = base.shirt
  if (type === 'student') return { ...base, shirt: '#f4f2ea', collar: '#f4f2ea', pants: '#26375c', skirt: woman ? '#26375c' : undefined, shoes: '#1c1a19', bag: pick(['#8f2028', '#2a4a86', '#2f6b4a', '#2b2d31'], 13), size: base.size * 0.97 }
  if (type === 'worker') return { ...base, shirt: pick(['#3d648f', '#c9702c', '#56634f', '#8a8f94'], 17), collar: '#dcd8cc', shoes: SHOES[2], cap: woman ? undefined : pick([undefined, '#2a4a86', '#c79a2a', '#3a3a3e'], 23) }
  if (type === 'senior') return { ...base, shirt: pick(['#ddd3ba', '#b7c4b0', '#bfaec6', '#a9b8c4'], 17), collar: '#e4dcc8', hair: pick(['#c9c6c1', '#a8a4a0', '#dedbd6'], 67), style: woman ? 'bun' : 'short', glasses: roll(83) < 0.6, size: base.size * 0.97 }
  return base
}

class Crowd {
  readonly group = new THREE.Group()
  people = 0
  private readonly most: number
  private readonly meshes = {} as Record<Part, THREE.InstancedMesh>
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true })
  private readonly m = new THREE.Matrix4()
  private readonly color = new THREE.Color()

  constructor(fine: boolean, most: number) {
    this.most = most * 2
    for (const [name, geometry] of Object.entries(createParts(fine)) as [Part, THREE.BufferGeometry][]) {
      const mesh = new THREE.InstancedMesh(geometry, this.material, this.most)
      mesh.frustumCulled = false
      mesh.count = 0
      this.meshes[name] = mesh
      this.group.add(mesh)
    }
  }

  clear(shadows: boolean) {
    this.people = 0
    for (const [part, mesh] of Object.entries(this.meshes)) {
      mesh.count = 0
      mesh.castShadow = shadows && SHADOWED.includes(part as Part)
    }
  }

  private put(part: Part, root: THREE.Matrix4, color: string, x = 0, y = 0, z = 0, turn = 0) {
    const mesh = this.meshes[part]
    if (mesh.count >= this.most) return
    this.m.makeRotationX(turn).setPosition(x, y, z).premultiply(root)
    mesh.setMatrixAt(mesh.count, this.m)
    mesh.setColorAt(mesh.count++, this.color.set(color))
  }

  add(o: Outfit, { root, thighs, knees, arms, elbows }: Pose) {
    this.people++
    const skirt = o.skirt && Math.abs(thighs[0]) < 1
    this.put(o.woman ? 'blouse' : 'shirt', root, o.shirt)
    if (o.collar) this.put('collar', root, o.collar)
    this.put('head', root, o.skin)
    this.put('eyes', root, '#ffffff')
    this.put(o.style, root, o.hair)
    if (skirt) this.put('skirt', root, o.skirt!)
    if (o.bag) this.put('bag', root, o.bag)
    if (o.cap) this.put('cap', root, o.cap)
    if (o.glasses) this.put('glasses', root, '#26282c')
    const wide = o.woman ? 0.152 : 0.174
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, thigh = thighs[i], shin = thigh - knees[i], arm = arms[i], fore = arm + elbows[i]
      const knee = [side * 0.086, HIP - Math.cos(thigh) * THIGH, -Math.sin(thigh) * THIGH] as const
      const elbow = [side * (wide + 0.012), SHOULDER - Math.cos(arm) * UPPER_ARM, -Math.sin(arm) * UPPER_ARM] as const
      this.put('thigh', root, o.pants, side * 0.082, HIP, 0, thigh)
      this.put(o.skirt ? 'bareShin' : 'shin', root, o.skirt ? o.skin : o.pants, ...knee, shin)
      this.put('shoe', root, o.shoes, ...knee, shin)
      this.put('sleeve', root, o.shirt, side * wide, SHOULDER, 0, arm)
      this.put('arm', root, o.skin, side * (wide + 0.004), SHOULDER, 0, arm)
      this.put('forearm', root, o.skin, ...elbow, fore)
      if (o.bill && i) this.put('bill', root, o.bill, ...elbow, fore)
    }
  }

  finish() {
    for (const mesh of Object.values(this.meshes)) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const mesh of Object.values(this.meshes)) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    this.material.dispose()
  }
}

const stand = (root: THREE.Matrix4, arm = 0): Pose => ({ root, thighs: [0, 0], knees: [0, 0], arms: [0.06, arm || 0.02], elbows: [0.16, arm ? 0.55 : 0.2] })
const sit = (root: THREE.Matrix4): Pose => ({ root, thighs: [1.5, 1.44], knees: [1.46, 1.5], arms: [0.42, 0.36], elbows: [0.85, 0.95] })
const steer = (root: THREE.Matrix4): Pose => ({ root, thighs: [1.4, 1.36], knees: [1.1, 0.95], arms: [0.62, 0.7], elbows: [0.95, 0.85] })
const pay = (root: THREE.Matrix4): Pose => ({ ...sit(root), arms: [0.42, 1.25], elbows: [0.85, 0.35] })
const walk = (root: THREE.Matrix4, phase: number): Pose => {
  const swing = Math.sin(phase) * 0.44
  return { root, thighs: [swing, -swing], knees: [0.08 + Math.max(0, -Math.cos(phase)) * 0.75, 0.08 + Math.max(0, Math.cos(phase)) * 0.75], arms: [-swing * 0.75, swing * 0.75], elbows: [0.35, 0.35] }
}

const at = (x: number, y: number, z: number, heading: number, size: number) =>
  new THREE.Matrix4().makeRotationY(-heading).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z)

const seatPlace = (seat: number) => ({ side: seat % 2 ? 1 : -1, z: 2.3 - Math.floor(seat / 2) * 0.375 })

function seated(body: THREE.Object3D, seat: number, size: number) {
  const { side, z } = seatPlace(seat)
  return at(side * 0.72, SEAT_ROOT + (1 - size) * HIP, z, side * -Math.PI / 2, size).premultiply(body.matrixWorld)
}

function onPath(points: THREE.Vector3[], t: number) {
  const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]))
  let left = t * lengths.reduce((a, b) => a + b)
  const i = Math.max(0, lengths.findIndex((l) => (left <= l ? true : ((left -= l), false))))
  const position = points[i].clone().lerp(points[i + 1], Math.min(1, left / (lengths[i] || 1)))
  return { position, heading: Math.atan2(points[i + 1].x - points[i].x, -(points[i + 1].z - points[i].z)) }
}

export function People({ body }: { body: THREE.Object3D }) {
  const [near, far] = useMemo(() => [new Crowd(true, MOST_DETAILED), new Crowd(false, MOST_PEOPLE)], [])
  useEffect(() => () => { near.dispose(); far.dispose() }, [near, far])

  useFrame(({ clock, camera: view }) => {
    const { session, camera, screen } = useGame.getState()
    if (!session) return
    const { x, z } = session.state
    const time = clock.elapsedTime
    const local = (lx: number, ly: number, lz: number) => body.localToWorld(new THREE.Vector3(lx, ly, lz))
    const { shadow, faces } = QUALITY[useSettings.getState().quality]
    for (const crowd of [near, far]) crowd.clear(shadow > 0)
    const show = (o: Outfit, pose: Pose) => {
      const e = pose.root.elements
      const close = near.people < faces && Math.hypot(e[12] - view.position.x, e[14] - view.position.z) < DETAIL_WITHIN
      ;(close ? near : far).add(o, pose)
    }

    if (camera !== 'driver' || screen === 'menu') show(DRIVER, steer(at(-0.42, SEAT_ROOT + 0.04, -0.12, 0, 1).premultiply(body.matrixWorld)))

    const pose = (p: Passenger, size: number): Pose => {
      const { spot, seed } = p
      if (p.stage === 'riding') return sit(seated(body, p.seat, size))
      if (p.stage === 'waiting') {
        const near = Math.hypot(spot.x - x, spot.z - z)
        const signal = near < SIGNAL_WITHIN && near > 7 && seed > 0.35 ? 1.75 + Math.sin(time * 7 + seed * 9) * 0.22 : 0
        const facing = near < SIGNAL_WITHIN ? Math.atan2(x - spot.x, -(z - spot.z)) : spot.heading - Math.PI / 2 + (seed - 0.5)
        return stand(at(spot.x, GROUND + Math.sin(time * 1.6 + seed * 20) * 0.006, spot.z, facing, size), signal)
      }
      if (p.stage === 'walking') {
        const far = p.t * p.seconds * 1.2
        return walk(at(spot.x + Math.sin(spot.heading) * far, GROUND, spot.z - Math.cos(spot.heading) * far, spot.heading, size * Math.min(1, (1 - p.t) * 8)), time * 8)
      }
      const inside = seatPlace(p.seat)
      const path = [new THREE.Vector3(spot.x, GROUND, spot.z), local(0, 0, 3.7), local(0, FLOOR, 2.95), local(0, FLOOR, inside.z), local(inside.side * 0.6, SEAT_ROOT, inside.z)]
      const t = p.stage === 'boarding' ? p.t : 1 - p.t
      if (t > 0.92) return sit(seated(body, p.seat, size))
      const { position, heading } = onPath(path, t)
      return walk(at(position.x, position.y, position.z, heading + (p.stage === 'leaving' ? Math.PI : 0), size), time * 9 + seed * 6)
    }

    for (const p of session.passengers?.people ?? []) {
      if (p.stage === 'waiting' && Math.hypot(p.spot.x - x, p.spot.z - z) > VISIBLE_WITHIN) continue
      const o = outfit(p.type, p.seed)
      const paying = session.passengers!.payments[0]
      if (p.stage !== 'riding') show(o, pose(p, o.size))
      else if (paying?.passenger === p) show({ ...o, bag: undefined, bill: BILL[paying.cash] }, pay(seated(body, p.seat, o.size)))
      else show({ ...o, bag: undefined }, pose(p, o.size))
    }
    for (const w of session.traffic?.pedestrians.list ?? []) {
      const o = outfit(WALKERS[w.id % WALKERS.length], w.seed)
      const root = at(w.x, GROUND, w.z, w.heading, o.size)
      show(o, w.walking ? walk(root, time * 7.5 + w.seed * 6) : stand(root))
    }
    near.finish()
    far.finish()
  })

  return <><primitive object={near.group} /><primitive object={far.group} /></>
}
