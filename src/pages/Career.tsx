import { Button } from '../components/Button.tsx'
import { LevelBar } from '../components/LevelBar.tsx'
import { Page } from '../components/Page.tsx'
import { peso } from '../game/passengers/fares.ts'
import { DESIGNS, levelAt, LEVELS, MISSIONS } from '../game/career/rules.ts'
import { FIRST_ROUTE, routeCard, ROUTES } from '../game/routes/catalog.ts'
import { useCareer } from '../stores/career.ts'
import { useGame } from '../stores/game.ts'
import { useWallet } from '../stores/wallet.ts'
import { Application } from './Application.tsx'

export function Career() {
  const { name, hired, xp, design, mission, update } = useCareer()
  const { map, routeId, direction, start, show } = useGame()
  const balance = useWallet((s) => s.balance)
  if (!hired) return <Application />

  const level = levelAt(xp)
  const route = routeCard(routeId).level! <= level ? routeId : FIRST_ROUTE
  const card = (chosen: boolean, locked: boolean) => `min-h-11 rounded border-2 px-3 py-2 text-left ${chosen ? 'border-sun bg-sun/20' : 'border-transparent bg-paper/10'} ${locked ? 'text-paper/65' : 'cursor-pointer hover:border-paper'}`
  return (
    <Page title="Career" side onBack={() => show('menu')}>
      <p className="mb-2 flex flex-wrap justify-between gap-x-4 text-2xl font-bold short:text-xl"><span>{name}</span><span className="text-sun">Savings {peso(balance)}</span></p>
      <LevelBar xp={xp} />

      <div className="mb-2 mt-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Jeepney</h2><Button onClick={() => show('garage')}>Open garage</Button></div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        {DESIGNS.map((d) => {
          const locked = d.level > level
          return (
            <button key={d.id} type="button" disabled={locked} aria-pressed={design === d.id} onClick={() => update({ design: d.id })} className={card(design === d.id, locked)}>
              <span className="mb-1 block h-4 rounded-sm" style={{ background: `linear-gradient(${d.paint.accent} 0 45%, ${routeCard(route).body} 45%)`, opacity: locked ? 0.45 : 1 }} />
              <span className="block text-lg font-bold leading-tight">{d.paint.name}</span>
              {locked && <span className="block text-base leading-tight">{LEVELS[d.level].name}</span>}
            </button>
          )
        })}
      </div>

      <h2 className="mb-2 mt-5 text-xl font-bold">Mission</h2>
      <div className="grid gap-2 xl:grid-cols-2">
        {MISSIONS.map((m) => {
          const locked = m.level > level
          return (
            <button key={m.id} type="button" disabled={locked} aria-pressed={mission === m.id} onClick={() => update({ mission: m.id })} className={card(mission === m.id, locked)}>
              <span className="flex justify-between gap-3 text-lg font-bold leading-tight"><span>{m.name}</span><span className="shrink-0">+{peso(m.bonus)}</span></span>
              <span className="block text-base leading-tight">{locked ? `Opens at ${LEVELS[m.level].name}.` : m.text}</span>
            </button>
          )
        })}
      </div>

      <h2 className="mb-2 mt-5 text-xl font-bold">Route</h2>
      <div className="mb-2 grid gap-2 xl:grid-cols-2">
        {ROUTES.map((r) => {
          const locked = r.level > level
          return (
            <button key={r.id} type="button" disabled={locked} aria-pressed={route === r.id} onClick={() => useGame.setState({ routeId: r.id })} className={card(route === r.id, locked)}>
              <span className="block text-lg font-bold leading-tight">{r.name}</span>
              <span className="block text-base leading-tight">{locked ? `Opens at ${LEVELS[r.level].name}.` : r.note}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        {map!.routes.find((r) => r.id === route)!.directions.map((d) => <Button key={d.id} aria-pressed={d.id === direction} primary={d.id === direction} onClick={() => useGame.setState({ direction: d.id })}>To {d.to}</Button>)}
      </div>
      <Button primary className="mt-5 w-full" onClick={() => start('career', direction, route)}>Start trip</Button>
    </Page>
  )
}
