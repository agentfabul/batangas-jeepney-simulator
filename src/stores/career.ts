import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { applyTrip, newProgress, type Outcome, type Progress, type Trip } from '../game/career/rules.ts'
import { FIRST_ROUTE } from '../game/routes/catalog.ts'
import type { Custom } from '../game/vehicles/custom.ts'
import { saves } from '../services/saves.ts'

export type Step = 'profile' | 'licence' | 'quiz' | 'test' | 'approved'
export const STEPS: { id: Step; name: string }[] = [
  { id: 'profile', name: 'Your driver' }, { id: 'licence', name: 'Licence check' }, { id: 'quiz', name: 'Road safety' }, { id: 'test', name: 'Driving test' }, { id: 'approved', name: 'Approval' },
]

interface Career extends Progress {
  name: string
  terminal: 'A' | 'B'
  permit: string
  step: Step
  hired: boolean
  custom: Record<string, Partial<Custom>>
  update: (change: Partial<Omit<Career, 'update' | 'finishTrip' | 'reset'>>) => void
  finishTrip: (trip: Trip) => Outcome
  reset: () => void
}

export const blankCareer = (): Omit<Career, 'update' | 'finishTrip' | 'reset'> => ({ ...newProgress(), name: '', terminal: 'A', permit: '', step: 'profile', hired: false, custom: {} })

export const useCareer = create<Career>()(
  persist((set, get) => ({
    ...blankCareer(),
    update: (change) => set(change),
    finishTrip(trip) {
      const { progress, outcome } = applyTrip(get(), trip)
      set(progress)
      return outcome
    },
    reset: () => set(blankCareer()),
  }), {
    name: 'career', storage: createJSONStorage(() => saves), version: 1,
    migrate: (saved) => {
      const old = saved as Career
      return { ...old, directions: old.directions.map((d) => `${FIRST_ROUTE} ${d}`) }
    },
  }),
)
