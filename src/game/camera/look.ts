const TURN = 0.006
const LOWEST = -0.28, HIGHEST = 1.15
const DRIVING_SPEED = 1

export class Look {
  yaw = 0
  pitch = 0
  held = false

  drag(dx: number, dy: number) {
    const yaw = this.yaw + dx * TURN
    this.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
    this.pitch = Math.max(LOWEST, Math.min(HIGHEST, this.pitch + dy * TURN))
  }

  settle(speed: number, dt: number) {
    if (this.held || Math.abs(speed) < DRIVING_SPEED) return
    const keep = Math.exp(-2 * dt)
    this.yaw *= keep
    this.pitch *= keep
  }

  reset() {
    this.yaw = this.pitch = 0
  }
}

export function createDrag(target: EventTarget, look: Look, allowed: () => boolean) {
  let finger: number | undefined
  let x = 0, y = 0
  const down = (event: Event) => {
    const e = event as PointerEvent
    if (finger !== undefined || !allowed() || (e.target as Element).closest?.('button, a, input, [role=group]')) return
    finger = e.pointerId
    x = e.clientX
    y = e.clientY
    look.held = true
  }
  const move = (event: Event) => {
    const e = event as PointerEvent
    if (e.pointerId !== finger) return
    if (e.buttons === 0) return up(e)
    if (allowed()) look.drag(e.clientX - x, e.clientY - y)
    x = e.clientX
    y = e.clientY
  }
  const up = (event: Event) => {
    if ((event as PointerEvent).pointerId !== finger) return
    finger = undefined
    look.held = false
  }
  const events: [string, (e: Event) => void][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]
  events.forEach(([name, run]) => target.addEventListener(name, run))
  return () => {
    events.forEach(([name, run]) => target.removeEventListener(name, run))
    look.held = false
  }
}
