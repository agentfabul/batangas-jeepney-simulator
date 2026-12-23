import * as THREE from 'three'

export type Time = 'morning' | 'afternoon' | 'sunset' | 'night'
export type Weather = 'sunny' | 'cloudy' | 'rainy'

export const HOURS: Record<Time, number> = { morning: 7.3, afternoon: 13.5, sunset: 17.7, night: 21 }
const SKIES: Record<Weather, { cloud: number; rain: number }> = { sunny: { cloud: 0, rain: 0 }, cloudy: { cloud: 0.85, rain: 0 }, rainy: { cloud: 1, rain: 1 } }
const SECONDS_PER_HOUR = 60
const HOURS_PER_SECOND_TO_CHOICE = 6
const SUNRISE = 5.5, SUNSET = 18.5
const MOON = new THREE.Vector3(-60, 105, 45)

type Key = [hour: number, top: string, haze: string, sun: string, sky: string, ground: string, sunlight: number, skylight: number, night: number]
const NIGHT = ['#0b1433', '#1d2948', '#a9c0ff', '#7f95cf', '#30364e'] as const
const DAY = ['#59a2e2', '#cfe2e6', '#fff0d2', '#dcebf5', '#a39676'] as const
const KEYS: Key[] = [
  [0, ...NIGHT, 0.5, 0.6, 1],
  [4.8, ...NIGHT, 0.5, 0.6, 1],
  [SUNRISE, '#3b5288', '#c98a86', '#ffb98a', '#a99fc0', '#5d5a60', 0, 0.75, 0.6],
  [6.6, '#5c97d2', '#f5cfa6', '#ffc88f', '#e6dde2', '#988a70', 1.7, 1.15, 0],
  [8.5, '#5aa0df', '#d8e5e4', '#ffeac4', '#dcebf5', '#a39676', 2.5, 1.45, 0],
  [10, ...DAY, 2.7, 1.5, 0],
  [15.5, ...DAY, 2.7, 1.5, 0],
  [17, '#6397cc', '#f2d2a0', '#ffcb80', '#ebe0d6', '#a08c6c', 2.3, 1.25, 0],
  [17.8, '#5a68a6', '#f7a062', '#ff9850', '#e4bcae', '#8a6f62', 1.8, 0.95, 0.15],
  [SUNSET, '#303a70', '#b4637a', '#ff8a5a', '#a48fb4', '#554c5c', 0, 0.75, 0.6],
  [19.3, ...NIGHT, 0.5, 0.6, 1],
  [24, ...NIGHT, 0.5, 0.6, 1],
]

const toward = (value: number, target: number, step: number) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step))

export class Climate {
  hour = HOURS.morning
  cloud = 0
  rain = 0
  wet = 0
  night = 0
  sunlight = 2.7
  skylight = 1.5
  readonly top = new THREE.Color(DAY[0])
  readonly haze = new THREE.Color(DAY[1])
  readonly sun = new THREE.Color(DAY[2])
  readonly sky = new THREE.Color(DAY[3])
  readonly ground = new THREE.Color(DAY[4])
  readonly direction = new THREE.Vector3(70, 110, 55)
  weather: Weather = 'sunny'
  private lasts = 150
  private fresh = true
  private readonly mix = new THREE.Color()
  private readonly random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  get dark() {
    return Math.max(this.night, this.rain * 0.45)
  }

  get grip() {
    return 1 - this.wet * 0.2
  }

  update(dt: number, time: Time | 'changing', weather: Weather | 'changing', moving: boolean) {
    if (time === 'changing') this.hour = (this.hour + (moving ? dt / SECONDS_PER_HOUR : 0)) % 24
    else {
      const ahead = (HOURS[time] - this.hour + 24) % 24
      this.hour = (this.hour + (this.fresh ? ahead : Math.min(ahead, dt * HOURS_PER_SECOND_TO_CHOICE))) % 24
    }
    if (weather !== 'changing') this.weather = weather
    else if (moving && (this.lasts -= dt) < 0) {
      const roll = this.random()
      this.weather = this.weather === 'rainy' ? (roll < 0.5 ? 'cloudy' : 'sunny') : roll < 0.4 ? 'rainy' : roll < 0.65 ? 'cloudy' : 'sunny'
      this.lasts = 120 + this.random() * 150
    }
    const { cloud, rain } = SKIES[this.weather]
    this.cloud = this.fresh ? cloud : toward(this.cloud, cloud, dt / 8)
    this.rain = this.fresh ? rain : toward(this.rain, this.cloud > 0.7 ? rain : 0, dt / 6)
    this.wet = this.fresh ? rain : toward(this.wet, this.rain > 0.1 ? 1 : 0, this.rain > 0.1 ? dt / 10 : dt / 45)
    this.fresh = false
    this.light()
  }

  private light() {
    const { hour, cloud, rain, mix } = this
    const i = KEYS.findIndex((k) => k[0] > hour)
    const a = KEYS[i - 1], b = KEYS[i], t = (hour - a[0]) / (b[0] - a[0])
    ;[this.top, this.haze, this.sun, this.sky, this.ground].forEach((c, n) => c.set(a[n + 1] as string).lerp(mix.set(b[n + 1] as string), t))
    const [sunlight, skylight, night] = [6, 7, 8].map((n) => THREE.MathUtils.lerp(a[n] as number, b[n] as number, t))
    this.night = night
    this.sunlight = sunlight * (1 - cloud * 0.72)
    this.skylight = skylight * (1 - cloud * 0.06 - rain * 0.14)
    const grey = (this.haze.r * 0.3 + this.haze.g * 0.55 + this.haze.b * 0.15) * (0.95 - rain * 0.35)
    mix.setRGB(grey * 0.95, grey, grey * 1.06)
    this.haze.lerp(mix, cloud * 0.85)
    this.top.lerp(mix.multiplyScalar(0.8), cloud * 0.9)
    if (hour > SUNRISE && hour < SUNSET) {
      const angle = ((hour - 6) / 12) * Math.PI
      this.direction.set(Math.cos(angle) * 115, Math.max(26, Math.sin(angle) * 125), 55)
    } else this.direction.copy(MOON)
  }
}

export const climate = new Climate()
