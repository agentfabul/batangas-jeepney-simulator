import { useMemo } from 'react'
import type { MapOverview, RouteDirection } from '../types/map.ts'

const path = (p: number[]) => `M${p.map((v, i) => (i % 2 ? v.toFixed(0) : `${i ? 'L' : ''}${v.toFixed(0)} `)).join('')}`

export function RoutePreview({ map, route, color }: { map: MapOverview; route: RouteDirection; color: string }) {
  const { x, z, w, h, k, roads } = useMemo(() => {
    const xs = route.pts.filter((_, i) => i % 2 === 0), zs = route.pts.filter((_, i) => i % 2)
    const x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x, h = Math.max(...zs) - z
    const k = Math.max(w * 1.8, h) / 6000
    const drawn = map.roads.filter(({ c, p }) => c !== 'service' && c !== 'foot' && (k < 1.5 || c !== 'minor') && p[0] > x - w && p[0] < x + w * 2 && p[1] > z - h && p[1] < z + h * 2)
    return { x: x - 250 * k, z: z - 250 * k, w: w + 500 * k, h: h + 500 * k, k, roads: drawn.map((r) => path(r.p)).join('') }
  }, [map, route])
  const end = route.pts.slice(-2)
  return (
    <svg viewBox={`${x} ${z} ${w} ${h}`} className="h-full w-full rounded bg-[#e9e3d0]" role="img" aria-label={`Map of the route from ${route.from} to ${route.to}`}>
      <path d={roads} fill="none" stroke="#bdb49b" strokeWidth={14 * k} />
      <path d={path(route.pts)} fill="none" stroke="#14171f" strokeWidth={80 * k} strokeLinejoin="round" />
      <path d={path(route.pts)} fill="none" stroke={color} strokeWidth={48 * k} strokeLinejoin="round" />
      {route.stops.map((s) => <circle key={s.along} cx={s.x} cy={s.z} r={42 * k} fill="#fffaec" stroke="#14171f" strokeWidth={16 * k} />)}
      <circle cx={route.pts[0]} cy={route.pts[1]} r={85 * k} fill="#1f8a4c" stroke="#fffaec" strokeWidth={24 * k} />
      <circle cx={end[0]} cy={end[1]} r={85 * k} fill="#c4161c" stroke="#fffaec" strokeWidth={24 * k} />
    </svg>
  )
}
