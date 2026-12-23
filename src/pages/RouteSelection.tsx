import { Button } from '../components/Button.tsx'
import { RoutePreview } from '../components/RoutePreview.tsx'
import { SEATS } from '../game/passengers/service.ts'
import { routeCard, ROUTES } from '../game/routes/catalog.ts'
import { useGame } from '../stores/game.ts'

const AVERAGE_KMH = 28

export function RouteSelection() {
  const { map, routeId, direction, start, show } = useGame()
  const data = map!.routes.find((r) => r.id === routeId)!
  const route = data.directions.find((d) => d.id === direction)!
  const card = routeCard(routeId)

  return (
    <div className="absolute inset-0 overflow-y-auto bg-ink/90 p-4 lg:p-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4">
          <h1 className="font-sign text-2xl text-sun sm:text-4xl">Route Selection</h1>
          <Button onClick={() => show('menu')}>Back</Button>
        </header>
        <div className="stripes my-5 h-2" />
        <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
          <ul className="space-y-2">
            {ROUTES.map((r) => (
              <li key={r.id}>
                <button type="button" aria-pressed={r.id === routeId} onClick={() => useGame.setState({ routeId: r.id })} className={`flex w-full items-center gap-4 rounded p-3 text-left ${r.id === routeId ? 'bg-paper text-ink' : 'bg-paper/8'} ${r.sign ? 'cursor-pointer' : ''}`}>
                <span className="h-12 w-3 rounded-sm" style={{ background: r.body }} />
                <span>
                  <span className="block text-xl font-bold">{r.name}</span>
                  <span className="block text-base">{r.colorName} jeepney. {r.note}</span>
                </span>
                </button>
              </li>
            ))}
          </ul>
          <section className="grid gap-6 md:grid-cols-[240px_1fr]">
            <div className="h-110"><RoutePreview map={map!} route={route} color={card.body} /></div>
            <div>
              <h2 className="text-3xl font-bold">{card.name} ({card.note})</h2>
              <div role="group" aria-label="Direction" className="mt-4 flex flex-wrap gap-2">
                {data.directions.map((d) => (
                  <Button key={d.id} aria-pressed={d.id === direction} primary={d.id === direction} onClick={() => useGame.setState({ direction: d.id })}>To {d.to}</Button>
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-xl">
                <dt className="text-paper/75">From</dt><dd>{route.from}</dd>
                <dt className="text-paper/75">To</dt><dd>{route.to}</dd>
                <dt className="text-paper/75">Distance</dt><dd>{(route.length / 1000).toFixed(1)} km</dd>
                <dt className="text-paper/75">Driving time</dt><dd>About {Math.round((route.length / 1000 / AVERAGE_KMH) * 60)} minutes</dd>
                <dt className="text-paper/75">Jeepney</dt><dd>{card.colorName}, {SEATS} passenger seats</dd>
              </dl>
              <h3 className="mt-5 text-xl font-bold">Stops</h3>
              <ol className="columns-2 gap-6 text-lg">
                {route.stops.map((s) => <li key={s.along}>{s.name}</li>)}
              </ol>
              <p className="mt-4 max-w-prose text-base text-paper/80">{data.osmRelation ? `Path and stops come from OpenStreetMap (${data.code}). They have not been checked against official records.` : 'No mapped jeepney path was found for this route. It follows the national highway and mapped stops through Ibaan, so the exact streets and stops are not confirmed.'}</p>
              <Button primary className="mt-5" onClick={() => start('route')}>Drive this route</Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
