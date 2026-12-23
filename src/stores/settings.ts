import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { Time, Weather } from '../game/environment/climate.ts'
import type { Density } from '../game/traffic/traffic.ts'

export type Quality = 'low' | 'medium' | 'high'

export const QUALITY = {
  low: { radius: 280, shadow: 0, dpr: 1, faces: 5 },
  medium: { radius: 420, shadow: 1024, dpr: 1.25, faces: 14 },
  high: { radius: 720, shadow: 2048, dpr: 2, faces: 24 },
} as const

interface Settings {
  quality: Quality
  distance: number
  height: number
  guide: boolean
  change: boolean
  traffic: Density
  mirrors: boolean
  time: Time | 'changing'
  weather: Weather | 'changing'
  manual: boolean
  tilt: boolean
  fullTilt: number
  master: number
  vehicles: number
  surroundings: number
  music: number
  set: (change: Partial<Omit<Settings, 'set'>>) => void
}

const phone = matchMedia('(pointer: coarse)').matches

export const useSettings = create<Settings>()(
  persist((set) => ({ quality: phone ? 'low' : 'medium', traffic: phone ? 'light' : 'normal', distance: 9.5, height: 3.6, guide: true, change: true, mirrors: true, time: 'changing', weather: 'changing', manual: true, tilt: true, fullTilt: 28, master: 0.8, vehicles: 0.8, surroundings: 0.8, music: 0.5, set }), { name: 'jeepney-settings' }),
)
