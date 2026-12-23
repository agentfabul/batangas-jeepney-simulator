import { useEffect, useState } from 'react'
import { Credit } from '../Credit.tsx'
import { useGame } from '../../stores/game.ts'
import { Controls } from '../Controls.tsx'
import { peso } from '../../game/passengers/fares.ts'
import { SEATS } from '../../game/passengers/service.ts'
import { gearName, TOP_RPM } from '../../game/vehicles/gearbox.ts'
import { mirrorLayout } from '../../game/vehicles/mirrorLayout.ts'
import { useSettings } from '../../stores/settings.ts'
import { FarePanel } from './FarePanel.tsx'
import { MiniMap } from './MiniMap.tsx'
import { TouchControls } from './TouchControls.tsx'

const HINT_SECONDS = 9

const distance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`)

export function Hud() {
  const session = useGame((s) => s.session)!
  const screen = useGame((s) => s.screen)
  const touch = useGame((s) => s.touch)
  const mode = useGame((s) => s.mode)
  const camera = useGame((s) => s.camera)
  const mirrors = useSettings((s) => s.mirrors)
  const [, refresh] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => refresh((n) => n + 1), 100)
    return () => clearInterval(timer)
  }, [])

  const { state, route, progress, seconds, passengers, traffic, record, gearbox } = session
  const revs = gearbox.rpm / TOP_RPM, { manual } = gearbox
  const shiftUp = manual && revs > 0.93 && gearbox.gear > 0 && gearbox.gear < 5
  const fast = record?.tooFast(state.speed)
  const message = gearbox.notice || record?.notice || (fast && `Slow down. The limit is ${record!.limit} km/h.`) || traffic?.notice || passengers?.notice || traffic?.prompt || passengers?.prompt
  const strip = mirrors && camera === 'chase' && screen === 'driving' ? mirrorLayout(innerWidth, innerHeight)?.inside : undefined
  return (
    <div className="pointer-events-none absolute inset-0 p-4">
      <section className="panel absolute left-3 top-3 max-w-[calc(100%-150px)] overflow-hidden sm:max-w-xs short:max-w-48!">
        <div className="stripes h-1.5" />
        <div className="px-4 py-2.5 short:py-1.5">
          {route && progress ? (
            <>
              <p className="text-xl font-bold leading-tight text-sun">{mode === 'test' ? 'Driving test' : `${route.from.split(' (')[0]} to ${route.to.split(' (')[0]}`}</p>
              <p className="mt-1 leading-tight">Next stop</p>
              <p className="text-2xl font-bold leading-tight short:text-lg short:leading-tight">{progress.nextStop?.name ?? route.to}</p>
              <p>{distance(progress.distanceToStop)} away, {distance(progress.remaining)} to go</p>
              <p className="font-bold">{passengers!.aboard}/{SEATS} passengers, {peso(passengers!.fares)}</p>
            </>
          ) : (
            <p className="text-xl font-bold text-sun">Free Drive</p>
          )}
        </div>
      </section>

      <div role="status" style={strip && { top: strip.y + strip.h + 6 }} className="absolute inset-x-0 top-60 px-4 text-center landscape:inset-x-56 landscape:top-4 landscape:px-0 lg:landscape:inset-x-80">
        {progress?.offRoute && <p className="inline-block rounded bg-pula px-5 py-2 text-xl font-bold">You left the route. {touch ? 'Tap Reset' : 'Press Backspace'} to return.</p>}
        {!progress?.offRoute && screen === 'driving' && message && <p className="panel inline-block px-5 py-2 text-xl font-bold short:py-1 short:text-lg">{message}</p>}
        {screen === 'driving' && progress?.arrived && !message && <p className="inline-block rounded bg-sun px-5 py-2 text-xl font-bold text-ink">You're at the terminal. Stop here.</p>}
      </div>

      {!touch && screen === 'driving' && seconds < HINT_SECONDS && <div className="panel absolute right-4 top-4 p-4"><Controls /></div>}

      <div className={`absolute ${touch ? 'right-3 top-3' : 'bottom-4 left-4'}`}><MiniMap size={touch ? 120 : 210} /></div>

      <section aria-label="Speed" className={`panel absolute ${touch ? 'inset-x-0 bottom-2 mx-auto w-fit px-3 pb-1 text-center portrait:bottom-36' : 'bottom-10 right-4 px-6 py-3 text-right'}`}>
        {manual && <span aria-label="Gear" className={`mr-3 inline-block rounded bg-sun px-2 text-center font-sign leading-tight text-ink ${touch ? 'text-2xl' : 'text-4xl'}`}>{gearName(gearbox.gear)}</span>}
        <span className={`font-sign leading-none tabular-nums ${touch ? 'text-4xl' : 'text-6xl'}`}>{Math.round(Math.abs(state.speed) * 3.6)}</span>
        <span className="ml-2 text-xl font-bold">km/h</span>
        {record && <span className={`text-lg font-bold ${touch ? 'ml-3' : 'mt-1 block'} ${fast ? 'text-[#ff8a80]' : ''}`}>Limit {record.limit}</span>}
        {manual && <div className="mt-1 h-1.5 overflow-hidden rounded bg-paper/20"><div className={`h-full ${shiftUp ? 'bg-pula' : 'bg-sun'}`} style={{ width: `${Math.min(100, revs * 100)}%` }} /></div>}
        <p className={`text-lg ${touch ? 'hidden' : ''}`}>{shiftUp ? 'Shift up' : manual ? `${Math.round(gearbox.rpm / 50) * 50} rpm` : state.speed < -0.1 ? 'Reverse' : state.braking ? 'Braking' : 'Drive'}</p>
      </section>
      {touch && screen === 'driving' && <TouchControls />}
      {passengers && screen === 'driving' && <FarePanel passengers={passengers} touch={touch} />}
      <div className="pointer-events-auto"><Credit /></div>
    </div>
  )
}
