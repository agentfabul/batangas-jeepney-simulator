import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../maps/geometry.ts'

function paint(g: THREE.BufferGeometry, low: string, high: string) {
  const flat = g.index ? g.toNonIndexed() : g
  flat.computeBoundingBox()
  const { min, max } = flat.boundingBox!
  const a = new THREE.Color(low), b = new THREE.Color(high), c = new THREE.Color()
  const p = flat.attributes.position
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) c.lerpColors(a, b, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(colors, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  flat.deleteAttribute('uv')
  return flat
}

function blob(r: number, x: number, y: number, z: number, seed: number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 - seed) * Math.sin(v.y * 3.3 + seed)
    v.multiplyScalar(1 + n * 0.16)
    p.setXYZ(i, v.x, v.y * 0.82, v.z)
    g.attributes.normal.setXYZ(i, ...v.normalize().toArray())
  }
  return g.translate(x, y, z)
}

export function broadleafTree() {
  const rnd = seededRandom(5)
  const crown = [blob(2.3, 0, 5.2, 0, 1)]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    crown.push(blob(1.3 + rnd() * 0.5, Math.cos(a) * 1.9, 4.3 + rnd() * 1.3, Math.sin(a) * 1.9, i + 2))
  }
  const trunk = new THREE.CylinderGeometry(0.18, 0.32, 3.8, 7).translate(0, 1.9, 0)
  return mergeGeometries([paint(trunk, '#5b4330', '#7a5c41'), paint(mergeGeometries(crown), '#2f6b2c', '#7fb243')])
}

function leaf(length: number, width: number, rise: number, droop: number, segments: number) {
  const g = new THREE.PlaneGeometry(width, length, 2, segments).rotateX(-Math.PI / 2).translate(0, 0, length / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / length
    p.setX(i, p.getX(i) * (0.35 + Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) * 0.9))
    p.setY(i, rise * t - droop * t * t - Math.abs(p.getX(i)) * 0.45)
  }
  g.computeVertexNormals()
  return g
}

export function distantBroadleaf() {
  const trunk = new THREE.CylinderGeometry(0.25, 0.25, 3.6, 3, 1, true).translate(0, 1.8, 0)
  return mergeGeometries([paint(trunk, '#5b4330', '#7a5c41'), paint(blob(3.1, 0, 4.9, 0, 1), '#2f6b2c', '#7fb243')])
}

export function distantCoconut() {
  const trunk = new THREE.CylinderGeometry(0.16, 0.2, 8.2, 3, 1, true).translate(0.6, 4.1, 0)
  const fronds = Array.from({ length: 6 }, (_, i) => leaf(3.3, 1, 0.9, 2.8, 2).rotateY((i / 6) * Math.PI * 2).translate(1, 8.2, 0))
  return mergeGeometries([paint(trunk, '#75624e', '#a08b70'), paint(mergeGeometries(fronds), '#3d7a2b', '#8fc04a')])
}

export function coconutTree() {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 4, 0), new THREE.Vector3(1.1, 8.2, 0))
  const trunk = paint(new THREE.TubeGeometry(curve, 8, 0.17, 6), '#75624e', '#a08b70')
  const fronds = Array.from({ length: 11 }, (_, i) =>
    leaf(3.4, 0.85, i % 2 ? 1.3 : 0.5, 2.8, 6).rotateY((i / 11) * Math.PI * 2).translate(1.1, 8.2, 0))
  const nuts = [0, 2, 4].map((a) => new THREE.SphereGeometry(0.17, 6, 5).translate(1.1 + Math.cos(a) * 0.25, 7.95, Math.sin(a) * 0.25))
  return mergeGeometries([trunk, paint(mergeGeometries(fronds), '#3d7a2b', '#8fc04a'), paint(mergeGeometries(nuts), '#6d8f2f', '#9bb83f')])
}

export function bananaPlant() {
  const stem = new THREE.CylinderGeometry(0.1, 0.16, 1.7, 6).translate(0, 0.85, 0)
  const leaves = Array.from({ length: 7 }, (_, i) => leaf(1.9, 0.6, 1.5, 1.5, 5).rotateY(i * 0.95).translate(0, 1.6, 0))
  return mergeGeometries([paint(stem, '#6f8a3d', '#9db658'), paint(mergeGeometries(leaves), '#4c9a32', '#a5d157')])
}

function solid(g: THREE.BufferGeometry, color: string) {
  return paint(g, color, color)
}

export function utilityPole() {
  return mergeGeometries([
    solid(new THREE.CylinderGeometry(0.11, 0.17, 8.4, 8).translate(0, 4.2, 0), '#8d8a84'),
    solid(new THREE.BoxGeometry(1.8, 0.12, 0.12).translate(0, 7.7, 0), '#6b5844'),
    solid(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 8).translate(0.32, 6.9, 0), '#aab0b3'),
  ])
}

export function streetLamp() {
  return mergeGeometries([
    solid(new THREE.CylinderGeometry(0.06, 0.1, 7, 8).translate(0, 3.5, 0), '#5d6c74'),
    solid(new THREE.BoxGeometry(0.07, 0.07, 1.8).translate(0, 6.95, -0.8), '#5d6c74'),
    solid(new THREE.BoxGeometry(0.26, 0.1, 0.6).translate(0, 6.92, -1.75), '#f2efdf'),
  ])
}

export const LENS_HEIGHT = { red: 4.86, yellow: 4.4, green: 3.94 }

export function trafficLight() {
  const lens = (y: number, c: string) => solid(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14).rotateX(Math.PI / 2).translate(0, y, 0.21), c)
  return mergeGeometries([
    solid(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8).translate(0, 2.2, 0), '#4a5054'),
    solid(new THREE.BoxGeometry(0.5, 1.5, 0.38).translate(0, 4.4, 0), '#1f2326'),
    lens(LENS_HEIGHT.red, '#4a1a18'), lens(LENS_HEIGHT.yellow, '#4a3d16'), lens(LENS_HEIGHT.green, '#173d26'),
  ])
}
