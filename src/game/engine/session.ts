import type { MapOverview, RouteDirection, RouteStop } from '../../types/map.ts'
import { DrivingRecord, limitFor } from '../career/record.ts'
import { laneOffset, nearestRoad } from '../maps/roads.ts'
import { PassengerService, type Spot } from '../passengers/service.ts'
import type { CollisionWorld } from '../physics/collision.ts'
import { RouteTracker, type RouteProgress } from '../routes/progress.ts'
import type { Traffic } from '../traffic/traffic.ts'
import { Gearbox } from '../vehicles/gearbox.ts'
import { stepVehicle, type DriveInput, type VehicleState } from '../vehicles/driving.ts'

const STEP = 1 / 60
const LONGEST_FRAME = 0.1
const BUMP = 2
const LIMIT_CHECK = 0.3
const BLINK = 0.7

export class GameSession {
  readonly state: VehicleState = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, braking: false }
  readonly gearbox = new Gearbox()
  readonly world: CollisionWorld
  readonly route: RouteDirection | undefined
  readonly passengers: PassengerService | undefined
  readonly traffic: Traffic | undefined
  readonly record: DrivingRecord | undefined
  progress: RouteProgress | undefined
  signal: -1 | 0 | 1 = 0
  grip = 1
  lights: boolean | undefined
  seconds = 0
  metres = 0
  private readonly map: MapOverview
  private readonly tracker: RouteTracker | undefined
  private leftover = 0
  private limitAge = LIMIT_CHECK
  private blinking = 0
  private turned = false

  constructor(map: MapOverview, world: CollisionWorld, start: RouteDirection, guided: boolean, traffic?: Traffic) {
    this.map = map
    this.traffic = traffic
    this.world = world
    const tracker = new RouteTracker(start)
    this.place(tracker.pose())
    if (guided) {
      this.route = start
      this.tracker = tracker
      this.progress = tracker.update(this.state.x, this.state.z)
      this.passengers = new PassengerService(start.stops, (stop, slot) => this.roadside(tracker, stop, slot))
      this.record = new DrivingRecord()
      this.passengers.onMistake = this.record.add
      if (traffic) traffic.onMistake = this.record.add
    }
    traffic?.fill(this.state)
  }

  private roadside(tracker: RouteTracker, stop: RouteStop, slot: number): Spot {
    const { x, z, heading } = tracker.pose(stop.along)
    const out = nearestRoad(this.map, x, z).road.w / 2 + 0.9 + (slot % 2) * 0.7
    const ahead = 1.5 - Math.floor(slot / 2) * 0.95 - (slot % 2) * 0.4
    const sin = Math.sin(heading), cos = Math.cos(heading)
    return { x: x + cos * out + sin * ahead, z: z + sin * out - cos * ahead, heading }
  }

  private place(pose: { x: number; z: number; heading: number }) {
    const offset = laneOffset(nearestRoad(this.map, pose.x, pose.z).road)
    Object.assign(this.state, {
      x: pose.x + Math.cos(pose.heading) * offset,
      z: pose.z + Math.sin(pose.heading) * offset,
      heading: pose.heading, speed: 0, steer: 0,
    })
    this.gearbox.reset()
    this.traffic?.clear(this.state.x, this.state.z)
  }

  returnToRoad() {
    if (this.tracker) return this.place(this.tracker.pose())
    const road = nearestRoad(this.map, this.state.x, this.state.z)
    const facingAway = !road.road.o && Math.cos(road.heading - this.state.heading) < 0
    this.place({ ...road, heading: road.heading + (facingAway ? Math.PI : 0) })
  }

  get lit() {
    return this.signal !== 0 && this.blinking % BLINK < BLINK / 2
  }

  lightsOn(dark: number) {
    return this.lights ?? dark > 0.35
  }

  toggleSignal(side: -1 | 1) {
    this.signal = this.signal === side ? 0 : side
    this.blinking = 0
    this.turned = false
  }

  private blink(dt: number) {
    this.blinking += dt
    const turn = this.state.steer * this.signal
    if (turn > 0.2) this.turned = true
    else if (this.turned && turn < 0.05) this.toggleSignal(this.signal as -1 | 1)
  }

  update(input: DriveInput, dt: number) {
    if (this.signal) this.blink(Math.min(dt, LONGEST_FRAME))
    this.leftover += Math.min(dt, LONGEST_FRAME)
    while (this.leftover >= STEP) {
      this.leftover -= STEP
      this.gearbox.step(this.state.speed, !input.handbrake && (input.forward ? !input.back : input.back && !this.gearbox.manual), STEP)
      stepVehicle(this.state, input, STEP, this.gearbox, this.grip)
      this.traffic?.update(this.state, STEP)
      this.traffic?.hit(this.state)
      const before = Math.abs(this.state.speed)
      this.world.resolve(this.state)
      if (before - Math.abs(this.state.speed) > BUMP) this.record?.add('bump')
      this.seconds += STEP
      this.metres += Math.abs(this.state.speed) * STEP
    }
    if (!this.tracker) return
    this.progress = this.tracker.update(this.state.x, this.state.z)
    const step = Math.min(dt, LONGEST_FRAME)
    this.passengers!.update(this.state, this.progress.along, this.progress.offRoute, input.handbrake, step)
    if ((this.limitAge += step) > LIMIT_CHECK) {
      this.limitAge = 0
      const { d, road } = nearestRoad(this.map, this.state.x, this.state.z, this.state.heading)
      if (d < road.w) this.record!.limit = limitFor(road.c)
    }
    this.record!.watch(this.state.speed, this.progress.offRoute, step)
  }
}
