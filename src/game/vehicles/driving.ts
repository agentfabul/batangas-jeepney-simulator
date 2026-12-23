import { ENGINES } from './engines.ts'
import type { Gearbox } from './gearbox.ts'

export interface VehicleState { x: number; z: number; heading: number; speed: number; steer: number; braking: boolean }
export interface DriveInput { forward: boolean; back: boolean; left: boolean; right: boolean; handbrake: boolean; horn: boolean; steer: number }

export const TOP_SPEED = 22
const TOP_REVERSE = 4.5
const ACCELERATION = 3.2
const BRAKING = 7.5
const HANDBRAKE = 6
const COASTING = 0.7
const WHEELBASE = 3.2
const MAX_STEER = 0.62
const STEER_RATE = 1.7
const MAX_SIDE_FORCE = 5

const toward = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step)

export function stepVehicle(s: VehicleState, input: DriveInput, dt: number, gears?: Gearbox, grip = 1) {
  const moving = Math.abs(s.speed)
  const manual = gears?.manual
  const { pull, top } = gears?.engine ?? ENGINES[0]
  const fastest = TOP_SPEED * top
  s.braking = input.handbrake || (manual ? input.back : (input.back && s.speed > 0.2) || (input.forward && s.speed < -0.2))

  if (s.braking) s.speed = toward(s.speed, 0, (input.handbrake ? HANDBRAKE : BRAKING) * grip * dt)
  else if (manual) s.speed = gears!.drive(s.speed, input.forward, dt)
  else if (input.forward) s.speed = Math.min(fastest, s.speed + ACCELERATION * pull * (1.02 - (moving / fastest) ** 2) * dt)
  else if (input.back) s.speed = Math.max(-TOP_REVERSE, s.speed - ACCELERATION * 0.6 * dt)
  else s.speed = toward(s.speed, 0, COASTING * dt)

  const gripLimit = Math.atan((MAX_SIDE_FORCE * grip * WHEELBASE) / Math.max(1, moving * moving))
  const wanted = Math.max(-1, Math.min(1, input.steer + Number(input.right) - Number(input.left))) * Math.min(MAX_STEER, gripLimit)
  s.steer = toward(s.steer, wanted, STEER_RATE * dt)

  s.heading += (s.speed / WHEELBASE) * Math.tan(s.steer) * dt
  s.x += Math.sin(s.heading) * s.speed * dt
  s.z -= Math.cos(s.heading) * s.speed * dt
}
