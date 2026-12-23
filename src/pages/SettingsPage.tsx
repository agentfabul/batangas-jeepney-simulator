import { Button } from '../components/Button.tsx'
import { SteeringChoice } from '../components/SteeringChoice.tsx'
import { useGame } from '../stores/game.ts'
import type { Time, Weather } from '../game/environment/climate.ts'
import type { Density } from '../game/traffic/traffic.ts'
import { type Quality, useSettings } from '../stores/settings.ts'

const QUALITIES: [Quality, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]

const TRAFFIC: [Density, string][] = [['off', 'Off'], ['light', 'Light'], ['normal', 'Normal'], ['heavy', 'Heavy']]

const TIMES: [Time | 'changing', string][] = [['changing', 'Changing'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['sunset', 'Sunset'], ['night', 'Night']]

const WEATHERS: [Weather | 'changing', string][] = [['changing', 'Changing'], ['sunny', 'Sunny'], ['cloudy', 'Cloudy'], ['rainy', 'Rainy']]

const VOLUMES = [['master', 'All sounds'], ['vehicles', 'Jeepney'], ['surroundings', 'Traffic, people and street'], ['music', 'Music']] as const

function Slider({ label, text, value, min, max, step = 0.1, onChange }: { label: string; text: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-xl font-bold">{label}<span>{text}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-sun" />
    </label>
  )
}

export function SettingsPage() {
  const { cameFrom, show, touch } = useGame()
  const settings = useSettings()
  const { quality, distance, height, guide, change, traffic, mirrors, time, weather, manual, tilt, fullTilt, set } = settings
  return (
    <div className="absolute inset-0 flex overflow-y-auto bg-ink/85 p-6">
      <div className="m-auto w-full max-w-lg">
        <h1 className="font-sign text-4xl text-sun">Settings</h1>
        <div className="stripes my-5 h-2" />
        <div className="space-y-6">
          <fieldset>
            <legend className="mb-2 text-xl font-bold">Gears</legend>
            <div className="flex gap-2">
              <Button aria-pressed={manual} primary={manual} onClick={() => set({ manual: true })}>Real gears</Button>
              <Button aria-pressed={!manual} primary={!manual} onClick={() => set({ manual: false })}>Automatic</Button>
            </div>
            <p className="mt-2 text-base text-paper/80">{manual ? 'Start in 1st, then shift up as the engine gets loud. Use R to go back.' : 'The jeepney changes gears for you.'}</p>
          </fieldset>
          {touch && (
            <div>
              <SteeringChoice />
              {tilt && <div className="mt-3"><Slider label="Tilt for a full turn" text={`${fullTilt}°`} value={fullTilt} min={15} max={45} step={1} onChange={(v) => set({ fullTilt: v })} /></div>}
            </div>
          )}
          <fieldset>
            <legend className="mb-2 text-xl font-bold">Time of day</legend>
            <div className="flex flex-wrap gap-2">
              {TIMES.map(([id, label]) => <Button key={id} aria-pressed={time === id} primary={time === id} onClick={() => set({ time: id })}>{label}</Button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xl font-bold">Weather</legend>
            <div className="flex flex-wrap gap-2">
              {WEATHERS.map(([id, label]) => <Button key={id} aria-pressed={weather === id} primary={weather === id} onClick={() => set({ weather: id })}>{label}</Button>)}
            </div>
            <p className="mt-2 text-base text-paper/80">Roads are slippery in the rain, so brake earlier.</p>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xl font-bold">Graphics</legend>
            <div className="flex gap-2">
              {QUALITIES.map(([id, label]) => <Button key={id} aria-pressed={quality === id} primary={quality === id} onClick={() => set({ quality: id })}>{label}</Button>)}
            </div>
            <p className="mt-2 text-base text-paper/80">Choose Low if the game feels slow.</p>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xl font-bold">Traffic and people</legend>
            <div className="flex flex-wrap gap-2">
              {TRAFFIC.map(([id, label]) => <Button key={id} aria-pressed={traffic === id} primary={traffic === id} onClick={() => set({ traffic: id })}>{label}</Button>)}
            </div>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 text-xl font-bold text-sun">Volume</legend>
            {VOLUMES.map(([id, label]) => <Slider key={id} label={label} text={`${Math.round(settings[id] * 100)}%`} value={settings[id]} min={0} max={1} step={0.05} onChange={(v) => set({ [id]: v })} />)}
          </fieldset>
          <Slider label="Camera distance" text={`${distance.toFixed(1)} m`} value={distance} min={6} max={18} onChange={(v) => set({ distance: v })} />
          <Slider label="Camera height" text={`${height.toFixed(1)} m`} value={height} min={2} max={9} onChange={(v) => set({ height: v })} />
          <label className="flex items-center gap-3 text-xl font-bold">
            <input type="checkbox" checked={guide} onChange={(e) => set({ guide: e.target.checked })} className="size-6 accent-sun" />
            Show route arrows on the road
          </label>
          <label className="flex items-center gap-3 text-xl font-bold">
            <input type="checkbox" checked={mirrors} onChange={(e) => set({ mirrors: e.target.checked })} className="size-6 accent-sun" />
            Show mirrors at the top of the screen
          </label>
          <label className="flex items-center gap-3 text-xl font-bold">
            <input type="checkbox" checked={change} onChange={(e) => set({ change: e.target.checked })} className="size-6 accent-sun" />
            Give passengers their change myself
          </label>
        </div>
        <Button primary className="mt-8" onClick={() => show(cameFrom)}>Done</Button>
      </div>
    </div>
  )
}
