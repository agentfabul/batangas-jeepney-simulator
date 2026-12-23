import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { climate } from '../environment/climate.ts'

const DROPS = { low: 600, medium: 1350, high: 2250 }

const shared = `
uniform float time;
uniform vec3 jeepney;
vec3 around(vec3 p, vec3 size) {
  vec3 low = vec3(cameraPosition.x - size.x * 0.5, 0.0, cameraPosition.z - size.z * 0.5);
  return low + mod(p - low, size);
}
float outside(vec3 p) {
  vec2 d = p.xz - jeepney.xy;
  float s = sin(jeepney.z), c = cos(jeepney.z);
  vec2 local = vec2(d.x * c + d.y * s, d.x * s - d.y * c);
  return abs(local.x) < 1.15 && local.y > -2.9 && local.y < 1.7 && p.y < 2.6 ? 0.0 : 1.0;
}`

const streakVertex = `${shared}
attribute float tail;
varying float show;
void main() {
  vec3 p = around(position + vec3(time * 1.5, -time * 17.0, 0.0), vec3(34.0, 16.0, 34.0));
  p.y += cameraPosition.y * 0.6 - 4.0;
  show = outside(p) * smoothstep(0.6, 2.5, distance(p, cameraPosition)) * step(0.0, p.y);
  p += tail * vec3(-0.05, 0.62, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

const splashVertex = `${shared}
attribute float tail;
uniform float zoom;
varying float show;
void main() {
  float life = fract(time * 2.6 + tail);
  vec3 p = around(position + floor(time * 2.6 + tail) * vec3(7.3, 0.0, 11.9), vec3(26.0, 1.0, 26.0));
  p.y = 0.16;
  show = outside(p) * (1.0 - life);
  vec4 view = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = (0.05 + life * 0.16) * zoom * projectionMatrix[1][1] / max(-view.z, 0.5);
}`

const fragment = (round: boolean) => `
uniform vec3 tint;
uniform float strength;
varying float show;
void main() {
  ${round ? 'float r = length((gl_PointCoord - 0.5) * vec2(2.0, 4.0)); if (r > 1.0) discard;' : ''}
  gl_FragColor = vec4(tint, show * strength);
  #include <colorspace_fragment>
}`

export function Rain() {
  const quality = useSettings((s) => s.quality)
  const { group, uniforms, dispose } = useMemo(() => {
    const count = DROPS[quality]
    const uniforms = { time: { value: 0 }, jeepney: { value: new THREE.Vector3() }, tint: { value: new THREE.Color() }, strength: { value: 0 }, zoom: { value: 1 } }
    const make = (ends: number, n: number) => {
      const at = new Float32Array(n * ends * 3), tail = new Float32Array(n * ends)
      for (let i = 0; i < n; i++) {
        const spot = [Math.random() * 34, Math.random() * 16, Math.random() * 34], phase = Math.random()
        for (let k = 0; k < ends; k++) {
          at.set(spot, (i * ends + k) * 3)
          tail[i * ends + k] = ends === 2 ? k : phase
        }
      }
      return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('tail', new THREE.BufferAttribute(tail, 1))
    }
    const material = (vertexShader: string, round: boolean) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: fragment(round), uniforms, transparent: true, depthWrite: false })
    const streaks = new THREE.LineSegments(make(2, count), material(streakVertex, false))
    const splashes = new THREE.Points(make(1, Math.floor(count / 3)), material(splashVertex, true))
    const group = new THREE.Group().add(streaks, splashes)
    for (const o of [streaks, splashes]) o.frustumCulled = false
    return { group, uniforms, dispose: () => [streaks, splashes].forEach((o) => { o.geometry.dispose(); o.material.dispose() }) }
  }, [quality])
  useEffect(() => dispose, [dispose])

  useFrame(({ gl }, dt) => {
    const { session, screen } = useGame.getState()
    group.visible = climate.rain > 0.02 && !!session
    if (!group.visible) return
    if (screen !== 'paused') uniforms.time.value = (uniforms.time.value + Math.min(dt, 0.1)) % 1000
    uniforms.jeepney.value.set(session!.state.x, session!.state.z, session!.state.heading)
    uniforms.tint.value.copy(climate.haze).lerp(new THREE.Color('#ffffff'), 0.35)
    uniforms.strength.value = climate.rain * (QUALITY[quality].shadow ? 0.42 : 0.5)
    uniforms.zoom.value = gl.domElement.height / 2
  })
  return <primitive object={group} />
}
