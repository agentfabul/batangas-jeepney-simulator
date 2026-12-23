import type { VehicleState } from '../vehicles/driving.ts'
import type { Kind, Vehicle } from '../traffic/traffic.ts'

const VOICE: Record<Kind, { pitch: number; level: number }> = {
  car: { pitch: 1.25, level: 0.45 }, jeepney: { pitch: 0.95, level: 0.9 }, motorcycle: { pitch: 2.1, level: 0.6 },
  tricycle: { pitch: 1.9, level: 0.75 }, bus: { pitch: 0.75, level: 1 }, truck: { pitch: 0.7, level: 1 },
}
const HEARD = 60

export function hear(v: { x: number; z: number }, player: VehicleState, reach = HEARD) {
  const dx = v.x - player.x, dz = v.z - player.z, d = Math.hypot(dx, dz)
  return { d, level: Math.max(0, 1 - d / reach) ** 2, pan: (dx * Math.cos(player.heading) + dz * Math.sin(player.heading)) / (d + 5) }
}

export function trafficVoices(vehicles: Vehicle[], player: VehicleState, slots: (number | undefined)[]) {
  const near = vehicles.map((v) => ({ v, ...hear(v, player) })).filter((n) => n.level > 0).sort((a, b) => a.d - b.d).slice(0, slots.length)
  const kept = slots.map((id) => near.find((n) => n.v.id === id))
  const fresh = near.filter((n) => !kept.includes(n))
  return kept.map((k) => {
    const n = k ?? fresh.shift()
    if (!n) return undefined
    const { pitch, level } = VOICE[n.v.kind]
    return { id: n.v.id, rate: pitch * (0.5 + n.v.speed * 0.045), level: n.level * level, pan: n.pan }
  })
}
