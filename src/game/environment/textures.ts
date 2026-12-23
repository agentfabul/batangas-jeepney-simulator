import * as THREE from 'three'
import { seededRandom } from '../maps/geometry.ts'

export const WALL_ROWS = { houseGround: 0, houseUpper: 1, shopGround: 2, shopUpper: 3, school: 4, plain: 5, church: 6, warehouse: 7 } as const
export type WallRow = keyof typeof WALL_ROWS
export const WALL_ROW_COUNT = 8
export const SHOP_SIGN_COUNT = 16

const SHOP_SIGNS: [string, string, string][] = [
  ['SARI-SARI STORE', '#c8102e', '#ffffff'], ['CARINDERIA', '#0b6e4f', '#ffe45c'], ['LOMI HOUSE', '#ffc21a', '#7a1212'], ['BAKERY', '#6b3e1f', '#ffe9c7'],
  ['BOTIKA', '#ffffff', '#0a7d3b'], ['HARDWARE', '#1c3f94', '#ffd400'], ['VULCANIZING', '#1d1d1f', '#ffcc00'], ['KAPENG BARAKO', '#3a2114', '#f3dfc1'],
  ['LECHON MANOK', '#e8590c', '#ffffff'], ['BARBER SHOP', '#ffffff', '#c8102e'], ['WATER STATION', '#0077b6', '#ffffff'], ['MOTOR PARTS', '#b00020', '#ffffff'],
  ['RTW & UKAY', '#d63384', '#ffffff'], ['SCHOOL SUPPLIES', '#f8f0dc', '#1c3f94'], ['PRINT & XEROX', '#3b2f8f', '#ffffff'], ['BIGASAN', '#f4d35e', '#26411f'],
]

function canvas(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return { el, g: el.getContext('2d')! }
}

function texture(el: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function speckle(g: CanvasRenderingContext2D, size: number, count: number, light: number, dark: number) {
  const rnd = seededRandom(7)
  for (let i = 0; i < count; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${rnd() * light})` : `rgba(0,0,0,${rnd() * dark})`
    const r = 1 + rnd() * 3
    g.fillRect(rnd() * size, rnd() * size, r, r)
  }
}

export function noiseTexture(base: string, light: number, dark: number) {
  const { el, g } = canvas(256, 256)
  g.fillStyle = base
  g.fillRect(0, 0, 256, 256)
  speckle(g, 256, 5000, light, dark)
  return texture(el, true)
}

export function wallTexture() {
  const W = 1024, H = 256
  const { el, g } = canvas(W, H * WALL_ROW_COUNT)
  const { el: lit, g: lamps } = canvas(W / 2, (H * WALL_ROW_COUNT) / 2)
  const rnd = seededRandom(3), chance = seededRandom(8)
  lamps.scale(0.5, 0.5)
  lamps.fillStyle = '#000000'
  lamps.fillRect(0, 0, W, H * WALL_ROW_COUNT)
  const px = W / 8, py = H / 3.1
  let top = 0
  const rect = (x: number, y: number, w: number, h: number, fill: string) => {
    g.fillStyle = fill
    g.fillRect(x * px, top + H - (y + h) * py, w * px, h * py)
  }
  const light = (x: number, y: number, w: number, h: number, strength: number) => {
    lamps.fillStyle = `rgba(255,205,130,${strength})`
    lamps.fillRect(x * px, top + H - (y + h) * py, w * px, h * py)
  }
  const glass = (x: number, y: number, w: number, h: number) => {
    const y0 = top + H - (y + h) * py
    const grad = g.createLinearGradient(0, y0, 0, y0 + h * py)
    grad.addColorStop(0, '#8fb6c9')
    grad.addColorStop(0.5, '#486b7e')
    grad.addColorStop(1, '#2b4451')
    g.fillStyle = grad
    g.fillRect(x * px, y0, w * px, h * py)
    if (chance() < 0.7) light(x, y, w, h, 0.45 + chance() * 0.5)
  }
  const window = (x: number, y: number, w: number, h: number, bars: number, frame = '#fbfaf5') => {
    rect(x - 0.09, y - 0.09, w + 0.18, h + 0.18, frame)
    glass(x, y, w, h)
    for (let i = 1; i < bars; i++) rect(x + (w * i) / bars - 0.02, y, 0.04, h, frame)
    rect(x - 0.15, y - 0.17, w + 0.3, 0.08, '#d9d4c7')
    rect(x - 0.12, y + h + 0.09, w + 0.24, 0.05, 'rgba(0,0,0,.22)')
  }
  const jalousie = (x: number, y: number, w: number, h: number) => {
    window(x, y, w, h, 2)
    for (let k = 0.1; k < h; k += 0.14) rect(x, y + k, w, 0.03, 'rgba(235,245,248,.65)')
  }
  const row = (r: WallRow, draw: () => void) => {
    top = WALL_ROWS[r] * H
    g.save()
    g.beginPath()
    g.rect(0, top, W, H)
    g.clip()
    g.fillStyle = '#ffffff'
    g.fillRect(0, top, W, H)
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(60,50,40,${rnd() * 0.05})`
      g.fillRect(rnd() * W, top + rnd() * H, 6 + rnd() * 50, 2 + rnd() * 8)
    }
    draw()
    g.restore()
  }
  const damp = () => {
    const grad = g.createLinearGradient(0, top + H - 40, 0, top + H)
    grad.addColorStop(0, 'rgba(70,55,40,0)')
    grad.addColorStop(1, 'rgba(70,55,40,.35)')
    g.fillStyle = grad
    g.fillRect(0, top + H - 40, W, 40)
  }

  row('houseGround', () => {
    damp()
    rect(0.6, 0, 1.1, 2.2, '#f3ead6')
    rect(0.68, 0, 0.94, 2.12, '#7b4a2a')
    rect(0.8, 1.15, 0.7, 0.75, '#935c37')
    rect(0.8, 0.25, 0.7, 0.7, '#935c37')
    window(2.3, 1, 1.25, 1.15, 5)
    window(5, 0.95, 2, 1.2, 7)
  })
  row('houseUpper', () => {
    rect(0, 0, 8, 0.12, 'rgba(0,0,0,.14)')
    jalousie(1.1, 0.9, 1.7, 1.3)
    jalousie(5.2, 0.9, 1.6, 1.3)
  })
  row('shopGround', () => {
    rect(0.3, 0, 3.4, 2.5, '#4a4f55')
    rect(0.4, 0, 3.2, 2.35, '#2a2420')
    const goods = ['#e63946', '#ffd166', '#06a77d', '#3a86ff', '#ff7f11', '#f1f1f1', '#9b5de5']
    for (let s = 0; s < 4; s++) {
      rect(0.5, 0.5 + s * 0.45, 3, 0.04, '#a98458')
      for (let x = 0.52; x < 3.4; x += 0.15) rect(x, 0.54 + s * 0.45, 0.12, 0.16 + rnd() * 0.16, goods[Math.floor(rnd() * goods.length)])
    }
    light(0.4, 0.5, 3.2, 1.6, 0.6)
    rect(0.4, 0, 3.2, 0.5, '#8c6239')
    rect(0.4, 2.12, 3.2, 0.23, '#9aa1a8')
    window(4.4, 0.15, 1.9, 2.2, 2, '#d5dade')
    window(6.5, 0.05, 1, 2.3, 1, '#d5dade')
    damp()
  })
  row('shopUpper', () => {
    rect(0, 0, 8, 0.14, 'rgba(0,0,0,.16)')
    window(0.7, 0.85, 2.6, 1.4, 4)
    window(4.7, 0.85, 1.6, 1.4, 2)
    rect(6.75, 0.9, 0.8, 0.5, '#dfe3e6')
    for (let i = 0; i < 5; i++) rect(6.8, 0.96 + i * 0.08, 0.5, 0.03, '#8b949b')
  })
  row('school', () => {
    rect(0, 0, 8, 0.75, '#c9e2c4')
    rect(0, 0.75, 8, 0.06, '#5d8a57')
    jalousie(0.4, 1.05, 3.1, 1.15)
    rect(4.3, 0, 1, 2.2, '#3f6f4c')
    jalousie(5.7, 1.05, 1.9, 1.15)
    rect(0, 2.85, 8, 0.1, '#5d8a57')
  })
  row('plain', damp)
  row('church', () => {
    for (const x of [1.3, 5.3]) {
      const cx = (x + 0.7) * px, y0 = top + H - 1.7 * py
      for (const [grow, fill] of [[0.14, '#efe6cf'], [0, '#365f86']] as const) {
        g.fillStyle = fill
        g.beginPath()
        g.ellipse(cx, y0, (0.7 + grow) * px, (0.8 + grow) * py, 0, Math.PI, 0)
        g.lineTo(cx + (0.7 + grow) * px, top + H - (0.4 - grow) * py)
        g.lineTo(cx - (0.7 + grow) * px, top + H - (0.4 - grow) * py)
        g.fill()
      }
      for (const [dx, c] of [[0.2, '#e9b949'], [0.62, '#c8553d'], [1.02, '#5fa777']] as const) rect(x + dx, 0.55, 0.2, 1.2, c)
    }
  })
  row('warehouse', () => {
    for (let x = 0; x < 8; x += 0.2) rect(x, 0, 0.08, 3.1, 'rgba(0,0,0,.13)')
    damp()
  })
  return { map: texture(el, true), emissiveMap: texture(lit, true) }
}

export function roofTexture() {
  const { el, g } = canvas(128, 128)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 128, 128)
  for (let x = 8; x < 128; x += 16) {
    g.fillStyle = 'rgba(0,0,0,.2)'
    g.fillRect(x, 0, 5, 128)
    g.fillStyle = 'rgba(0,0,0,.08)'
    g.fillRect(x + 5, 0, 4, 128)
  }
  return texture(el, true)
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, font: string) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  do g.font = `${size}px ${font}`
  while (g.measureText(text).width > maxWidth && --size > 10)
  g.fillText(text, x, y)
}

export function shopSignTexture() {
  const { el, g } = canvas(1024, 1024)
  SHOP_SIGNS.forEach(([text, back, ink], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128
    g.fillStyle = back
    g.fillRect(x, y, 512, 128)
    g.strokeStyle = ink
    g.lineWidth = 6
    g.strokeRect(x + 9, y + 9, 494, 110)
    g.fillStyle = ink
    fitText(g, text, x + 256, y + 68, 450, 62, 'Bungee, sans-serif')
  })
  return texture(el)
}

export function nameAtlas(names: string[], style: (name: string) => [string, string]) {
  const rows = Math.ceil(names.length / 4)
  const { el, g } = canvas(1024, rows * 64)
  names.forEach((name, i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 64
    const [back, ink] = style(name)
    g.fillStyle = back
    g.fillRect(x, y, 256, 64)
    g.fillStyle = ink
    g.fillRect(x, y + 58, 256, 6)
    fitText(g, name.toUpperCase(), x + 128, y + 31, 236, 36, 'Bungee, sans-serif')
  })
  const cell = (name: string): [number, number, number, number] => {
    const i = names.indexOf(name)
    return [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / rows, (i % 4) / 4 + 0.25, 1 - Math.floor(i / 4) / rows]
  }
  return { map: texture(el), cell }
}

export function boardTexture(text: string, back: string, ink: string, w = 1024, h = 200) {
  const { el, g } = canvas(w, h)
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.strokeStyle = ink
  g.lineWidth = h * 0.04
  g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14)
  g.fillStyle = ink
  fitText(g, text, w / 2, h * 0.53, w - h * 0.5, h * 0.62, 'Bungee, sans-serif')
  return texture(el)
}

export function headerTexture(name: string, color: string) {
  const { el, g } = canvas(1024, 300)
  g.translate(512, 150)
  for (let i = 0; i < 28; i++) {
    g.rotate(Math.PI / 14)
    g.fillStyle = i % 2 ? '#ffffff' : color
    g.beginPath()
    g.moveTo(-16, 0)
    g.lineTo(0, i % 3 ? 128 : 146)
    g.lineTo(16, 0)
    g.fill()
  }
  g.transform(1, -0.06, -0.12, 1, 0, 0)
  g.lineJoin = 'round'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '122px Bungee, sans-serif'
  for (const [width, stroke] of [[44, '#14171f'], [22, '#ffffff']] as const) {
    g.lineWidth = width
    g.strokeStyle = stroke
    g.strokeText(name, 0, 8, 860)
  }
  const fill = g.createLinearGradient(0, -50, 0, 60)
  fill.addColorStop(0, '#8fd0f2')
  fill.addColorStop(0.55, '#2f7fc4')
  fill.addColorStop(1, '#1c3f94')
  g.fillStyle = fill
  g.fillText(name, 0, 8, 860)
  return texture(el)
}

export function chevronTexture() {
  const { el, g } = canvas(64, 64)
  g.strokeStyle = '#fff'
  g.lineWidth = 12
  g.beginPath()
  g.moveTo(8, 46)
  g.lineTo(32, 20)
  g.lineTo(56, 46)
  g.stroke()
  return texture(el, true)
}
