import type { DriveInput } from '../vehicles/driving.ts'

export type Pedal = Exclude<keyof DriveInput, 'steer'>

const KEYS: Record<string, Pedal> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'handbrake', KeyH: 'horn',
}

export const noInput = (): DriveInput => ({ forward: false, back: false, left: false, right: false, handbrake: false, horn: false, steer: 0 })

export const driveInput = noInput()

export function createKeyboard(target: EventTarget, input = noInput()) {
  const set = (down: boolean) => (e: Event) => {
    const key = KEYS[(e as KeyboardEvent).code]
    if (!key || (e.target as Partial<Element> | null)?.tagName === 'INPUT') return
    input[key] = down
    if (down) e.preventDefault()
  }
  const down = set(true), up = set(false)
  const release = () => Object.assign(input, noInput())
  target.addEventListener('keydown', down)
  target.addEventListener('keyup', up)
  target.addEventListener('blur', release)
  return {
    input,
    release,
    dispose() {
      target.removeEventListener('keydown', down)
      target.removeEventListener('keyup', up)
      target.removeEventListener('blur', release)
    },
  }
}
