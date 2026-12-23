import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { climate } from './climate.ts'

const vertexShader = `
varying vec3 dir;
void main() {
  dir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const fragmentShader = `
varying vec3 dir;
uniform vec3 haze;
uniform vec3 top;
uniform vec3 glow;
uniform vec3 sun;
uniform float cover;
uniform float night;
uniform float time;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 d = normalize(dir);
  float up = max(d.y, 0.0);
  vec3 c = mix(haze, top, pow(smoothstep(0.0, 0.75, up), 0.7));
  vec2 p = d.xz / (up + 0.18) * 1.5 + time * 0.004;
  float n = noise(p) * 0.5 + noise(p * 2.1) * 0.28 + noise(p * 4.3) * 0.14 + noise(p * 8.7) * 0.08;
  float cloud = smoothstep(0.5 - cover * 0.42, 0.68 - cover * 0.3, n) * smoothstep(0.03, 0.22, up);
  float clear = 1.0 - max(cloud, cover * 0.95);
  vec2 cell = floor(d.xz / (up + 0.35) * 90.0);
  float star = step(0.9965, hash(cell)) * smoothstep(0.1, 0.35, up) * (0.6 + 0.4 * sin(time * 2.0 + hash(cell + 3.0) * 40.0));
  c += star * night * clear;
  float facing = max(dot(d, sun), 0.0);
  vec3 bright = mix(mix(haze, vec3(1.0), 0.75), haze * 1.25, max(night, cover));
  c = mix(c, mix(bright * vec3(0.80, 0.86, 0.92), bright, smoothstep(0.52, 0.8, n)), cloud * mix(0.9, 0.55, night));
  c += glow * (pow(facing, 350.0) * 1.5 * (1.0 - night) + pow(facing, 9.0) * 0.22 * (1.0 - night)) * (1.0 - cover * 0.95);
  c += vec3(0.95, 0.96, 1.0) * smoothstep(0.99945, 0.9996, facing) * night * clear;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

export function Sky() {
  const { gl, scene } = useThree()
  const { radius, shadow } = QUALITY[useSettings((s) => s.quality)]
  const light = useRef<THREE.DirectionalLight>(null)
  const ambient = useRef<THREE.HemisphereLight>(null)
  const dome = useRef<THREE.Group>(null)
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      haze: { value: new THREE.Color('#cfe2e6') }, top: { value: new THREE.Color('#59a2e2') }, glow: { value: new THREE.Color('#fff0d2') },
      sun: { value: new THREE.Vector3(70, 110, 55).normalize() }, time: { value: 0 }, cover: { value: 0 }, night: { value: 0 },
    },
  }), [])

  useEffect(() => {
    const surroundings = new THREE.Scene()
    surroundings.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), material))
    const floor = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: '#7c7a70' }))
    surroundings.add(floor)
    const generator = new THREE.PMREMGenerator(gl)
    const target = generator.fromScene(surroundings, 0.02)
    scene.environment = target.texture
    generator.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene, material])

  useEffect(() => {
    scene.fog = new THREE.Fog(climate.haze, radius * 0.45, radius * 0.98)
  }, [scene, radius])

  useFrame(({ camera, clock }) => {
    const { uniforms } = material, { sun, direction } = climate
    uniforms.time.value = clock.elapsedTime
    uniforms.haze.value.copy(climate.haze)
    uniforms.top.value.copy(climate.top)
    uniforms.glow.value.copy(sun)
    uniforms.sun.value.copy(direction).normalize()
    uniforms.cover.value = climate.cloud
    uniforms.night.value = climate.night
    const fog = scene.fog as THREE.Fog
    fog.color.copy(climate.haze)
    fog.near = radius * (0.45 - climate.rain * 0.3)
    fog.far = radius * (0.98 - climate.rain * 0.2)
    scene.environmentIntensity = Math.min(1, climate.skylight / 1.5) * (1 - climate.night * 0.65)
    ambient.current!.color.copy(climate.sky)
    ambient.current!.groundColor.copy(climate.ground)
    ambient.current!.intensity = climate.skylight
    dome.current!.position.set(camera.position.x, 0, camera.position.z)
    const s = useGame.getState().session?.state
    if (!s || !light.current) return
    const x = Math.round((s.x + Math.sin(s.heading) * 22) / 2) * 2, z = Math.round((s.z - Math.cos(s.heading) * 22) / 2) * 2
    light.current.target.position.set(x, 0, z)
    light.current.target.updateMatrixWorld()
    light.current.position.set(x + direction.x, direction.y, z + direction.z)
    light.current.color.copy(sun)
    light.current.intensity = climate.sunlight
  })

  const reach = shadow > 1024 ? 85 : 60
  return (
    <>
      <group ref={dome}>
        <mesh material={material} renderOrder={4} frustumCulled={false}><sphereGeometry args={[1000, 32, 20]} /></mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.3} renderOrder={3}><circleGeometry args={[1000, 40]} /><meshLambertMaterial color="#93a566" /></mesh>
      </group>
      <hemisphereLight ref={ambient} />
      <directionalLight
        key={shadow} ref={light} castShadow={shadow > 0} shadow-mapSize={[shadow || 1, shadow || 1]}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={20} shadow-camera-far={280} shadow-bias={-0.0006} shadow-normalBias={0.05}
      />
    </>
  )
}
