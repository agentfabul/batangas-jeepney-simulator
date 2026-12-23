import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { driveInput, noInput } from '../engine/input.ts'
import { nearestRoad } from '../maps/roads.ts'
import { SmokePool, smokeRates, type PuffKind } from './smoke.ts'

const PUFFS = 140
const ROAD_CHECK_SECONDS = 0.2
const IDLE = noInput()

const vertexShader = `
attribute vec4 tint;
attribute vec2 shape;
uniform float zoom;
varying vec4 vTint;
varying float vTurn;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = tint.a > 0.0 ? shape.x * zoom * projectionMatrix[1][1] / max(-view.z, 0.1) : 0.0;
  vTint = vec4(tint.rgb, tint.a * smoothstep(0.6, 2.8, -view.z));
  vTurn = shape.y;
}`

const fragmentShader = `
uniform sampler2D puff;
varying vec4 vTint;
varying float vTurn;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float s = sin(vTurn), c = cos(vTurn);
  vec4 cloud = texture2D(puff, vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5);
  gl_FragColor = vec4(vTint.rgb * mix(0.8, 1.08, cloud.r), vTint.a * cloud.a);
}`

function puffTexture() {
  const el = document.createElement('canvas')
  el.width = el.height = 128
  const g = el.getContext('2d')!
  for (const [x, y, r, light] of [[64, 64, 38, 150], [42, 72, 25, 120], [86, 74, 24, 130], [52, 45, 25, 230], [78, 48, 23, 255], [64, 86, 22, 90]]) {
    const fade = g.createRadialGradient(x, y, r * 0.3, x, y, r)
    fade.addColorStop(0, `rgba(${light},${light},${light},.85)`)
    fade.addColorStop(1, `rgba(${light},${light},${light},0)`)
    g.fillStyle = fade
    g.fillRect(0, 0, 128, 128)
  }
  return new THREE.CanvasTexture(el)
}

export function Smoke() {
  const pool = useMemo(() => new SmokePool(PUFFS), [])
  const road = useRef({ wait: 0, off: false })
  const points = useMemo(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pool.position, 3))
    geometry.setAttribute('tint', new THREE.BufferAttribute(pool.color, 4))
    geometry.setAttribute('shape', new THREE.BufferAttribute(pool.shape, 2))
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false,
      uniforms: { zoom: { value: 1 }, puff: { value: puffTexture() } },
    })
    const cloud = new THREE.Points(geometry, material)
    cloud.frustumCulled = false
    return cloud
  }, [pool])

  useEffect(() => () => {
    points.geometry.dispose()
    points.material.uniforms.puff.value.dispose()
    points.material.dispose()
  }, [points])

  useFrame(({ gl }, frame) => {
    const { session, map, screen, ready } = useGame.getState()
    if (!session || !map || !ready || screen === 'paused') return
    const dt = Math.min(frame, 0.1)
    const s = session.state
    road.current.wait -= dt
    if (road.current.wait <= 0) {
      const near = nearestRoad(map, s.x, s.z)
      road.current = { wait: ROAD_CHECK_SECONDS, off: near.d > near.road.w / 2 + 0.5 }
    }
    const rates = smokeRates(s, screen === 'driving' ? driveInput : IDLE, road.current.off)
    if (QUALITY[useSettings.getState().quality].shadow === 0) for (const kind in rates) rates[kind as PuffKind] /= 2
    pool.emit(rates, s, dt)
    pool.update(dt)
    points.material.uniforms.zoom.value = gl.domElement.height / 2
    for (const name of ['position', 'tint', 'shape']) points.geometry.attributes[name].needsUpdate = true
  })

  return <primitive object={points} />
}
