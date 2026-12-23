import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { LevelBar } from '../components/LevelBar.tsx'
import { Page } from '../components/Page.tsx'
import { ACHIEVEMENTS } from '../game/career/rules.ts'
import { peso } from '../game/passengers/fares.ts'
import { useAccount } from '../stores/account.ts'
import { useCareer } from '../stores/career.ts'
import { useGame } from '../stores/game.ts'
import { useWallet } from '../stores/wallet.ts'

export function DriverProfile() {
  const career = useCareer()
  const { balance, reset } = useWallet()
  const show = useGame((s) => s.show)
  const user = useAccount((s) => s.user)
  const [asking, setAsking] = useState(false)
  const { name, hired, permit, xp, trips, carried, earned, drivingTotal, satisfactionTotal, best, achievements, history } = career
  if (!hired) {
    return (
      <Page title="Driver profile" onBack={() => show('menu')}>
        <p className="mb-4 text-xl">You do not have a driver yet. Apply first to start your career.</p>
        <Button primary onClick={() => show('career')}>{name ? 'Continue application' : 'Apply as a driver'}</Button>
      </Page>
    )
  }
  const average = (total: number, times = 1) => (trips ? `${Math.round((total / trips) * times)}` : '–')
  const facts: [string, string][] = [
    ['Driver ID (game only)', permit], ['Completed trips', `${trips}`], ['Passengers carried', `${carried}`], ['Career earnings', peso(earned)], ['Savings', peso(balance)],
    ['Average driving score', average(drivingTotal)], ['Best driving score', trips ? `${best}` : '–'], ['Passenger satisfaction', trips ? `${average(satisfactionTotal, 100)}%` : '–'],
  ]
  return (
    <Page title="Driver profile" onBack={() => show('menu')}>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        <section>
          <h2 className="mb-2 text-3xl font-bold short:text-2xl">{name}</h2>
          <LevelBar xp={xp} />
          <dl className="mt-4 text-lg">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt>{k}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}</dl>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-bold">Achievements {achievements.length}/{ACHIEVEMENTS.length}</h2>
          <ul className="space-y-1.5">
            {ACHIEVEMENTS.map((a) => {
              const won = achievements.includes(a.id)
              return <li key={a.id} className={`rounded px-3 py-1.5 leading-tight ${won ? 'bg-sun text-ink' : 'bg-paper/10'}`}><b className="text-lg">{a.name}</b>{won && <span className="float-right font-bold">Done</span>}<span className="block text-base">{a.text}</span></li>
            })}
          </ul>
        </section>
        <section className="md:col-span-2">
          <h2 className="mb-2 text-xl font-bold">Recent trips</h2>
          {!history.length && <p className="text-lg">No trips yet.</p>}
          {history.length > 0 && (
            <table className="w-full text-left text-lg tabular-nums">
              <thead><tr className="text-base text-paper/80"><th className="font-medium">To</th><th className="text-right font-medium">Driving</th><th className="text-right font-medium">Satisfaction</th><th className="text-right font-medium">Take-home</th></tr></thead>
              <tbody>{history.map((t, i) => <tr key={trips - i} className="border-t border-paper/20"><td>{t.to.split(' (')[0]}</td><td className="text-right">{t.driving}</td><td className="text-right">{Math.round(t.satisfaction * 100)}%</td><td className="text-right">{peso(t.takeHome)}</td></tr>)}</tbody>
            </table>
          )}
        </section>
      </div>
      <p className="mt-6 text-base text-paper/80">Your progress saves automatically in this browser{user && ' and in your account'}.</p>
      {asking ? (
        <div role="alertdialog" aria-label="Reset progress" className="mt-3 rounded border-2 border-pula p-4">
          <p className="text-xl font-bold">Delete {name}, all levels, achievements and savings?</p>
          <p className="text-lg">{user && 'This also clears the progress in your account. '}This cannot be undone.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button primary autoFocus onClick={() => setAsking(false)}>Keep my progress</Button>
            <Button onClick={() => { career.reset(); reset(); show('menu') }}>Delete everything</Button>
          </div>
        </div>
      ) : <Button className="mt-3" onClick={() => setAsking(true)}>Reset progress</Button>}
    </Page>
  )
}
