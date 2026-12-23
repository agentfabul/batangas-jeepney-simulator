import { KM_PER_LITRE } from '../passengers/fares.ts'

export interface Engine { name: string; price: number; pull: number; top: number; kmPerLitre: number }

export const ENGINES: Engine[] = [
  { name: 'Old diesel', price: 0, pull: 1, top: 1, kmPerLitre: KM_PER_LITRE },
  { name: 'Tuned diesel', price: 400, pull: 1.15, top: 1.03, kmPerLitre: 6.8 },
  { name: 'Rebuilt diesel', price: 1000, pull: 1.3, top: 1.06, kmPerLitre: 7.6 },
  { name: 'Turbo diesel', price: 2200, pull: 1.5, top: 1.1, kmPerLitre: 8.4 },
  { name: 'Modern diesel', price: 4500, pull: 1.7, top: 1.15, kmPerLitre: 10 },
]

export const engineAt = (tier: number) => ENGINES[tier] ?? ENGINES[0]

export function buyNext({ balance, engine }: { balance: number; engine: number }) {
  const next = ENGINES[engine + 1]
  return next && balance >= next.price ? { balance: balance - next.price, engine: engine + 1 } : undefined
}
