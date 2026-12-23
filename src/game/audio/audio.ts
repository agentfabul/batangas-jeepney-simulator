import type { GameSession } from '../engine/session.ts'
import { climate } from '../environment/climate.ts'
import type { DriveInput } from '../vehicles/driving.ts'
import { hear, trafficVoices } from './engine.ts'
import * as synth from './synth.ts'

export interface Volumes { master: number; vehicles: number; surroundings: number; music: number }
export interface Scene { session: GameSession; driving: boolean; menu: boolean; ended: boolean; input: DriveInput; volumes: Volumes }
type Bus = 'vehicles' | 'surroundings' | 'music'

const CRANK_SECONDS = 0.85
const SMOOTH = 0.06
const CRASH = 1.5
const HONK_AFTER = 5
const MUSIC = { menu: 1.3, driving: 0.35 }

export class GameAudio {
  ctx: AudioContext | undefined
  master: GainNode | undefined
  private buses!: Record<Bus, GainNode>
  private sounds!: Record<'starter' | 'shutdown' | 'horn' | 'clunk' | 'coins' | 'knock' | 'tick' | 'thud' | 'bird', AudioBuffer>
  private loops!: Record<'engine' | 'road' | 'squeal' | 'horn' | 'air' | 'murmur' | 'music' | 'rain' | 'crickets', ReturnType<GameAudio['loop']>>
  private others!: ReturnType<GameAudio['loop']>[]
  private slots: (number | undefined)[] = [undefined, undefined, undefined, undefined]
  private session: GameSession | undefined
  private running = 0
  private last = { fares: 0, speed: 0, calling: false, lit: false, gear: 1, refused: 0, stalled: false }
  private birdIn = 3
  private honkIn = 0

  unlock = () => {
    if (!this.ctx) this.build()
    if (!document.hidden) void this.ctx!.resume()
  }

  hide = () => {
    if (document.hidden) void this.ctx?.suspend()
    else void this.ctx?.resume()
  }

  private build() {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
    const bus = () => {
      const gain = ctx.createGain()
      gain.connect(this.master!)
      return gain
    }
    this.buses = { vehicles: bus(), surroundings: bus(), music: bus() }
    const buffer = (samples: synth.Samples) => {
      const b = ctx.createBuffer(1, samples.length, synth.RATE)
      b.copyToChannel(samples, 0)
      return b
    }
    const { starter, shutdown, clunk, coins, knock, tick, thud, bird } = synth
    const horn = buffer(synth.horn()), engine = buffer(synth.engine()), noise = buffer(synth.noise())
    this.sounds = { starter: buffer(starter()), shutdown: buffer(shutdown()), horn, clunk: buffer(clunk()), coins: buffer(coins()), knock: buffer(knock()), tick: buffer(tick()), thud: buffer(thud()), bird: buffer(bird()) }
    this.loops = {
      engine: this.loop(engine, 'vehicles', 'lowpass'), road: this.loop(noise, 'vehicles', 'lowpass'), squeal: this.loop(noise, 'vehicles', 'bandpass', 9), horn: this.loop(horn, 'vehicles', 'lowpass'),
      air: this.loop(noise, 'surroundings', 'lowpass'), murmur: this.loop(buffer(synth.murmur()), 'surroundings', 'lowpass'), music: this.loop(buffer(synth.music()), 'music', 'lowpass'),
      rain: this.loop(buffer(synth.rain()), 'surroundings', 'lowpass'), crickets: this.loop(buffer(synth.crickets()), 'surroundings', 'lowpass'),
    }
    this.others = this.slots.map(() => this.loop(engine, 'surroundings', 'lowpass'))
  }

  private loop(buffer: AudioBuffer, bus: Bus, type: BiquadFilterType, q = 0.7) {
    const ctx = this.ctx!, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner()
    source.buffer = buffer
    source.loop = true
    filter.type = type
    filter.Q.value = q
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(pan).connect(this.buses[bus])
    source.start(0, Math.random() * buffer.duration)
    const to = (param: AudioParam, value: number) => param.setTargetAtTime(value, ctx.currentTime, SMOOTH)
    return (level: number, cutoff = 9000, rate = 1, side = 0) => {
      to(gain.gain, level)
      to(filter.frequency, cutoff)
      to(source.playbackRate, rate)
      to(pan.pan, side)
    }
  }

  private play(name: keyof GameAudio['sounds'], bus: Bus, level: number, rate = 1, side = 0, seconds?: number) {
    const ctx = this.ctx!, source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner()
    source.buffer = this.sounds[name]
    source.playbackRate.value = rate
    gain.gain.value = level
    pan.pan.value = side
    source.connect(gain).connect(pan).connect(this.buses[bus])
    source.start(0, 0, seconds)
  }

  update({ session, driving, menu, ended, input, volumes }: Scene, dt: number) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.master!.gain.setTargetAtTime(volumes.master, now, SMOOTH)
    for (const bus of ['vehicles', 'surroundings', 'music'] as const) this.buses[bus].gain.setTargetAtTime(volumes[bus], now, SMOOTH)

    if (this.running && (menu || ended || session !== this.session)) {
      this.running = 0
      this.play('shutdown', 'vehicles', 0.5)
    }
    if (driving && !this.running) {
      this.session = session
      this.last = { fares: session.passengers?.fares ?? 0, speed: 0, calling: false, lit: false, gear: session.gearbox.gear, refused: session.gearbox.refused, stalled: false }
      this.play('starter', 'vehicles', 0.35)
    }
    if (driving) this.running += dt
    this.loops.music(menu ? MUSIC.menu : MUSIC.driving)
    this.loops.air(driving || menu ? 0.05 : 0, 480)
    const outside = driving || menu ? 1 : 0
    this.loops.rain(outside * climate.rain * 0.3, 6500)
    this.loops.crickets(outside * climate.night * (1 - climate.rain) * 0.07)
    if (!driving) return this.hush()
    this.drive(session, input)
    this.surround(session, dt)
  }

  private hush() {
    const { engine, road, squeal, horn, murmur } = this.loops
    for (const quiet of [engine, road, squeal, horn, murmur, ...this.others]) quiet(0)
  }

  private drive({ state, passengers, lit, gearbox }: GameSession, input: DriveInput) {
    const { last, loops } = this
    const { gear, refused, stalled, rpm, load } = gearbox
    const speed = Math.abs(state.speed)
    const started = this.running > CRANK_SECONDS
    if (gear !== last.gear) this.play('clunk', 'vehicles', gearbox.manual ? 0.4 : 0.22)
    if (refused !== last.refused) this.play('clunk', 'vehicles', 0.6, 0.55)
    if (stalled !== last.stalled) this.play(stalled ? 'shutdown' : 'starter', 'vehicles', 0.4)
    Object.assign(last, { gear, refused, stalled })
    loops.engine(started && !stalled ? 0.3 + load * 0.35 : 0, 500 + load * 1500 + rpm * 0.5, rpm / synth.ENGINE_RPM)
    loops.road(Math.min(0.16, speed * 0.009), 350 + speed * 45)
    loops.squeal(state.braking && speed > 1.5 ? Math.min(0.32, speed * 0.02) * (input.handbrake ? 1.6 : 1) : 0, input.handbrake ? 1500 : 2700)
    loops.horn(input.horn ? 1.1 : 0, 4200)
    if (last.speed - speed > CRASH) this.play('thud', 'vehicles', Math.min(0.9, (last.speed - speed) * 0.12))
    if (lit !== last.lit) this.play('tick', 'vehicles', 0.2, lit ? 1 : 0.8)
    last.speed = speed
    last.lit = lit
    if (!passengers) return
    if (passengers.fares > last.fares) this.play('coins', 'surroundings', 0.22)
    last.fares = passengers.fares
    const calling = passengers.prompt.startsWith('Para po')
    if (calling && !last.calling) this.play('knock', 'surroundings', 0.45)
    last.calling = calling
    loops.murmur(passengers.aboard > 1 ? 0.1 + passengers.aboard * 0.022 : 0, 2200)
  }

  private surround({ state, traffic }: GameSession, dt: number) {
    const voices = trafficVoices(traffic?.vehicles ?? [], state, this.slots)
    this.slots = voices.map((v) => v?.id)
    voices.forEach((v, i) => this.others[i](v ? v.level * 0.4 : 0, v ? 500 + v.level * 2500 : undefined, v?.rate, v?.pan))

    this.honkIn -= dt
    const stuck = this.honkIn < 0 && traffic?.vehicles.find((v) => v.waited > HONK_AFTER && hear(v, state, 35).level > 0)
    if (stuck) {
      const { level, pan } = hear(stuck, state, 35)
      this.play('horn', 'surroundings', 0.15 + level * 0.4, stuck.kind === 'motorcycle' || stuck.kind === 'tricycle' ? 1.45 : 1.12, pan, 0.3)
      this.honkIn = 6 + Math.random() * 6
    }
    if ((this.birdIn -= dt) < 0 && climate.dark < 0.3) {
      this.play('bird', 'surroundings', 0.05 + Math.random() * 0.06, 0.85 + Math.random() * 0.4, Math.random() * 1.6 - 0.8)
      this.birdIn = 3 + Math.random() * 7
    }
  }
}

export const audio = new GameAudio()
