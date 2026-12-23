import { useSettings } from '../stores/settings.ts'
import { askTilt } from '../utils/tilt.ts'
import { Button } from './Button.tsx'

export function SteeringChoice() {
  const { tilt, set } = useSettings()
  return (
    <fieldset>
      <legend className="mb-2 text-xl font-bold">Steering</legend>
      <div className="flex gap-2">
        <Button aria-pressed={tilt} primary={tilt} onClick={() => { set({ tilt: true }); askTilt() }}>Tilt the phone</Button>
        <Button aria-pressed={!tilt} primary={!tilt} onClick={() => set({ tilt: false })}>Arrow buttons</Button>
      </div>
      {tilt && !isSecureContext && <p className="mt-2 text-base text-paper/80">Tilt only works when the address starts with https. Until then you get the arrow buttons.</p>}
    </fieldset>
  )
}
