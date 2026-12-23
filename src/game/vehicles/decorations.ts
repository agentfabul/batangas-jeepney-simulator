import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const BULBS = ['#ff3b30', '#ffd23c', '#3ddc84', '#38a3ff', '#ff6ad5']

export function starShape(points = 5, outer = 0.17, inner = 0.075) {
  return new THREE.Shape(Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer, a = Math.PI / 2 + (i * Math.PI) / points
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
  }))
}

export function partyLights() {
  const places: number[][] = []
  for (let z = -0.95; z < 2.8; z += 0.28) places.push([-1.1, 2.55, z], [1.1, 2.55, z])
  for (let x = -0.95; x < 1; x += 0.27) places.push([x, 2.58, 2.84])
  return mergeGeometries(places.map(([x, y, z], i) => {
    const bulb = new THREE.SphereGeometry(0.04, 8, 6).translate(x, y, z)
    const c = new THREE.Color(BULBS[Math.floor(i / 2) % BULBS.length])
    return bulb.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: bulb.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3))
  }))
}

export function garlandBeads() {
  return Array.from({ length: 19 }, (_, i) => {
    const a = (i / 19) * Math.PI * 2
    return new THREE.SphereGeometry(0.0125, 8, 6).translate(-0.24 + Math.sin(a) * 0.042, 2.03 - Math.cos(a) * 0.075, -0.95)
  })
}

export function trumpet(length: number) {
  const profile = [[0.012, 0], [0.02, length * 0.6], [0.04, length * 0.85], [0.085, length]]
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 18).rotateX(-Math.PI / 2)
}

export function artTexture(kind: string, accent: string, body: string, w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const g = el.getContext('2d')!
  const fill = (color: string, draw: () => void) => {
    g.fillStyle = color
    g.beginPath()
    draw()
    g.fill()
  }
  g.fillStyle = '#f4f1e6'
  g.fillRect(0, 0, w, h)
  if (kind === 'stripes') {
    for (const [at, size, color] of [[0.12, 0.2, body], [0.38, 0.28, accent], [0.72, 0.14, '#1c3f94']] as const) fill(color, () => g.rect(0, h * at, w, h * size))
  }
  if (kind === 'waves') {
    g.fillStyle = '#9ed4ee'
    g.fillRect(0, 0, w, h)
    for (const [base, color] of [[0.3, '#ffffff'], [0.4, '#2b86c5'], [0.62, '#ffffff'], [0.7, '#1c3f94']] as const) {
      fill(color, () => {
        g.moveTo(0, h)
        for (let x = 0; x <= w; x += 4) g.lineTo(x, h * (base + 0.1 * Math.sin((x / h) * 3.2 + base * 9)))
        g.lineTo(w, h)
      })
    }
  }
  if (kind === 'sun') {
    g.fillStyle = body
    g.fillRect(0, 0, w, h)
    for (let cx = h; cx < w + h; cx += h * 2.4) {
      for (let i = 0; i < 16; i += 2) fill(accent, () => { g.moveTo(cx, h); g.arc(cx, h, h * 1.15, Math.PI + (i * Math.PI) / 16, Math.PI + ((i + 1) * Math.PI) / 16) })
      fill('#fffaec', () => g.arc(cx, h, h * 0.42, Math.PI, 0))
      fill(accent, () => g.arc(cx, h, h * 0.32, Math.PI, 0))
    }
  }
  if (kind === 'fiesta') {
    const colors = [accent, '#1c3f94', '#1f8a4c', '#f08a1c', '#c2307a'], step = h * 0.45
    fill('#2a2c33', () => g.rect(0, h * 0.06, w, h * 0.05))
    fill('#2a2c33', () => g.rect(0, h * 0.52, w, h * 0.05))
    for (let i = 0; i * step < w; i++) for (const row of [0, 1]) {
      const x = i * step + (row * step) / 2, y = h * (0.1 + row * 0.46)
      fill(colors[(i + row * 2) % colors.length], () => { g.moveTo(x, y); g.lineTo(x + step * 0.86, y); g.lineTo(x + step * 0.43, y + h * 0.36) })
    }
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
