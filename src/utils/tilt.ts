const DEAD_ZONE = 2
const RADIANS = Math.PI / 180

type Orientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }
type Handler = (e: DeviceOrientationEvent) => void

let handler: Handler | undefined

export function tiltAngle(beta: number, gamma: number, screenAngle: number) {
  const across = -Math.cos(beta * RADIANS) * Math.sin(gamma * RADIANS), along = Math.sin(beta * RADIANS)
  const lean = along * Math.sin(screenAngle * RADIANS) - across * Math.cos(screenAngle * RADIANS)
  return Math.asin(Math.max(-1, Math.min(1, lean))) / RADIANS
}

export function tiltSteer(angle: number, full: number) {
  const size = Math.max(0, Math.min(1, (Math.abs(angle) - DEAD_ZONE) / (full - DEAD_ZONE)))
  return Math.sign(angle) * size ** 1.3
}

export const screenAngle = () => screen.orientation?.angle ?? Number((window as { orientation?: number }).orientation ?? 0)

export function onTilt(next: Handler) {
  handler = next
  addEventListener('deviceorientation', next)
  return () => {
    removeEventListener('deviceorientation', next)
    handler = undefined
  }
}

export async function askTilt() {
  const sensor = window.DeviceOrientationEvent as Orientation | undefined
  if (!sensor?.requestPermission) return
  const answer = await sensor.requestPermission().catch(() => 'denied')
  if (answer !== 'granted' || !handler) return
  removeEventListener('deviceorientation', handler)
  addEventListener('deviceorientation', handler)
}
