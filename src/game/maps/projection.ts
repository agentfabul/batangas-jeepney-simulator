import type { Pt } from '../../types/map.ts'

export const ORIGIN = { lat: 13.7735, lon: 121.0625 }

const R = 6378137
const RAD = Math.PI / 180

export function project(lat: number, lon: number): Pt {
  return [(lon - ORIGIN.lon) * RAD * R * Math.cos(ORIGIN.lat * RAD), -(lat - ORIGIN.lat) * RAD * R]
}
