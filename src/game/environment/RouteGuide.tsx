import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { useSettings } from '../../stores/settings.ts'
import type { MapOverview, RouteDirection, RouteStop } from '../../types/map.ts'
import { laneOffset, nearestRoad } from '../maps/roads.ts'
import { chevronTexture } from './textures.ts'

const WIDTH = 0.7

function ribbon(map: MapOverview, route: RouteDirection) {
  const { pts } = route
  const count = pts.length / 2
  const lanes = Array.from({ length: count - 1 }, (_, i) => laneOffset(nearestRoad(map, (pts[i * 2] + pts[i * 2 + 2]) / 2, (pts[i * 2 + 1] + pts[i * 2 + 3]) / 2).road))
  const position: number[] = [], uv: number[] = [], index: number[] = []
  let along = 0
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1)
    const dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1]
    const l = Math.hypot(dx, dz) || 1
    const offset = (lanes[a] + lanes[Math.min(i, count - 2)]) / 2
    if (i) along += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1])
    for (const side of [-1, 1]) {
      const o = offset + side * WIDTH
      position.push(pts[i * 2] - (dz / l) * o, 0.14, pts[i * 2 + 1] + (dx / l) * o)
      uv.push((side + 1) / 2, along / 2.6)
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

export function RouteGuide() {
  const map = useGame((s) => s.map)!
  const session = useGame((s) => s.session)
  const guide = useSettings((s) => s.guide)
  const beacon = useRef<THREE.Mesh>(null)
  const marked = useRef<RouteStop>(undefined)
  const route = session?.route
  const texture = useMemo(chevronTexture, [])
  const geometry = useMemo(() => route && ribbon(map, route), [map, route])
  useEffect(() => () => geometry?.dispose(), [geometry])

  useFrame((_, dt) => {
    texture.offset.y = (texture.offset.y - dt * 0.6) % 1
    const stop = session?.progress?.nextStop
    if (!beacon.current) return
    beacon.current.visible = !!stop
    if (!stop || stop === marked.current) return
    marked.current = stop
    const { x, z } = session!.passengers!.spot(stop, 0)
    beacon.current.position.set(x, 2.5, z)
  })

  if (!geometry) return null
  return (
    <>
      {guide && (
        <mesh geometry={geometry} frustumCulled={false}>
          <meshBasicMaterial map={texture} color="#36c5f0" transparent opacity={0.75} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh ref={beacon}>
        <cylinderGeometry args={[3.2, 3.2, 5, 32, 1, true]} />
        <meshBasicMaterial color="#ffc21a" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  )
}
