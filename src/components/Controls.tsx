import { useSettings } from '../stores/settings.ts'

const PEDALS = { manual: [['W', 'Gas'], ['S', 'Brake'], ['X / Z', 'Gear up / down']], automatic: [['W', 'Accelerate'], ['S', 'Brake, then reverse']] }
const CONTROLS = [
  ['A / D', 'Steer'], ['Space', 'Handbrake'], ['Q / H / R', 'Signals and horn'], ['L', 'Headlights'],
  ['C / M', 'Camera / mirrors'], ['Drag / Scroll', 'Look / camera distance'], ['Backspace', 'Return to road'], ['Esc', 'Pause'],
]

export function Controls() {
  const manual = useSettings((s) => s.manual)
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg">
      {[...PEDALS[manual ? 'manual' : 'automatic'], ...CONTROLS].map(([key, action]) => (
        <div key={key} className="contents">
          <dt className="rounded bg-paper/15 px-2 text-center font-bold">{key}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  )
}
