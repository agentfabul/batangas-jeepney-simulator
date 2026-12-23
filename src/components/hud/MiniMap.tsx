import { useEffect, useRef } from 'react'
import { useGame } from '../../stores/game.ts'
import type { MapOverview } from '../../types/map.ts'

const SCALE = 0.5
const SIZE = 210
const ZOOM = 0.42

const REACH = 800
const REDRAW_AFTER = 350

function drawRoads(el: HTMLCanvasElement, map: MapOverview, x: number, z: number) {
  el.width = el.height = REACH * 2 * SCALE
  const g = el.getContext('2d')!
  g.scale(SCALE, SCALE)
  g.translate(REACH - x, REACH - z)
  const close = map.roads.filter(({ p }) => p.some((v, i) => i % 2 === 0 && Math.abs(v - x) < REACH * 1.5 && Math.abs(p[i + 1] - z) < REACH * 1.5))
  g.lineCap = g.lineJoin = 'round'
  for (const [major, color] of [[false, '#8b8f99'], [true, '#e8e2d0']] as const) {
    g.strokeStyle = color
    for (const r of close) {
      if (['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c) !== major) continue
      g.lineWidth = Math.max(r.w, 6) + (major ? 4 : 0)
      g.beginPath()
      for (let i = 0; i < r.p.length; i += 2) g.lineTo(r.p[i], r.p[i + 1])
      g.stroke()
    }
  }
}

export function MiniMap({ size }: { size: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const { map } = useGame.getState()
    const roads = document.createElement('canvas')
    const middle = { x: Infinity, z: Infinity }
    const g = canvas.current!.getContext('2d')!
    const ratio = canvas.current!.width / SIZE
    const draw = () => {
      const { session } = useGame.getState()
      if (!session) return
      const { x, z, heading } = session.state
      if (Math.hypot(x - middle.x, z - middle.z) > REDRAW_AFTER) drawRoads(roads, map!, middle.x = x, middle.z = z)
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      g.fillStyle = '#23303a'
      g.fillRect(0, 0, SIZE, SIZE)
      g.translate(SIZE / 2, SIZE * 0.62)
      g.rotate(-heading)
      g.scale(ZOOM, ZOOM)
      g.translate(-x, -z)
      g.drawImage(roads, middle.x - REACH, middle.z - REACH, REACH * 2, REACH * 2)
      if (session.route) {
        const { pts, stops } = session.route
        g.strokeStyle = '#36c5f0'
        g.lineWidth = 11
        g.lineJoin = 'round'
        g.beginPath()
        for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
        g.stroke()
        for (const s of stops) {
          g.beginPath()
          g.arc(s.x, s.z, 13, 0, 7)
          g.fillStyle = s === session.progress?.nextStop ? '#ffc21a' : '#fffaec'
          g.fill()
        }
      }
      g.setTransform(ratio, 0, 0, ratio, (SIZE / 2) * ratio, SIZE * 0.62 * ratio)
      g.fillStyle = '#ffc21a'
      g.strokeStyle = '#14171f'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, -11)
      g.lineTo(8, 9)
      g.lineTo(0, 5)
      g.lineTo(-8, 9)
      g.closePath()
      g.fill()
      g.stroke()
    }
    draw()
    const timer = setInterval(draw, 66)
    return () => clearInterval(timer)
  }, [])
  return <canvas ref={canvas} width={SIZE * 2} height={SIZE * 2} style={{ width: size, height: size }} className="rounded-md border-2 border-paper/80" role="img" aria-label="Mini-map" />
}
