import { type ReactNode, useEffect } from 'react'
import { driveInput, noInput, type Pedal } from '../../game/engine/input.ts'
import { climate } from '../../game/environment/climate.ts'
import { gearName } from '../../game/vehicles/gearbox.ts'
import { useGame } from '../../stores/game.ts'
import { useSettings } from '../../stores/settings.ts'
import { GearLever } from './GearLever.tsx'

function Hold({ action, label, className = '', children }: { action: Pedal; label: string; className?: string; children: ReactNode }) {
  const set = (down: boolean) => () => { driveInput[action] = down }
  return (
    <button
      type="button" aria-label={label}
      onPointerDown={(e) => { set(true)(); e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerUp={set(false)} onPointerCancel={set(false)} onLostPointerCapture={set(false)} onContextMenu={(e) => e.preventDefault()}
      className={`grid size-19 touch-none place-items-center rounded-lg border-2 border-paper/70 bg-ink/65 text-xl font-bold active:bg-sun active:text-ink ${className}`}
    >
      {children}
    </button>
  )
}

function Tap({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} className={`min-h-11 whitespace-nowrap rounded px-2.5 text-lg font-bold active:bg-sun active:text-ink ${on ? 'bg-sun text-ink' : 'bg-ink/75'}`}>{children}</button>
}

const Arrow = ({ flip, small }: { flip?: boolean; small?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`${small ? 'mx-auto size-6 text-orange-400 in-aria-pressed:text-ink' : 'size-10'} ${flip ? '-scale-x-100' : ''}`} aria-hidden="true"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" strokeWidth="4" /></svg>
)

export function TouchControls() {
  const { camera, session, show, tilting } = useGame()
  const manual = useSettings((s) => s.manual)
  const gears = session!.gearbox
  const lights = session!.lightsOn(climate.dark)
  const signal = session!.signal
  useEffect(() => () => { Object.assign(driveInput, noInput()) }, [])
  return (
    <div className="pointer-events-auto">
      <div className="absolute right-3 top-34 portrait:top-45 flex gap-1.5">
        <Tap label="Return to road" onClick={() => session?.returnToRoad()}>Reset</Tap>
        <Tap label="Change camera" onClick={() => useGame.setState({ camera: camera === 'chase' ? 'driver' : 'chase' })}>View</Tap>
        <Tap label="Pause" onClick={() => show('paused')}>Pause</Tap>
      </div>
      <div className="absolute bottom-29 left-3 flex w-40 gap-1.5 *:flex-1">
        <Tap label="Left turn signal" on={signal < 0} onClick={() => session!.toggleSignal(-1)}><Arrow small /></Tap>
        <Tap label="Headlights" on={lights} onClick={() => { session!.lights = !lights }}>Lights</Tap>
        <Tap label="Right turn signal" on={signal > 0} onClick={() => session!.toggleSignal(1)}><Arrow small flip /></Tap>
      </div>
      {tilting && manual && <GearLever box={gears} className="absolute! bottom-2 left-3 h-25 w-40" />}
      {!tilting && manual && (
        <div className="absolute bottom-36 right-3 flex items-center gap-1.5">
          <Tap label="Gear down" onClick={() => gears.shift(gears.gear - 1)}>Gear −</Tap>
          <span className="w-8 text-center font-sign text-2xl text-sun">{gearName(gears.gear)}</span>
          <Tap label="Gear up" onClick={() => gears.shift(gears.gear + 1)}>Gear +</Tap>
        </div>
      )}
      {!tilting && <div className="absolute bottom-8 left-3 flex gap-2">
        <Hold action="left" label="Steer left"><Arrow /></Hold>
        <Hold action="right" label="Steer right"><Arrow flip /></Hold>
      </div>}
      <div className="absolute bottom-8 right-3 flex items-end gap-2">
        <Hold action="horn" label="Horn">Horn</Hold>
        <Hold action="back" label={manual ? 'Brake' : 'Brake, then reverse'}>Brake</Hold>
        <Hold action="forward" label="Accelerate" className="h-26">Gas</Hold>
      </div>
    </div>
  )
}
