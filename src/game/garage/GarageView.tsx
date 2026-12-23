import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { type ComponentRef, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { createJeepney, type JeepneyLook } from '../vehicles/jeepneyModel.ts'
import { createRoom } from './room.ts'

export const VIEWS = {
  start: [2.5, 1.32, 8.4], front: [Math.PI, 1.38, 7.4], side: [Math.PI / 2, 1.42, 8.6], back: [0.25, 1.35, 7.6],
  hood: [2.55, 1.32, 5.6], glass: [Math.PI - 0.25, 1.34, 5.4], wheels: [1.75, 1.45, 6.4], seats: [0, 1.36, 5.2], roof: [2.4, 1.05, 8.2],
} satisfies Record<string, [turn: number, tilt: number, distance: number]>
export type ViewName = keyof typeof VIEWS

const WIDE = 1.35, FARTHEST = 11.2
const MIDDLE = new THREE.Vector3(0, 1.45, 0)

function Scene({ look, view, lights }: { look: JeepneyLook; view: { name: ViewName }; lights: boolean }) {
  const { gl, scene } = useThree()
  const shadow = QUALITY[useSettings((s) => s.quality)].shadow
  const room = useMemo(createRoom, [])
  const jeepney = useMemo(() => createJeepney(look), [look])
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const sky = useRef<THREE.HemisphereLight>(null), lamp = useRef<THREE.SpotLight>(null)
  const goal = useRef<ViewName | undefined>(undefined)
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useEffect(() => () => room.dispose(), [room])
  useEffect(() => () => jeepney.dispose(), [jeepney])
  useEffect(() => { goal.current = view.name }, [view])
  useEffect(() => {
    const maker = new THREE.PMREMGenerator(gl), stage = new RoomEnvironment()
    const target = maker.fromScene(stage, 0.04)
    scene.environment = target.texture
    stage.dispose()
    maker.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])

  useFrame(({ camera, size }, frame) => {
    const dt = Math.min(frame, 0.1), orbit = controls.current!
    const fade = (from: number, to: number) => THREE.MathUtils.damp(from, to, 5, dt)
    scene.environmentIntensity = fade(scene.environmentIntensity, lights ? 0.1 : 0.55)
    sky.current!.intensity = fade(sky.current!.intensity, lights ? 0.3 : 1.1)
    lamp.current!.intensity = fade(lamp.current!.intensity, lights ? 25 : 170)
    room.tube.emissiveIntensity = fade(room.tube.emissiveIntensity, lights ? 0.05 : 1.6)
    jeepney.animate(0, 0, false, 0, lights, lights ? 1 : 0, dt)
    if (goal.current) {
      const [turn, tilt, near] = VIEWS[goal.current]
      const distance = Math.min(FARTHEST, near * Math.max(1, (WIDE * size.height) / size.width))
      const now = new THREE.Spherical().setFromVector3(camera.position.clone().sub(MIDDLE))
      const gap = Math.atan2(Math.sin(turn - now.theta), Math.cos(turn - now.theta))
      const step = still ? 1 : 1 - Math.exp(-5 * dt)
      now.set(now.radius + (distance - now.radius) * step, now.phi + (tilt - now.phi) * step, now.theta + gap * step)
      camera.position.setFromSpherical(now).add(MIDDLE)
      if (Math.abs(gap) + Math.abs(distance - now.radius) + Math.abs(tilt - now.phi) < 0.01) goal.current = undefined
    }
    orbit.autoRotate = !still && !goal.current && view.name === 'start'
    orbit.update()
  })

  return (
    <>
      <primitive object={room.root} />
      <primitive object={jeepney.root} position-y={0.05} />
      <hemisphereLight ref={sky} args={['#fff6e4', '#7d7466', 1.1]} />
      <spotLight ref={lamp} position={[-4.5, 6, -5.5]} angle={0.95} penumbra={0.8} decay={1.6} intensity={170} color="#fff0d8" castShadow={shadow > 0} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} />
      <OrbitControls ref={controls} makeDefault target={MIDDLE} enablePan={false} enableDamping autoRotateSpeed={0.9} minDistance={4.6} maxDistance={FARTHEST} minPolarAngle={0.6} maxPolarAngle={1.52} onStart={() => { goal.current = undefined; view.name = 'front' }} />
    </>
  )
}

export function GarageView(props: { look: JeepneyLook; view: { name: ViewName }; lights: boolean }) {
  const { shadow, dpr } = QUALITY[useSettings((s) => s.quality)]
  return (
    <Canvas shadows={shadow > 0 ? 'percentage' : false} dpr={Math.min(devicePixelRatio, Math.max(dpr, 1.25))} camera={{ position: [4.4, 3.4, -6.4], fov: 42, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}>
      <Scene {...props} />
    </Canvas>
  )
}
