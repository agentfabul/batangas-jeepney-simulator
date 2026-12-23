import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { buyNext } from '../game/vehicles/engines.ts'
import { saves } from '../services/saves.ts'

const today = () => new Date().toLocaleDateString('en-CA')

interface Wallet {
  balance: number
  trips: number
  day: string
  earnedToday: number
  engine: number
  buyEngine: () => void
  add: (amount: number) => void
  reset: () => void
}

export const useWallet = create<Wallet>()(
  persist((set) => ({
    balance: 0, trips: 0, day: today(), earnedToday: 0, engine: 0,
    buyEngine: () => set((s) => buyNext(s) ?? s),
    add: (amount) => set((s) => ({
      balance: s.balance + amount, trips: s.trips + 1, day: today(), earnedToday: (s.day === today() ? s.earnedToday : 0) + amount,
    })),
    reset: () => set({ balance: 0, trips: 0, earnedToday: 0, engine: 0 }),
  }), { name: 'wallet', storage: createJSONStorage(() => saves) }),
)
