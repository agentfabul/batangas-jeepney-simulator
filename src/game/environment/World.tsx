import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../../stores/game.ts'
import { QUALITY, useSettings } from '../../stores/settings.ts'
import type { MapChunk } from '../../types/map.ts'
import { buildChunk, GRASS } from './buildChunk.ts'
import { ChunkStreamer } from './chunkStreamer.ts'

const READY_RADIUS = 160
const DETAIL_RADIUS = 150

async function loadChunk(key: string): Promise<MapChunk> {
  const response = await fetch(`/map/chunks/${key}.json`)
  if (!response.ok) throw new Error(`Section ${key} failed to load`)
  return response.json()
}

export function World() {
  const group = useRef<THREE.Group>(null)
  const land = useRef<THREE.Mesh>(null)
  const map = useGame((s) => s.map)!
  const world = useGame((s) => s.world)!
  const { radius, shadow } = QUALITY[useSettings((s) => s.quality)]
  const state = useRef<{ streamer: ChunkStreamer; built: Map<string, ReturnType<typeof buildChunk>> }>(null)

  useEffect(() => {
    const built = new Map<string, ReturnType<typeof buildChunk>>()
    const parent = group.current!
    state.current = { streamer: new ChunkStreamer(map.chunks, map.chunkSize, loadChunk), built }
    return () => {
      for (const [key, chunk] of built) {
        parent.remove(chunk.group)
        chunk.dispose()
        world.removeChunk(key)
      }
      state.current = null
    }
  }, [map, world, shadow])

  useFrame(() => {
    const { session, ready } = useGame.getState()
    if (!state.current || !session) return
    const { streamer, built } = state.current
    const { x, z } = session.state
    streamer.update(x, z, radius, performance.now())
    land.current!.position.set(x, -0.4, z)
    for (const [key, chunk] of built) {
      if (streamer.ready.has(key)) continue
      group.current!.remove(chunk.group)
      chunk.dispose()
      world.removeChunk(key)
      built.delete(key)
    }
    const next = streamer.around(x, z, radius).find((key) => streamer.ready.has(key) && !built.has(key))
    if (next) {
      const data = streamer.ready.get(next)!
      const chunk = buildChunk(next, data, map.chunkSize, shadow > 0)
      built.set(next, chunk)
      group.current!.add(chunk.group)
      world.addChunk(next, data)
    }
    const close = new Set(streamer.around(x, z, DETAIL_RADIUS))
    for (const [key, chunk] of built) chunk.setNear(close.has(key))
    if (!ready && streamer.around(x, z, READY_RADIUS).every((key) => built.has(key))) useGame.setState({ ready: true })
  })

  return (
    <>
      <group ref={group} />
      <mesh ref={land} rotation-x={-Math.PI / 2} renderOrder={3}>
        <planeGeometry args={[radius * 2.4, radius * 2.4]} />
        <meshLambertMaterial color={GRASS} />
      </mesh>
    </>
  )
}
