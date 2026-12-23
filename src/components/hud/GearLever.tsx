import { type PointerEvent, useRef } from 'react'
import { type Gearbox, gearName } from '../../game/vehicles/gearbox.ts'

const GATE = [[1, 3, 5], [2, 4, -1]]
const GEARS = GATE.flat()

export function GearLever({ box, className = '' }: { box: Gearbox; className?: string }) {
  const wanted = useRef<number>(undefined)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    const column = Math.max(0, Math.min(2, Math.floor(((e.clientX - left) / width) * 3)))
    const y = (e.clientY - top) / height
    const gear = y < 0.37 ? GATE[0][column] : y > 0.63 ? GATE[1][column] : 0
    if (gear === wanted.current) return
    wanted.current = gear
    box.shift(gear)
  }
  const place = GEARS.indexOf(box.gear)
  const knob = place < 0 ? { left: '50%', top: '50%' } : { left: `${((place % 3) * 2 + 1) * 16.67}%`, top: place < 3 ? '20%' : '80%' }
  return (
    <div
      role="group" aria-label="Gear lever"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={(e) => { if (e.buttons) move(e) }}
      onLostPointerCapture={() => { wanted.current = undefined }} onContextMenu={(e) => e.preventDefault()}
      className={`touch-none rounded-lg border-2 border-paper/70 bg-ink/75 ${className}`}
    >
      <svg viewBox="0 0 96 60" preserveAspectRatio="none" className="absolute inset-0 size-full text-paper/45" aria-hidden="true">
        <path d="M16 12v36M48 12v36M80 12v36M16 30h64" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span style={knob} className="absolute size-9 -translate-1/2 rounded-full border-2 border-ink bg-sun transition-all duration-150" />
      {GEARS.map((gear, i) => (
        <button
          key={gear} type="button" aria-label={gear < 0 ? 'Reverse gear' : `Gear ${gear}`} aria-pressed={box.gear === gear}
          onClick={(e) => { if (e.detail === 0) box.shift(gear) }}
          style={{ left: `${(i % 3) * 33.3}%`, top: i < 3 ? 0 : '60%' }}
          className={`absolute grid h-2/5 w-1/3 place-items-center text-2xl font-bold ${box.gear === gear ? 'text-ink' : ''}`}
        >
          {gearName(gear)}
        </button>
      ))}
    </div>
  )
}
