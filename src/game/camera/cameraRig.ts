import * as THREE from 'three'
import { DRIVER_EYE } from '../vehicles/jeepneyModel.ts'
import type { GameSession } from '../engine/session.ts'
import { Look } from './look.ts'

const CAMERA_CLEARANCE = 0.6

export class CameraRig {
  readonly look = new Look()
  private heading: number | undefined
  private reach = 0
  private readonly aim = new THREE.Vector3()

  reset() {
    this.heading = undefined
    this.look.reset()
  }

  private retreat(session: GameSession, x: number, z: number, heading: number, distance: number, dt: number) {
    const free = session.world.clearDistance(x, z, -Math.sin(heading), Math.cos(heading), distance) - CAMERA_CLEARANCE
    const wanted = Math.max(3, Math.min(distance, free))
    this.reach = wanted < this.reach ? wanted : THREE.MathUtils.damp(this.reach, wanted, 3, dt)
    return this.reach
  }

  chase(camera: THREE.PerspectiveCamera, session: GameSession, distance: number, height: number, dt: number) {
    const { x, z, heading, speed } = session.state
    if (this.heading === undefined) {
      this.heading = heading
      this.reach = distance
    }
    this.heading = THREE.MathUtils.damp(this.heading, heading, 4, dt)
    this.look.settle(speed, dt)
    const { yaw, pitch } = this.look
    const angle = this.heading + yaw
    const reach = this.retreat(session, x, z, angle, distance * Math.cos(pitch), dt)
    camera.position.set(x - Math.sin(angle) * reach, Math.max(0.7, height + distance * Math.sin(pitch)), z + Math.cos(angle) * reach)
    const ahead = 2.5 * (1 + Math.cos(yaw)) * Math.cos(pitch)
    this.aim.set(x + Math.sin(this.heading) * ahead, 1.7, z - Math.cos(this.heading) * ahead)
    camera.lookAt(this.aim)
    this.lens(camera, 55 + Math.abs(speed) * 0.5)
  }

  driver(camera: THREE.PerspectiveCamera, body: THREE.Object3D, steer: number, speed: number, dt: number) {
    this.look.settle(speed, dt)
    const turn = steer * 0.5 - this.look.yaw
    camera.position.copy(DRIVER_EYE)
    body.localToWorld(camera.position)
    this.aim.set(DRIVER_EYE.x + Math.sin(turn) * 7, DRIVER_EYE.y - 0.75 + Math.sin(this.look.pitch) * 7, DRIVER_EYE.z - Math.cos(turn) * 7)
    body.localToWorld(this.aim)
    camera.lookAt(this.aim)
    this.lens(camera, 72)
  }

  showcase(camera: THREE.PerspectiveCamera, session: GameSession, time: number) {
    const { x, z, heading } = session.state
    const angle = heading + 2.45 + Math.sin(time * 0.09) * 0.35
    const reach = Math.max(5, session.world.clearDistance(x, z, -Math.sin(angle), Math.cos(angle), 8.4) - CAMERA_CLEARANCE)
    camera.position.set(x - Math.sin(angle) * reach, 2, z + Math.cos(angle) * reach)
    const wide = camera.aspect > 1.2
    const aside = wide ? (innerHeight < 500 ? 3.2 : 2.3) : 0
    this.aim.set(x - Math.cos(angle) * aside, wide ? 1.45 : -1.4, z - Math.sin(angle) * aside)
    camera.lookAt(this.aim)
    this.lens(camera, 46)
  }

  private lens(camera: THREE.PerspectiveCamera, wideFov: number) {
    const fov = camera.aspect < 1 ? wideFov * 1.3 : wideFov
    if (Math.abs(camera.fov - fov) < 0.05) return
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}
