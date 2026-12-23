import rules from '../../../data/fares.json' with { type: 'json' }

export type PassengerType = 'student' | 'worker' | 'senior' | 'commuter'

export const KM_PER_LITRE = rules.game.kmPerLitre
export const COINS = [50, 20, 10, 5, 1, 0.25]
const NOTES = [20, 20, 20, 50, 50, 100]

const round = (value: number, step: number) => Math.round(value / step) * step

export const peso = (value: number) => `${value < 0 ? '−' : ''}₱${Math.abs(value).toFixed(2)}`

export function fareFor(km: number, type: PassengerType) {
  const full = rules.minimum + Math.ceil(Math.max(0, km - rules.minimumKm)) * rules.perKm
  return round(rules.discounted.includes(type) ? full * (1 - rules.discount) : full, rules.roundTo)
}

export function cashFor(fare: number, random: () => number) {
  if (random() < 0.3) return fare
  const enough = NOTES.filter((n) => n >= fare)
  return enough[Math.floor(random() * enough.length)] ?? Math.ceil(fare / 100) * 100
}

export function handOver(cash: number) {
  const bills: number[] = []
  for (const note of [100, 50, 20]) while (cash >= note) {
    bills.push(note)
    cash -= note
  }
  return bills
}

export interface TripMoney { fares: number; fuel: number; maintenance: number; takeHome: number }

export function tripMoney(fares: number, metres: number, kmPerLitre = KM_PER_LITRE): TripMoney {
  const km = metres / 1000
  const fuel = round((km / kmPerLitre) * rules.game.fuelPricePerLitre, 0.25)
  const maintenance = round(km * rules.game.maintenancePerKm, 0.25)
  return { fares, fuel, maintenance, takeHome: fares - fuel - maintenance }
}
