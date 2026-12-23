import { Button } from '../components/Button.tsx'
import { Mistakes } from '../components/Mistakes.tsx'
import { peso } from '../game/passengers/fares.ts'
import { useGame } from '../stores/game.ts'
import { useWallet } from '../stores/wallet.ts'

export function Arrived() {
  const { session, direction, money, outcome, mode, start, quit } = useGame()
  const { balance, earnedToday } = useWallet()
  const { route, seconds, metres, passengers, record } = session!
  const { fares, fuel, maintenance, takeHome } = money!
  const rows: [string, string][] = [
    ['Passengers carried', `${passengers!.carried}`],
    ['Passenger satisfaction', `${Math.round(passengers!.satisfaction * 100)}%`],
    ['Driving score', `${record!.score} / 100`],
    ['Trip', `${(metres / 1000).toFixed(1)} km in ${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s`],
    ['Fares', peso(fares)],
    ['Fuel', peso(-fuel)],
    ['Maintenance', peso(-maintenance)],
  ]
  return (
    <div role="dialog" aria-label="Arrived" className="absolute inset-0 flex overflow-y-auto bg-ink/60 p-4">
      <div className="panel m-auto w-full max-w-lg p-8 short:p-4 portrait:p-5">
        <h1 className="font-sign text-3xl text-sun short:text-2xl portrait:text-2xl">Arrived at {route!.to}</h1>
        <div className="stripes my-5 h-2 short:my-2" />
        <dl className="text-xl short:grid short:grid-cols-2 short:gap-x-6 short:text-lg">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd className="text-right font-bold tabular-nums">{value}</dd></div>
          ))}
        </dl>
        <p className="mt-3 flex justify-between border-t-2 border-paper/30 pt-3 text-2xl font-bold text-sun short:mt-1 short:pt-1"><span>Take-home</span><span className="tabular-nums">{peso(takeHome)}</span></p>
        <p className="flex justify-between text-lg"><span>Today {peso(earnedToday)}</span><span>Savings {peso(balance)}</span></p>
        <details className="mt-2"><summary className="cursor-pointer text-lg font-bold">Driving mistakes</summary><Mistakes counts={record!.counts} /></details>
        {outcome && (
          <section aria-label="Career" className="mt-3 space-y-1 rounded bg-paper/10 p-3 text-lg leading-tight">
            {outcome.level && <p className="font-sign text-sun">Promoted: {outcome.level}</p>}
            <p className="font-bold">+{outcome.xp} XP</p>
            {outcome.mission && <p>{outcome.mission.name}: {outcome.mission.done ? `done, +${peso(outcome.bonus)} bonus` : 'not done this time'}</p>}
            {outcome.unlocked.length > 0 && <p>Unlocked: {outcome.unlocked.join(', ')}</p>}
            {outcome.achievements.length > 0 && <p>New achievements: {outcome.achievements.join(', ')}</p>}
          </section>
        )}
        <div className="mt-5 flex flex-wrap gap-2 short:mt-2">
          <Button primary autoFocus onClick={() => start(mode, direction === 'A' ? 'B' : 'A')}>Drive the return trip</Button>
          <Button onClick={quit}>{outcome ? 'Career' : 'Main menu'}</Button>
        </div>
      </div>
    </div>
  )
}
