import { useEffect, useState } from 'react'
import { COINS, handOver, peso } from '../../game/passengers/fares.ts'
import type { PassengerService } from '../../game/passengers/service.ts'
import { Money } from './Money.tsx'

const WHO = { student: 'Student', worker: 'Worker', senior: 'Senior citizen', commuter: 'Commuter' }

export function FarePanel({ passengers, touch }: { passengers: PassengerService; touch: boolean }) {
  const [tray, setTray] = useState<number[]>([])
  const [payment] = passengers.payments
  const given = tray.reduce((a, b) => a + b, 0)
  const give = () => { if (passengers.giveChange(given)) setTray([]) }
  const add = (value: number) => setTray((t) => (t.length < 14 ? [...t, value] : t))

  useEffect(() => setTray([]), [payment])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const value = COINS[Number(e.key) - 1]
      if (value) add(value)
      if (e.key === '0') setTray([])
      if (e.key === 'Enter' && !e.repeat) give()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (!payment) return null
  const more = passengers.payments.length - 1
  const button = 'min-h-10 cursor-pointer rounded px-3 text-lg font-bold'
  return (
    <section aria-label="Give change" className={`panel pointer-events-auto absolute w-[calc(100%-1.5rem)] max-w-sm p-3 short:max-w-80 short:p-2 ${touch ? 'inset-x-0 bottom-52 mx-auto landscape:bottom-14' : 'bottom-44 right-4'}`} onMouseDown={(e) => e.preventDefault()}>
      <div className="flex items-center gap-3">
        <div className="flex h-14 shrink-0 -space-x-8 short:h-10">{handOver(payment.cash).map((v, i) => <Money key={i} value={v} bill />)}</div>
        <p className="min-w-0 flex-1 text-lg leading-tight short:text-base">
          <b className="block text-sun">Bayad po! {WHO[payment.passenger.type]}</b>
          Fare {peso(payment.fare)}{more > 0 && <span className="float-right font-bold">+{more} more</span>}
        </p>
      </div>
      <div className="mt-2 flex items-end justify-between gap-1">
        {COINS.map((c, i) => (
          <button key={c} type="button" aria-label={`Add ${peso(c)}`} onClick={() => add(c)} className="flex min-h-11 cursor-pointer flex-col items-center justify-end rounded active:scale-90">
            <span className={`flex items-center ${c >= 50 ? 'h-9' : ''}`}><Money value={c} /></span>
            {!touch && <span className="text-sm leading-tight">key {i + 1}</span>}
          </button>
        ))}
      </div>
      <div aria-label="Change in your hand" className="mt-1.5 flex h-10 items-center -space-x-3 overflow-hidden rounded bg-ink/60 px-2 short:h-8">
        {tray.map((v, i) => <span key={i} className={`flex origin-left items-center ${v >= 50 ? 'h-7' : 'scale-75'}`}><Money value={v} /></span>)}
        {!tray.length && <span className="text-base text-paper/70">Pick the change to give back</span>}
      </div>
      <div className="mt-1.5 grid grid-cols-[auto_1fr] gap-1">
        <button type="button" onClick={() => setTray([])} className={`${button} bg-paper/15`}>Clear</button>
        <button type="button" aria-label="Give change" onClick={give} className={`${button} bg-sun text-ink`}>Give {peso(given)}{!touch && ' (Enter)'}</button>
      </div>
    </section>
  )
}
