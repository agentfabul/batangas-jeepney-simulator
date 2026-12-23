import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Button } from '../components/Button.tsx'
import { DESIGNS, levelAt, LEVELS, lookFor } from '../game/career/rules.ts'
import { GarageView, type ViewName } from '../game/garage/GarageView.tsx'
import { peso } from '../game/passengers/fares.ts'
import { SEATS } from '../game/passengers/service.ts'
import { routeCard, ROUTES } from '../game/routes/catalog.ts'
import { allowed, type Choice, CHOICES, cleanName, type Custom, EXTRAS, NAME_LENGTH, type Part, PART_NAMES } from '../game/vehicles/custom.ts'
import { TOP_SPEED } from '../game/vehicles/driving.ts'
import { type Engine, engineAt, ENGINES } from '../game/vehicles/engines.ts'
import { useCareer } from '../stores/career.ts'
import { useGame } from '../stores/game.ts'
import { useWallet } from '../stores/wallet.ts'

const PART_VIEWS: Record<Part, ViewName> = { trim: 'start', art: 'side', ornament: 'hood', rims: 'wheels', seats: 'seats', sign: 'back', saying: 'glass' }
const ANGLES: [ViewName, string][] = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']]

const topSpeed = (e: Engine) => Math.round(TOP_SPEED * e.top * 3.6)

const specs = (e: Engine): [string, string][] => [
  ['Engine', e.name],   ['Passenger seats', `${SEATS}`], ['Gears', '5 and reverse'], ['Top speed', `${topSpeed(e)} km/h`], ['Fuel use', `${e.kmPerLitre} km per litre`], ['Size', 'About 6.2 m long, 2.3 m wide'],
]

function Option({ choice, level, on, onClick }: { choice: Choice; level: number; on: boolean; onClick: () => void }) {
  const locked = choice.level > level
  return (
    <button type="button" disabled={locked} aria-pressed={on} onClick={onClick} className={`flex min-h-11 items-center gap-2 rounded border-2 px-3 py-1 text-left text-lg font-bold leading-tight ${on ? 'border-sun bg-sun/20' : 'border-transparent bg-paper/10'} ${locked ? 'text-paper/65' : 'cursor-pointer hover:border-paper'}`}>
      {choice.color && <span className="size-5 shrink-0 rounded-full border-2 border-paper/70" style={{ background: choice.color }} />}
      <span>{choice.name}{locked && <span className="block text-base font-medium">{LEVELS[choice.level].name}</span>}</span>
    </button>
  )
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset>
    <legend className="mb-1.5 text-xl font-bold">{title}</legend>
    <div className="flex flex-wrap gap-2">{children}</div>
  </fieldset>
)

function NameField({ saved, original, onSave }: { saved: string; original: string; onSave: (name: string) => void }) {
  const [text, setText] = useState<string>()
  useEffect(() => {
    if (text === undefined || text.trim() === saved) return
    const wait = setTimeout(() => onSave(text), 450)
    return () => clearTimeout(wait)
  }, [text, saved, onSave])
  return (
    <label className="block">
      <span className="mb-1.5 block text-xl font-bold">Name on the front</span>
      <input value={text ?? saved} placeholder={original} maxLength={NAME_LENGTH} autoComplete="off" spellCheck={false} onChange={(e) => setText(cleanName(e.target.value))} onBlur={() => { if (text !== undefined) onSave(text); setText(undefined) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        className="w-full select-text rounded border-2 border-paper/40 bg-ink px-3 py-2 text-xl font-bold placeholder:text-paper/55" />
    </label>
  )
}

function EngineShop() {
  const { balance, engine, buyEngine } = useWallet()
  const [asking, setAsking] = useState(false)
  const next = ENGINES[engine + 1]
  return (
    <div className="grid gap-2 pb-6">
      <p className="flex justify-between text-2xl font-bold text-sun"><span>Your savings</span><span className="tabular-nums">{peso(balance)}</span></p>
      <p className="mb-2 text-lg leading-tight">Earn money by carrying passengers. A stronger engine speeds up faster and uses less fuel, so you keep more of every fare.</p>
      {ENGINES.map((e, i) => {
        const fitted = i === engine
        return (
          <section key={e.name} aria-label={e.name} className={`rounded border-2 px-3 py-2 ${fitted ? 'border-sun bg-sun/20' : 'border-transparent bg-paper/10'} ${i < engine ? 'text-paper/65' : ''}`}>
            <h2 className="flex justify-between gap-3 text-xl font-bold"><span>{e.name}</span><span className="shrink-0 tabular-nums">{fitted ? 'In use' : i < engine ? 'Replaced' : peso(e.price)}</span></h2>
            <p className="text-base">Pulling power {Math.round(e.pull * 100)}%, top speed {topSpeed(e)} km/h, {e.kmPerLitre} km per litre</p>
            {e === next && (balance < e.price ? <p className="mt-1 text-lg font-bold text-sun">Earn {peso(e.price - balance)} more to buy this.</p> : asking ? (
              <div className="mt-2">
                <p className="text-lg font-bold">Pay {peso(e.price)}? You will have {peso(balance - e.price)} left.</p>
                <div className="mt-2 flex gap-2"><Button primary autoFocus onClick={() => { buyEngine(); setAsking(false) }}>Pay</Button><Button onClick={() => setAsking(false)}>Not now</Button></div>
              </div>
            ) : <Button primary className="mt-2" onClick={() => setAsking(true)}>Buy for {peso(e.price)}</Button>)}
            {i > engine + 1 && <p className="text-base">Buy the {ENGINES[i - 1].name} first.</p>}
          </section>
        )
      })}
    </div>
  )
}

export function Garage() {
  const { design, custom, xp, update } = useCareer()
  const { routeId, cameFrom, show } = useGame()
  const engine = useWallet((s) => s.engine)
  const [seen, setSeen] = useState(design)
  const [route, setRoute] = useState(routeId)
  const [tab, setTab] = useState<'pick' | 'style' | 'engine'>('pick')
  const [view, setView] = useState<{ name: ViewName }>({ name: 'start' })
  const [lights, setLights] = useState(false)
  const level = levelAt(xp)
  const mine = useMemo(() => allowed(custom[seen], level), [custom, seen, level])
  const look = useMemo(() => lookFor(seen, route, mine), [seen, route, mine])
  const shown = DESIGNS.find((d) => d.id === seen)!, card = routeCard(route)
  const open = shown.level <= level

  const change = (part: Partial<Custom>, from?: ViewName) => {
    const { custom: all } = useCareer.getState()
    update({ custom: { ...all, [seen]: { ...all[seen], ...part } } })
    if (from) setView({ name: from })
  }
  const saveName = useMemo(() => (name: string) => {
    const { custom: all } = useCareer.getState()
    if ((all[seen]?.name ?? '') !== name.trim()) useCareer.getState().update({ custom: { ...all, [seen]: { ...all[seen], name: name.trim() } } })
  }, [seen])

  return (
    <div className="absolute inset-0 flex bg-ink portrait:flex-col-reverse">
      <section className="w-[44%] max-w-xl shrink-0 overflow-y-auto p-5 portrait:h-1/2 portrait:w-full portrait:max-w-none short:p-3">
        <header className="flex items-center justify-between gap-3">
          <h1 className="font-sign text-3xl text-sun short:text-xl">Garage</h1>
          <Button onClick={() => show(cameFrom)}>Back</Button>
        </header>
        <div className="stripes my-4 h-2 short:my-2" />
        <div role="group" aria-label="Garage section" className="mb-4 flex flex-wrap gap-2 *:grow *:px-3!">
          <Button aria-pressed={tab === 'pick'} primary={tab === 'pick'} onClick={() => setTab('pick')}>Jeepneys</Button>
          <Button aria-pressed={tab === 'style'} primary={tab === 'style'} disabled={!open} className="disabled:opacity-50" onClick={() => setTab('style')}>Customize</Button>
          <Button aria-pressed={tab === 'engine'} primary={tab === 'engine'} onClick={() => { setTab('engine'); setView({ name: 'hood' }) }}>Engine</Button>
        </div>

        {tab === 'pick' && (
          <div className="grid gap-5 pb-6">
            <div className="grid gap-2">
              {DESIGNS.map((d) => {
                const locked = d.level > level, on = d.id === seen
                return (
                  <button key={d.id} type="button" aria-pressed={on} onClick={() => { setSeen(d.id); if (!locked) update({ design: d.id }) }} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded border-2 px-3 py-1.5 text-left hover:border-paper ${on ? 'border-sun bg-sun/20' : 'border-transparent bg-paper/10'}`}>
                    <span className="h-9 w-3 shrink-0 rounded-sm" style={{ background: `linear-gradient(${lookFor(d.id, route, allowed(custom[d.id], level)).accent} 0 45%, ${card.body} 45%)` }} />
                    <span className="min-w-0 grow truncate text-xl font-bold">{allowed(custom[d.id], level).name || d.paint.name}</span>
                    <span className="shrink-0 text-base">{locked ? `Opens at ${LEVELS[d.level].name}` : d.id === design ? 'Your jeepney' : ''}</span>
                  </button>
                )
              })}
            </div>
            <Group title="Route">
              {ROUTES.map((r) => <Option key={r.id} choice={{ id: r.id, name: r.name, level: 0, color: r.body }} level={0} on={route === r.id} onClick={() => setRoute(r.id)} />)}
              <p className="w-full text-base text-paper/80">{card.colorName} is the body color for this route, so it cannot be changed.</p>
            </Group>
            <section>
              <h2 className="mb-1 text-xl font-bold">Specifications</h2>
              <dl className="text-lg">{specs(engineAt(engine)).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-paper/80">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}</dl>
              <p className="mt-1 text-base text-paper/80">Your engine works in every jeepney you drive.</p>
            </section>
          </div>
        )}

        {tab === 'engine' && <EngineShop />}

        {tab === 'style' && open && (
          <div className="grid gap-5 pb-6">
            <NameField key={seen} saved={mine.name} original={shown.paint.name} onSave={saveName} />
            {(Object.keys(CHOICES) as Part[]).map((part) => (
              <Group key={part} title={PART_NAMES[part]}>
                {(CHOICES[part] as Choice[]).map((c) => <Option key={c.id} choice={c} level={level} on={mine[part] === c.id} onClick={() => change({ [part]: c.id }, PART_VIEWS[part])} />)}
              </Group>
            ))}
            <Group title="Extras">
              {EXTRAS.map((e) => {
                const on = mine.extras.includes(e.id)
                return <Option key={e.id} choice={e} level={level} on={on} onClick={() => change({ extras: on ? mine.extras.filter((x) => x !== e.id) : [...mine.extras, e.id] }, e.id === 'garland' ? 'glass' : 'roof')} />
              })}
            </Group>
            <p className="text-base text-paper/80">Changes save automatically. The destination signs always show the real route.</p>
            <Button onClick={() => { const { [seen]: _, ...rest } = custom; update({ custom: rest }); setView({ name: 'start' }) }}>Back to the original look</Button>
          </div>
        )}
      </section>

      <div className="relative min-h-0 min-w-0 grow">
        <GarageView look={look} view={view} lights={lights} />
        <p className="pointer-events-none absolute left-0 right-0 top-3 text-center text-lg font-bold [text-shadow:0_1px_4px_#000]">Drag to turn, pinch or scroll to zoom</p>
        <div role="group" aria-label="View" className="absolute bottom-3 left-2 right-2 flex flex-wrap justify-center gap-2">
          {ANGLES.map(([name, label]) => <Button key={name} className="bg-ink/75! px-4! hover:bg-paper!" onClick={() => setView({ name })}>{label}</Button>)}
          <Button aria-pressed={lights} primary={lights} className={lights ? 'px-4!' : 'bg-ink/75! px-4! hover:bg-paper!'} onClick={() => setLights(!lights)}>Lights</Button>
        </div>
      </div>
    </div>
  )
}
