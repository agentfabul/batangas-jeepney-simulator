import type { RouteStop } from '../../types/map.ts'
import type { VehicleState } from '../vehicles/driving.ts'
import type { Mistake } from '../career/record.ts'
import { cashFor, fareFor, type PassengerType } from './fares.ts'

export type Stage = 'waiting' | 'boarding' | 'riding' | 'leaving' | 'walking'
export interface Spot { x: number; z: number; heading: number }
export interface Passenger {
  id: number; type: PassengerType; seed: number; from: number; to: number; stage: Stage
  t: number; seconds: number; seat: number; spot: Spot; mood: number
}
export interface Payment { passenger: Passenger; fare: number; cash: number; age: number }

export const SEATS = 12
const LONGEST_RIDE = 7
const STOP_REACH = 22
const STOPPED = 0.4
const MOVING = 1
const MISSED = 40
const CALL_OUT = 160
const QUEUE_GAP = 0.8
const WALK_AWAY_SECONDS = 6
const CHANGE_PATIENCE = 25
const CRASH = 2.5
const NOTICE_SECONDS = 3
const TYPES: PassengerType[] = ['student', 'student', 'worker', 'worker', 'worker', 'senior', 'commuter', 'commuter', 'commuter']

const count = (n: number) => (n === 1 ? '1 passenger' : `${n} passengers`)

export class PassengerService {
  people: Passenger[] = []
  payments: Payment[] = []
  fares = 0
  byHand = false
  notice = ''
  prompt = ''
  expected = 0
  onMistake: (kind: Mistake) => void = () => {}
  private readonly stops: RouteStop[]
  readonly spot: (stop: RouteStop, slot: number) => Spot
  private readonly random: () => number
  private readonly moods: number[] = []
  private queue = 0
  private noticeLeft = 0
  private lastSpeed = 0
  private braked = false

  constructor(stops: RouteStop[], spot: (stop: RouteStop, slot: number) => Spot, random = Math.random) {
    this.stops = stops
    this.spot = spot
    this.random = random
    const pick = (n: number) => Math.floor(random() * n)
    for (let from = 0; from < stops.length - 1; from++) {
      const group = from === 0 ? 4 + pick(3) : 1 + pick(3)
      for (let slot = 0; slot < group; slot++) {
        this.people.push({
          id: this.people.length, type: TYPES[pick(TYPES.length)], seed: random(), from, to: from + 1 + pick(Math.min(LONGEST_RIDE, stops.length - 1 - from)),
          stage: 'waiting', t: 0, seconds: 1, seat: -1, spot: spot(stops[from], slot), mood: 1,
        })
      }
    }
    this.expected = this.people.length
  }

  private in(...stages: Stage[]) {
    return this.people.filter((p) => stages.includes(p.stage))
  }

  get aboard() {
    return this.in('riding').length
  }

  get busy() {
    return this.in('boarding', 'leaving').length > 0
  }

  get carried() {
    return this.moods.length
  }

  get satisfaction() {
    const moods = [...this.moods, ...this.in('riding').map((p) => p.mood)]
    return moods.length ? moods.reduce((a, b) => a + b) / moods.length : 1
  }

  needs(stop: number) {
    const off = this.in('riding').filter((p) => p.to === stop).length
    const room = SEATS - this.aboard - this.in('boarding').length + off
    return { off, on: Math.min(room, this.in('waiting').filter((p) => p.from === stop).length) }
  }

  private say(text: string) {
    this.notice = text
    this.noticeLeft = NOTICE_SECONDS
  }

  private upset(amount: number, riders = this.in('riding')) {
    for (const p of riders) p.mood = Math.max(0, p.mood - amount)
  }

  private collect(p: Passenger) {
    const fare = fareFor((this.stops[p.to].along - this.stops[p.from].along) / 1000, p.type)
    const cash = cashFor(fare, this.random)
    if (this.byHand && cash > fare) this.payments.push({ passenger: p, fare, cash, age: 0 })
    else this.earn(fare)
  }

  private earn(amount: number) {
    this.fares += amount
    this.say(`+ ₱${amount.toFixed(2)} fare`)
  }

  giveChange(amount: number) {
    const [payment] = this.payments
    if (!payment) return false
    if (amount < payment.cash - payment.fare - 0.001) {
      this.upset(0.05, [payment.passenger])
      this.say('Kulang po! The change is not enough.')
      return false
    }
    this.payments.shift()
    this.earn(payment.cash - amount)
    return true
  }

  settle() {
    for (const { fare } of this.payments) this.fares += fare
    this.payments = []
  }

  update(v: VehicleState, along: number, offRoute: boolean, handbrake: boolean, dt: number) {
    const speed = Math.abs(v.speed)
    this.noticeLeft -= dt
    if (this.noticeLeft <= 0) this.notice = ''
    if (this.lastSpeed - speed > CRASH) {
      this.upset(0.15)
      if (this.aboard) this.say('Ingat po! Passengers are shaken.')
    }
    const harsh = handbrake && speed > 5
    if (harsh && !this.braked && this.aboard) {
      this.upset(0.05)
      this.onMistake('harsh')
    }
    this.braked = harsh
    this.lastSpeed = speed

    if (this.payments[0] && (this.payments[0].age += dt) > CHANGE_PATIENCE) {
      const { passenger, fare } = this.payments.shift()!
      this.upset(0.1, [passenger])
      this.earn(fare)
    }

    for (const p of this.people) {
      if (p.stage === 'riding' && along > this.stops[p.to].along + MISSED && p.to < this.stops.length - 1) {
        this.say(`You missed ${this.stops[p.to].name}.`)
        p.to++
        this.upset(0.35, [p])
        this.onMistake('missed')
      }
      if (p.stage === 'waiting' || p.stage === 'riding') continue
      p.t += dt / p.seconds
      if (p.stage === 'boarding' && speed > MOVING && p.t < 0.6) {
        Object.assign(p, { stage: 'waiting', t: 0, seat: -1, mood: p.mood - 0.1 })
        this.onMistake('moved')
      }
      if (p.t < 1) continue
      if (p.stage === 'boarding') {
        p.stage = 'riding'
        this.collect(p)
      } else if (p.stage === 'leaving') {
        this.moods.push(p.mood)
        Object.assign(p, { stage: 'walking', t: 0, seconds: WALK_AWAY_SECONDS })
      }
    }
    this.people = this.people.filter((p) => p.stage !== 'walking' || p.t < 1)

    const stop = offRoute ? -1 : this.stops.findIndex((s) => Math.abs(s.along - along) < STOP_REACH)
    this.queue -= dt
    if (stop >= 0 && speed < STOPPED && this.queue <= 0) this.serve(v, stop)
    this.prompt = this.describe(along, stop, speed)
  }

  private serve(v: VehicleState, stop: number) {
    const off = this.in('riding').find((p) => p.to === stop)
    const taken = new Set(this.in('boarding', 'riding', 'leaving').map((p) => p.seat))
    const seat = Array.from({ length: SEATS }, (_, i) => i).find((i) => !taken.has(i))
    const next = off ?? (seat === undefined ? undefined : this.in('waiting').find((p) => p.from === stop))
    if (!next) return
    if (off) off.spot = this.spot(this.stops[stop], 8 + (off.id % 6))
    else next.seat = seat!
    next.stage = off ? 'leaving' : 'boarding'
    next.t = 0
    next.seconds = Math.min(7, 1.6 + Math.hypot(next.spot.x - v.x, next.spot.z - v.z) / 3.5)
    this.queue = QUEUE_GAP
  }

  private describe(along: number, here: number, speed: number) {
    if (this.busy) return 'Wait while passengers get on and off.'
    const next = here >= 0 && speed < STOPPED ? here : this.stops.findIndex((s) => s.along > along - STOP_REACH)
    if (next < 0 || this.stops[next].along - along > CALL_OUT) return ''
    const { off, on } = this.needs(next)
    if (off) return `Para po! ${count(off)} getting off at ${this.stops[next].name}.`
    if (on > 0) return `${count(on)} waiting at ${this.stops[next].name}.`
    if (this.aboard === SEATS) return 'The jeepney is full.'
    return here >= 0 && speed < STOPPED && here < this.stops.length - 1 ? 'All set. Drive to the next stop.' : ''
  }
}
