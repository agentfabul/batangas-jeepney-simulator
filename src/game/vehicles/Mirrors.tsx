import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import { MIRRORS, type MirrorName } from './jeepneyModel.ts'
import { driverMirror, INSIDE_SHAPE, type MirrorBox, mirrorLayout } from './mirrorLayout.ts'

const VIEWS: Record<MirrorName, { eye: number[]; aim: number[]; fov: number; shape: number }> = {
  inside: { eye: [0, 2.24, -0.3], aim: [0, 1.5, 2], fov: 46, shape: INSIDE_SHAPE },
  left: { eye: [-1.34, 1.98, -1], aim: [-2.8, 1.2, 9], fov: 38, shape: 1.25 },
  right: { eye: [1.34, 1.98, -1], aim: [2.8, 1.2, 9], fov: 38, shape: 1.25 },
}
const TURNS: MirrorName[] = ['inside', 'left', 'inside', 'right']
const FRAME = 3
const DEPTH = 0.2

function flipped(g: THREE.BufferGeometry) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
  return g
}

function createMirror(name: MirrorName, body: THREE.Object3D) {
  const { fov, shape } = VIEWS[name]
  const { at, turn, size } = MIRRORS[name]
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType })
  const camera = new THREE.PerspectiveCamera(fov, shape, 0.05, 1400)
  const glassMaterial = new THREE.MeshBasicMaterial({ map: target.texture })
  const screenMaterial = new THREE.MeshBasicMaterial({ map: target.texture, transparent: true, depthTest: false, depthWrite: false, fog: false })
  const frameMaterial = new THREE.MeshBasicMaterial({ color: '#14171f', transparent: true, depthTest: false, depthWrite: false, fog: false })
  const glassShape = flipped(new THREE.PlaneGeometry(size[0], size[1])), plane = flipped(new THREE.PlaneGeometry(1, 1))
  const glass = new THREE.Mesh(glassShape, glassMaterial)
  glass.position.set(at[0], at[1], at[2]).add(new THREE.Vector3(0, 0, 0.042).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn))
  glass.rotation.y = turn
  body.add(glass)
  const frame = new THREE.Mesh(plane, frameMaterial), screen = new THREE.Mesh(plane, screenMaterial)
  frame.renderOrder = 1000
  screen.renderOrder = 1001
  frame.frustumCulled = screen.frustumCulled = false
  return {
    name, target, camera, glass, frame, screen,
    dispose() {
      body.remove(glass)
      for (const o of [target, glassMaterial, screenMaterial, frameMaterial, glassShape, plane]) o.dispose()
    },
  }
}

export function Mirrors({ body }: { body: THREE.Object3D }) {
  const strip = useMemo(() => new THREE.Group(), [])
  const mirrors = useMemo(() => (Object.keys(VIEWS) as MirrorName[]).map((name) => createMirror(name, body)), [body])
  const turn = useMemo(() => ({ count: 0 }), [])
  useEffect(() => {
    strip.add(...mirrors.flatMap((m) => [m.frame, m.screen]))
    return () => {
      strip.clear()
      mirrors.forEach((m) => m.dispose())
    }
  }, [strip, mirrors])

  useFrame(({ gl, scene, camera, size }) => {
    const { screen, camera: view, touch } = useGame.getState()
    const { quality, mirrors: shown } = useSettings.getState()
    strip.visible = false
    if (screen !== 'driving') return

    const low = QUALITY[quality].shadow === 0
    const count = turn.count++
    if (!low || count % 2 === 0) {
      const { name, target, camera: eye, glass } = mirrors.find((m) => m.name === TURNS[(low ? count / 2 : count) % TURNS.length])!
      const { eye: from, aim, shape } = VIEWS[name]
      const high = low ? 128 : 256
      target.setSize(Math.round(high * shape), high)
      body.localToWorld(eye.position.fromArray(from))
      eye.lookAt(body.localToWorld(new THREE.Vector3().fromArray(aim)))
      const shadows = gl.shadowMap.autoUpdate
      gl.shadowMap.autoUpdate = false
      glass.visible = false
      gl.setRenderTarget(target)
      gl.render(scene, eye)
      gl.setRenderTarget(null)
      glass.visible = true
      gl.shadowMap.autoUpdate = shadows
    }

    if (!shown) return
    const layout: Partial<Record<MirrorName, MirrorBox>> | undefined = view === 'driver' ? { right: driverMirror(size.width, size.height, touch) } : mirrorLayout(size.width, size.height)
    strip.visible = true
    strip.position.copy(camera.position)
    strip.quaternion.copy(camera.quaternion)
    const unit = (2 * DEPTH * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))) / size.height
    for (const { name, frame, screen: picture } of mirrors) {
      const box = layout?.[name]
      frame.visible = picture.visible = !!box
      if (!box) continue
      const { x, y, w, h } = box
      picture.position.set((x + w / 2 - size.width / 2) * unit, (size.height / 2 - y - h / 2) * unit, -DEPTH)
      frame.position.copy(picture.position)
      picture.scale.set((w - 2 * FRAME) * unit, (h - 2 * FRAME) * unit, 1)
      frame.scale.set(w * unit, h * unit, 1)
    }
  })

  return <primitive object={strip} />
}
