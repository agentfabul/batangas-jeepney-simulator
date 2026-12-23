import { AccountPanel } from '../components/AccountPanel.tsx'
import { levelAt, LEVELS } from '../game/career/rules.ts'
import { useAccount } from '../stores/account.ts'
import { useCareer } from '../stores/career.ts'
import { useGame } from '../stores/game.ts'

export function MainMenu() {
  const { start, show } = useGame()
  const { hired, name, xp } = useCareer()
  const asking = useAccount((s) => !!s.choice)
  const items: [string, () => void, string?][] = [
    ['Start Game', () => start('route')],
    ['Career Mode', () => show('career'), hired ? `${name}, ${LEVELS[levelAt(xp)].name}` : name && 'Continue application'],
    ['Free Drive', () => start('free')],
    ['Route Selection', () => show('routes')],
    ['Jeepney Garage', () => show('garage')],
    ['Driver Profile', () => show('profile')],
    ['Settings', () => show('settings')],
    ['Exit Game', () => { window.close(); show('exit') }],
  ]
  return (
    <div inert={asking} className="absolute bottom-0 left-0 flex max-h-[74%] w-full overflow-y-auto bg-ink/85 px-6 pb-10 pt-4 landscape:top-0 landscape:max-h-none landscape:max-w-md short:landscape:max-w-[50%] short:landscape:px-4 landscape:px-8 landscape:py-4">
      <div className="m-auto w-full">
      <h1 className="font-sign leading-none short:flex short:flex-wrap short:items-baseline short:gap-x-2">
        <span className="block text-4xl text-sun landscape:text-5xl short:text-2xl">Batangas</span>
        <span className="block text-4xl text-paper landscape:text-5xl short:text-2xl">Jeepney</span>
        <span className="mt-1 block text-2xl text-paper short:text-base">Simulator</span>
      </h1>
      <div className="stripes my-4 h-3 short:my-2 short:h-1.5" />
      <nav>
        <ul className="grid gap-1.5 short:grid-cols-2">
          {items.map(([label, onClick, note], i) => (
            <li key={label}>
              <button
                type="button" onClick={onClick}
                className={`flex w-full items-center justify-between rounded px-4 py-2 text-left text-2xl short:min-h-11 portrait:py-1.5 portrait:text-xl short:px-3 short:text-lg font-bold transition-colors ${
                  i === 0 ? 'cursor-pointer bg-sun text-ink hover:bg-paper' : 'cursor-pointer bg-paper/10 hover:bg-paper hover:text-ink'}`}
              >
                <span className="whitespace-nowrap">{label}</span>
                {note && <span className="min-w-0 truncate pl-3 text-base font-medium short:hidden">{note}</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <AccountPanel />
      </div>
    </div>
  )
}
