import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { audio } from '../audio/audio.ts'
import { CameraRig } from '../camera/cameraRig.ts'
import { createDrag } from '../camera/look.ts'
import { applyClimate, ROAD_Y } from '../environment/buildChunk.ts'
import { climate } from '../environment/climate.ts'
import { Rain } from '../effects/Rain.tsx'
import { Smoke } from '../effects/Smoke.tsx'
import { RouteGuide } from '../environment/RouteGuide.tsx'
import { Sky } from '../environment/Sky.tsx'
import { World } from '../environment/World.tsx'
import { People } from '../passengers/People.tsx'
import { levelAt, lookFor } from '../career/rules.ts'
import { useCareer } from '../../stores/career.ts'
import { TrafficView } from '../traffic/TrafficView.tsx'
import { allowed } from '../vehicles/custom.ts'
import { createJeepney } from '../vehicles/jeepneyModel.ts'
import { Mirrors } from '../vehicles/Mirrors.tsx'
import { onTilt, screenAngle, tiltAngle, tiltSteer } from '../../utils/tilt.ts'
import { createKeyboard, driveInput } from './input.ts'

const ARRIVED_SPEED = 1
const LOWEST_DPR = 0.6
const debug = new URLSearchParams(location.search).has('debug')

function SoftShadow() {
  const texture = useMemo(() => {
    const el = document.createElement('canvas')
    el.width = el.height = 64
    const g = el.getContext('2d')!
    const fade = g.createRadialGradient(32, 32, 8, 32, 32, 32)
    fade.addColorStop(0, 'rgba(0,0,0,.6)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(el)
  }, [])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
      <planeGeometry args={[3.6, 7.8]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

function Game({ jeepney }: { jeepney: ReturnType<typeof createJeepney> }) {
  const rig = useMemo(() => new CameraRig(), [])
  const session = useGame((s) => s.session)
  const screen = useGame((s) => s.screen)
  const plain = useSettings((s) => QUALITY[s.quality].shadow === 0)
  useEffect(() => { jeepney.cabin.visible = !plain }, [jeepney, plain])
  const sway = useRef({ speed: 0, pitch: 0, roll: 0 })

  useEffect(() => rig.reset(), [rig, session, screen === 'menu'])

  useEffect(() => createDrag(window, rig.look, () => useGame.getState().screen === 'driving'), [rig])

  useEffect(() => onTilt(({ beta, gamma }) => {
    if (beta === null || gamma === null) return
    const { touch, tilting } = useGame.getState(), { tilt, fullTilt } = useSettings.getState()
    const on = touch && tilt
    driveInput.steer = on ? tiltSteer(tiltAngle(beta, gamma, screenAngle()), fullTilt) : 0
    if (tilting !== on) useGame.setState({ tilting: on })
  }), [])

  useEffect(() => {
    const keyboard = createKeyboard(window, driveInput)
    const onKey = (e: KeyboardEvent) => {
      const game = useGame.getState()
      if (game.touch) useGame.setState({ touch: false })
      if (e.repeat) return
      if (e.code === 'Escape' && game.screen === 'driving') game.show('paused')
      else if (e.code === 'Escape' && game.screen === 'paused') game.show('driving')
      if (game.screen !== 'driving') return
      if (e.code === 'KeyC') useGame.setState({ camera: game.camera === 'chase' ? 'driver' : 'chase' })
      if (e.code === 'KeyM') useSettings.getState().set({ mirrors: !useSettings.getState().mirrors })
      if (e.code === 'KeyQ') game.session?.toggleSignal(-1)
      if (e.code === 'KeyL' && game.session) game.session.lights = !game.session.lightsOn(climate.dark)
      if (e.code === 'KeyR') game.session?.toggleSignal(1)
      const gears = game.session?.gearbox
      if (e.code === 'KeyX') gears?.shift(gears.gear + 1)
      if (e.code === 'KeyZ') gears?.shift(gears.gear - 1)
      if (e.code === 'Backspace') game.session?.returnToRoad()
    }
    const onWheel = (e: WheelEvent) => {
      if (useGame.getState().screen !== 'driving') return
      const { distance, set } = useSettings.getState()
      set({ distance: THREE.MathUtils.clamp(distance + Math.sign(e.deltaY) * 0.7, 6, 18) })
    }
    const onHidden = () => {
      if (document.hidden && useGame.getState().screen === 'driving') useGame.getState().show('paused')
    }
    const onTouch = () => useGame.setState({ touch: true })
    addEventListener('touchstart', onTouch, { passive: true })
    addEventListener('pointerup', audio.unlock)
    addEventListener('keydown', audio.unlock)
    document.addEventListener('visibilitychange', audio.hide)
    addEventListener('keydown', onKey)
    addEventListener('wheel', onWheel, { passive: true })
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      keyboard.dispose()
      removeEventListener('touchstart', onTouch)
      removeEventListener('pointerup', audio.unlock)
      removeEventListener('keydown', audio.unlock)
      document.removeEventListener('visibilitychange', audio.hide)
      removeEventListener('keydown', onKey)
      removeEventListener('wheel', onWheel)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [])

  useFrame(({ camera, clock }, frame) => {
    const game = useGame.getState()
    if (!game.session) return
    const dt = Math.min(frame, 0.1)
    const driving = game.screen === 'driving' && game.ready && !(game.touch && game.upright)
    const { time, weather } = useSettings.getState()
    climate.update(dt, time, weather, driving)
    applyClimate(climate)
    game.session.grip = climate.grip
    if (driving) {
      game.session.gearbox.manual = useSettings.getState().manual
      if (game.session.passengers) game.session.passengers.byHand = useSettings.getState().change
      if (game.session.traffic) game.session.traffic.density = useSettings.getState().traffic
      game.session.update(driveInput, frame)
    }
    const s = game.session.state

    const w = sway.current
    if (driving && dt > 0) {
      w.pitch = THREE.MathUtils.damp(w.pitch, THREE.MathUtils.clamp(((s.speed - w.speed) / dt) * 0.006, -0.05, 0.05), 6, dt)
      w.roll = THREE.MathUtils.damp(w.roll, THREE.MathUtils.clamp(s.speed * s.speed * Math.tan(s.steer) * 0.004, -0.06, 0.06), 5, dt)
    }
    w.speed = s.speed
    jeepney.root.position.set(s.x, ROAD_Y, s.z)
    jeepney.root.rotation.y = -s.heading
    jeepney.body.rotation.set(w.pitch, 0, w.roll)
    jeepney.animate(driving ? s.speed : 0, s.steer, s.braking, game.session.lit ? game.session.signal : 0, game.session.lightsOn(climate.dark), climate.night, dt)
    jeepney.root.updateMatrixWorld()

    const view = camera as THREE.PerspectiveCamera
    const menu = ['menu', 'routes', 'exit', 'career', 'profile'].includes(game.screen) || (game.screen === 'settings' && game.cameFrom === 'menu')
    audio.update({ session: game.session, driving, menu, ended: game.screen === 'arrived' || game.screen === 'tested', input: driveInput, volumes: useSettings.getState() }, dt)
    if (menu) rig.showcase(view, game.session, clock.elapsedTime)
    else if (game.camera === 'driver') rig.driver(view, jeepney.body, s.steer, s.speed, dt)
    else rig.chase(view, game.session, useSettings.getState().distance, useSettings.getState().height, dt)

    if (driving && game.session.progress?.arrived && Math.abs(s.speed) < ARRIVED_SPEED && !game.session.passengers!.aboard && !game.session.passengers!.busy) game.finish()
  }, -1)

  return (
    <>
      <primitive object={jeepney.root}>{plain && <SoftShadow />}</primitive>
      <People body={jeepney.body} />
    </>
  )
}

export function GameScene() {
  const { shadow, dpr } = QUALITY[useSettings((s) => s.quality)]
  const [sharpness, setSharpness] = useState(1)
  const best = Math.min(devicePixelRatio, dpr)
  const routeId = useGame((s) => s.routeId)
  const garage = useGame((s) => s.screen === 'garage')
  const wanted = useCareer(useShallow(({ design, xp, custom }) => ({ design, custom: custom[design], level: levelAt(xp) })))
  const [{ design, custom, level }, setLook] = useState(wanted)
  useEffect(() => { if (!garage) setLook(wanted) }, [garage, wanted])
  const jeepney = useMemo(() => createJeepney(lookFor(design, routeId, allowed(custom, level))), [design, custom, level, routeId])
  useEffect(() => () => jeepney.dispose(), [jeepney])
  return (
    <Canvas frameloop={garage ? 'never' : 'always'} shadows={shadow > 0 ? 'percentage' : false} dpr={LOWEST_DPR + (best - LOWEST_DPR) * sharpness} camera={{ near: 0.12, far: 1400, fov: 55 }} gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }}
      onCreated={(state) => { if (debug) Object.assign(window, { three: state, audio }) }}>
      <PerformanceMonitor factor={1} bounds={() => [48, 58]} onChange={({ factor }) => setSharpness(factor)} />
      <Game jeepney={jeepney} />
      <Sky />
      <World />
      <RouteGuide />
      <Smoke />
      <Rain />
      <TrafficView />
      <Mirrors body={jeepney.body} />
    </Canvas>
  )
}
