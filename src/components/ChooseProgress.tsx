import { levelAt, LEVELS } from '../game/career/rules.ts'
import { peso } from '../game/passengers/fares.ts'
import type { Save } from '../services/cloud.ts'
import { progressHere, useAccount } from '../stores/account.ts'
import { Button } from './Button.tsx'

const summary = ({ career, wallet }: Save) => [career.name || 'No driver yet', LEVELS[levelAt(career.xp)].name, `${wallet.trips} trips`, `${peso(wallet.balance)} savings`]

const focus = (el: HTMLElement | null) => el?.focus()

export function ChooseProgress() {
  const { choice, choose } = useAccount()
  if (!choice) return null
  const sides = [['account', 'Your account', choice.data], ['here', 'This device', progressHere()]] as const
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="choose-progress" className="absolute inset-0 flex overflow-y-auto bg-ink/95 p-6 short:p-3">
      <div className="m-auto w-full max-w-2xl">
        <h2 id="choose-progress" ref={focus} tabIndex={-1} className="outline-none text-3xl font-bold short:text-2xl">Which progress do you want to keep?</h2>
        <p className="text-lg">Your account and this device have different progress. The one you don't choose will be replaced.</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {sides.map(([id, title, save]) => (
            <section key={id} className="flex flex-col rounded bg-paper/10 p-4 text-lg leading-snug short:p-3">
              <h3 className="text-xl font-bold text-sun">{title}</h3>
              {summary(save).map((line) => <p key={line}>{line}</p>)}
              <Button aria-label={`Keep this: ${title}`} primary={id === 'account'} className="mt-3 w-full" onClick={() => choose(id)}>Keep this</Button>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
