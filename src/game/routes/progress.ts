import type { RouteDirection, RouteStop } from '../../types/map.ts'
import { closestOnSegment } from '../maps/geometry.ts'

export interface RouteProgress {
  along: number
  remaining: number
  offRoute: boolean
  nextStop: RouteStop | undefined
  distanceToStop: number
  arrived: boolean
}

const OFF_ROUTE = 35
const LOOK_BACK = 60
const LOOK_AHEAD = 200
const STOP_PASSED = 15
const ARRIVE_WITHIN = 20

export class RouteTracker {
  private readonly route: RouteDirection
  private readonly along: number[] = [0]
  private at = 0

  constructor(route: RouteDirection) {
    this.route = route
    const p = route.pts
    for (let i = 2; i < p.length; i += 2) this.along.push(this.along.at(-1)! + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]))
  }

  update(x: number, z: number): RouteProgress {
    const p = this.route.pts
    let nearest = Infinity
    let along = this.at
    for (let i = 1; i < this.along.length; i++) {
      if (this.along[i] < this.at - LOOK_BACK || this.along[i - 1] > this.at + LOOK_AHEAD) continue
      const c = closestOnSegment(x, z, p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1])
      if (c.d < nearest) {
        nearest = c.d
        along = this.along[i - 1] + c.t * (this.along[i] - this.along[i - 1])
      }
    }
    const offRoute = nearest > OFF_ROUTE
    if (!offRoute) this.at = along
    const nextStop = this.route.stops.find((s) => s.along > Math.max(STOP_PASSED, this.at - STOP_PASSED))
    const remaining = this.along.at(-1)! - this.at
    return {
      along: this.at,
      remaining,
      offRoute,
      nextStop,
      distanceToStop: nextStop ? Math.max(0, nextStop.along - this.at) : 0,
      arrived: !offRoute && remaining < ARRIVE_WITHIN,
    }
  }

  pose(at = this.at) {
    const p = this.route.pts
    const i = Math.max(1, this.along.findIndex((a) => a > Math.min(at, this.along.at(-1)! - 1) + 0.5))
    const [ax, az, bx, bz] = p.slice(i * 2 - 2, i * 2 + 2)
    const t = (at - this.along[i - 1]) / (this.along[i] - this.along[i - 1] || 1)
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, heading: Math.atan2(bx - ax, -(bz - az)) }
  }
}
