import { seededRandom } from '../maps/geometry.ts'

export const RATE = 22050
export type Samples = Float32Array<ArrayBuffer>

const TAU = Math.PI * 2
const make = (seconds: number): Samples => new Float32Array(Math.round(seconds * RATE))

function level(out: Samples, peak = 0.9) {
  const top = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
  return top ? out.map((v) => (v / top) * peak) : out
}

function mix(out: Samples, at: number, seconds: number, wave: (t: number) => number) {
  const start = Math.round(at * RATE), n = Math.round(seconds * RATE)
  for (let i = 0; i < n; i++) out[(start + i) % out.length] += wave(i / RATE)
}

export function noise(seconds = 2) {
  const random = seededRandom(11)
  return make(seconds).map(() => random() * 2 - 1)
}

export const ENGINE_RPM = 1500
const FIRING = 1 / 50

export function engine() {
  const out = make(FIRING * 16), random = seededRandom(7)
  for (let i = 0; i < 16; i++) {
    const power = [1, 0.82, 0.93, 0.76][i % 4] * (0.92 + random() * 0.16)
    mix(out, i * FIRING, 0.1, (t) => power * (0.6 * Math.sin(TAU * 105 * t) * Math.exp(-48 * t) + 0.75 * Math.sin(TAU * 340 * t) * Math.exp(-75 * t) + 0.45 * Math.sin(TAU * 820 * t) * Math.exp(-120 * t) + 0.55 * (random() * 2 - 1) * Math.exp(-240 * t)))
  }
  return level(out)
}

export function starter() {
  const out = make(0.95), random = seededRandom(3)
  mix(out, 0, 0.9, (t) => (0.6 + 0.4 * Math.sin(TAU * 8.5 * t)) * Math.min(1, t * 30, (0.9 - t) * 15) * (Math.sin(TAU * 150 * t) + 0.6 * Math.sin(TAU * 305 * t) + 0.4 * Math.sin(TAU * 1220 * t) + (random() - 0.5) * 0.7))
  return level(out)
}

export function shutdown() {
  const out = make(0.9), random = seededRandom(5)
  for (let i = 0, at = 0; i < 9; i++, at += 0.045 + i * 0.009) mix(out, at, 0.12, (t) => (1 - i / 10) * (Math.sin(TAU * 70 * t) * Math.exp(-35 * t) + 0.3 * (random() - 0.5) * Math.exp(-160 * t)))
  return level(out)
}

export function horn() {
  const out = make(0.5)
  for (const note of [392, 494]) for (let k = 1; k <= 9; k++) mix(out, 0, 0.5, (t) => Math.sin(TAU * note * k * t) / k ** 0.75)
  return level(out)
}

const ring = (t: number, tones: number[], decay: number) => tones.reduce((a, f, i) => a + Math.sin(TAU * f * t) / (i + 1), 0) * Math.exp(-decay * t)

export function clunk() {
  const out = make(0.22), random = seededRandom(9)
  mix(out, 0, 0.1, (t) => ring(t, [180, 430, 910], 55) + 0.6 * (random() - 0.5) * Math.exp(-120 * t))
  mix(out, 0.08, 0.13, (t) => 0.7 * ring(t, [140, 370], 45))
  return level(out)
}

export function coins() {
  const out = make(0.5)
  for (const [at, pitch] of [[0, 1], [0.07, 1.12], [0.16, 0.94]]) mix(out, at, 0.32, (t) => ring(t, [3150 * pitch, 5230 * pitch, 7480 * pitch], 17))
  return level(out)
}

export function knock() {
  const out = make(0.6)
  for (const at of [0, 0.15, 0.3]) mix(out, at, 0.2, (t) => ring(t, [620, 1480, 2390], 42))
  return level(out)
}

export function tick() {
  const out = make(0.04)
  mix(out, 0, 0.035, (t) => ring(t, [1900, 3300], 190))
  return level(out)
}

export function thud() {
  const out = make(0.6), random = seededRandom(13)
  mix(out, 0, 0.55, (t) => Math.sin(TAU * (75 - 30 * t) * t) * Math.exp(-9 * t) + 0.8 * (random() - 0.5) * Math.exp(-26 * t) + 0.25 * ring(t, [340, 890, 1530], 20))
  return level(out)
}

export function bird() {
  const out = make(1.1)
  for (const [at, from, to] of [[0, 2900, 3700], [0.17, 3500, 2800], [0.38, 2900, 3700], [0.55, 3500, 2800], [0.74, 3900, 3100]])
    mix(out, at, 0.12, (t) => Math.sin(TAU * (from + ((to - from) * t) / 0.24) * t) * Math.sin((Math.PI * t) / 0.12) ** 2)
  return level(out)
}

const VOWELS = [[730, 1190], [530, 1750], [300, 2200], [560, 900], [330, 860]]
const SPEAKERS = [{ pitch: 118, at: 0 }, { pitch: 205, at: 2.3 }, { pitch: 142, at: 5.1 }, { pitch: 228, at: 7.6 }]

function syllable(out: Samples, at: number, seconds: number, pitch: number, vowel: number[]) {
  let phase = 0
  const filters = vowel.map((f) => ({ a: 2 * 0.975 * Math.cos((TAU * f) / RATE), y1: 0, y2: 0 }))
  mix(out, at, seconds, (t) => {
    phase += (pitch * (1.06 - (0.16 * t) / seconds)) / RATE
    const pulse = phase >= 1 ? 1 : 0
    phase %= 1
    let sum = 0
    for (const f of filters) {
      const y = pulse + f.a * f.y1 - 0.9506 * f.y2
      f.y2 = f.y1
      f.y1 = y
      sum += y
    }
    return sum * Math.sin((Math.PI * t) / seconds)
  })
}

export function murmur() {
  const out = make(10), random = seededRandom(21)
  for (const { pitch, at } of SPEAKERS)
    for (let t = at; t < at + 2.6; t += 0.17 + random() * 0.09) if (random() > 0.14) syllable(out, t, 0.14 + random() * 0.08, pitch * (0.9 + random() * 0.24), VOWELS[Math.floor(random() * VOWELS.length)])
  return level(out)
}

const EIGHTH = 60 / 112 / 2
const CHORDS = { G: [43, 59, 62, 67], Em: [40, 59, 64, 67], C: [48, 60, 64, 67], D: [50, 57, 62, 66], Am: [45, 57, 60, 64] }
const SONG: [keyof typeof CHORDS, number[]][] = [
  ['G', [71, 0, 74, 0, 79, 0, 78, 76]], ['Em', [76, 0, 74, 71, 0, 71, 74, 0]], ['C', [72, 0, 76, 0, 79, 0, 76, 74]], ['D', [69, 0, 71, 72, 74, 0, 0, 0]],
  ['G', [71, 0, 74, 0, 79, 0, 78, 76]], ['Em', [76, 79, 0, 76, 74, 0, 71, 0]], ['C', [72, 74, 76, 0, 81, 0, 79, 76]], ['D', [78, 0, 76, 78, 74, 0, 0, 0]],
  ['C', [79, 0, 79, 76, 0, 72, 76, 0]], ['G', [74, 0, 74, 71, 0, 67, 71, 0]], ['Am', [72, 0, 72, 76, 0, 81, 79, 76]], ['D', [78, 0, 74, 0, 69, 0, 74, 0]],
  ['C', [79, 0, 76, 0, 72, 0, 76, 79]], ['D', [81, 0, 78, 0, 74, 0, 78, 81]], ['G', [83, 0, 79, 0, 74, 0, 71, 74]], ['G', [79, 0, 0, 0, 67, 0, 0, 0]],
]
export const SONG_SECONDS = SONG.length * 8 * EIGHTH

function pluck(out: Samples, at: number, note: number, power: number, seconds: number) {
  const f = 440 * 2 ** ((note - 69) / 12)
  const start = Math.round(at * RATE), n = Math.round(seconds * RATE)
  for (let k = 1; k <= 4; k++) {
    const fade = Math.exp(-(3 + 2 * k) / RATE), turn = 2 * fade * Math.cos((TAU * f * k) / RATE)
    let before = 0, now = ((power / k ** 1.2) * Math.sin((TAU * f * k) / RATE)) * fade
    for (let i = 1; i < n; i++) {
      out[(start + i) % out.length] += now * Math.min(1, (n - i) / 550)
      const next = turn * now - fade * fade * before
      before = now
      now = next
    }
  }
}

export function music() {
  const out = make(SONG_SECONDS)
  SONG.forEach(([chord, tune], bar) => {
    const [bass, ...strum] = CHORDS[chord], at = bar * 8 * EIGHTH
    for (const beat of [0, 4]) pluck(out, at + beat * EIGHTH, bass + (beat ? 7 : 0), 0.8, 0.6)
    for (const beat of [2, 5, 6]) strum.forEach((n, i) => pluck(out, at + beat * EIGHTH + i * 0.012, n, 0.22, 0.3))
    tune.forEach((n, i) => { if (n) pluck(out, at + i * EIGHTH, n, 0.6, 0.7) })
  })
  return level(out)
}

export function rain() {
  const out = make(3), random = seededRandom(23)
  let soft = 0
  for (let i = 0; i < out.length; i++) {
    soft += ((random() * 2 - 1) - soft) * 0.45
    out[i] = soft * 0.55
  }
  for (let i = 0; i < 420; i++) {
    const f = 1200 + random() * 3200, power = 0.15 + random() * 0.35
    mix(out, random() * 3, 0.02, (t) => power * Math.sin(TAU * f * t) * Math.exp(-260 * t))
  }
  return level(out)
}

export function crickets() {
  const out = make(4)
  for (const [f, start, gap] of [[4300, 0, 0.5], [3850, 0.21, 0.8], [4750, 0.37, 1]]) {
    for (let at = start; at < 4; at += gap)
      for (let k = 0; k < 3; k++) mix(out, at + k * 0.05, 0.04, (t) => Math.sin(TAU * f * t) * Math.sin((Math.PI * t) / 0.04) ** 2)
  }
  return level(out)
}
