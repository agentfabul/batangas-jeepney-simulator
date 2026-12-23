import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function glowTexture() {
  const el = document.createElement('canvas')
  el.width = el.height = 64
  const g = el.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  for (const [at, light] of [[0, 1], [0.3, 0.55], [0.65, 0.16], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${light})`)
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(el)
}

export const poolMaterial = () => new THREE.MeshBasicMaterial({
  map: glowTexture(), color: '#ffcb85', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, visible: false,
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
})

const flat = (w: number, d: number, z: number, y: number) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, y, z)

export function streetLight() {
  const bulb = new THREE.BoxGeometry(0.28, 0.12, 0.62).translate(0, 6.9, -1.75)
  bulb.attributes.uv.array.fill(0.5)
  return mergeGeometries([flat(17, 17, -1.75, 0.13), bulb])
}

export const headlightPool = () => flat(5, 13, -8, 0.05)
