import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { ROAD_Y } from '../environment/buildChunk.ts'
import { climate } from '../environment/climate.ts'
import { headlightPool, poolMaterial } from '../environment/lightPools.ts'
import { LENS_HEIGHT, trafficLight } from '../environment/nature.ts'
import { DENSITY } from './traffic.ts'
import { createLooks } from './vehicleModels.ts'

const MOST = DENSITY.heavy.vehicles
const LENS = { red: '#ff2b1f', yellow: '#ffc21a', green: '#2dff7a' }
const POLES = 48

class Fleet {
  readonly group = new THREE.Group()
  private readonly looks = createLooks()
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.25 })
  private readonly fixed = new THREE.MeshLambertMaterial({ vertexColors: true })
  private readonly glow = new THREE.MeshBasicMaterial({ toneMapped: false })
  private readonly meshes = this.looks.map((l) => [this.make(l.paint, this.paint, MOST), this.make(l.fixed, this.fixed, MOST)])
  private readonly lamps = this.make(new THREE.BoxGeometry(0.2, 0.13, 0.05), this.glow, MOST * 6)
  private readonly lenses = this.make(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16).rotateX(Math.PI / 2), this.glow, POLES)
  private readonly poles = this.make(trafficLight(), this.fixed, POLES)
  private readonly beam = poolMaterial()
  private readonly beams = this.make(headlightPool(), this.beam, MOST)
  private readonly m = new THREE.Matrix4()
  private readonly spot = new THREE.Matrix4()
  private readonly color = new THREE.Color()

  private make(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    this.group.add(mesh)
    return mesh
  }

  private put(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, color?: string) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count, matrix)
    if (color) mesh.setColorAt(mesh.count, this.color.set(color))
    mesh.count++
  }

  private lamp(x: number, y: number, z: number, color: string) {
    this.put(this.lamps, this.spot.makeTranslation(x, y, z).premultiply(this.m), color)
  }

  draw(shadows: boolean, time: number) {
    const all = [...this.meshes.flat(), this.lamps, this.lenses, this.poles, this.beams]
    for (const mesh of all) mesh.count = 0
    const dark = climate.dark > 0.35
    this.beam.visible = dark
    this.beam.opacity = climate.dark * 0.5
    for (const [paint, fixed] of this.meshes) paint.castShadow = fixed.castShadow = shadows
    const { session } = useGame.getState()
    const traffic = session?.traffic
    if (!session || !traffic) return
    const { x, z } = session.state

    for (const v of traffic.vehicles) {
      const options = this.looks.filter((l) => l.kind === v.kind)
      const look = options[v.id % options.length]
      const [paint, fixed] = this.meshes[this.looks.indexOf(look)]
      this.m.makeRotationY(-v.heading).setPosition(v.x, ROAD_Y - 0.02, v.z)
      this.put(paint, this.m, look.tints[Math.floor(v.tint * look.tints.length)])
      this.put(fixed, this.m)
      const [rx, ry, rz] = look.rear, [fx, fy, fz] = look.front
      const pair = v.kind === 'motorcycle' || v.kind === 'tricycle' ? [0] : [-1, 1]
      if (v.braking || dark) for (const s of pair) this.lamp(rx * s, ry, rz, v.braking ? '#ff1c14' : '#8f0f0b')
      if (dark) {
        for (const s of pair) this.lamp(fx * s, fy + 0.16, fz, '#fff3cf')
        this.put(this.beams, this.spot.makeTranslation(0, 0.1, fz + 1.6).premultiply(this.m))
      }
      if (v.signal && time % 0.8 < 0.45) {
        this.lamp(rx * v.signal, ry - 0.17, rz, '#ff9a1f')
        this.lamp(fx * v.signal, fy, fz, '#ff9a1f')
      }
    }

    for (const a of traffic.signals.approaches) {
      if (Math.hypot(a.pole.x - x, a.pole.z - z) > 220) continue
      this.m.makeRotationY(-a.pole.heading).setPosition(a.pole.x, 0, a.pole.z)
      this.put(this.poles, this.m)
      const light = traffic.signals.light(a)
      this.put(this.lenses, this.spot.makeTranslation(0, LENS_HEIGHT[light], 0.235).premultiply(this.m), LENS[light])
    }
    for (const mesh of all) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const o of this.group.children as THREE.InstancedMesh[]) {
      o.geometry.dispose()
      o.dispose()
    }
    for (const m of [this.paint, this.fixed, this.glow, this.beam]) m.dispose()
  }
}

export function TrafficView() {
  const fleet = useMemo(() => new Fleet(), [])
  useEffect(() => () => fleet.dispose(), [fleet])
  useFrame(({ clock }) => fleet.draw(QUALITY[useSettings.getState().quality].shadow > 0, clock.elapsedTime))
  return <primitive object={fleet.group} />
}
