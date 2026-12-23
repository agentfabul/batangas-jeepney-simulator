import { Button } from '../components/Button.tsx'
import { Mistakes } from '../components/Mistakes.tsx'
import { TEST_PASS } from '../game/career/rules.ts'
import { useGame } from '../stores/game.ts'

export function Tested() {
  const { test, start, quit } = useGame()
  const { passed, driving, carried, mistakes } = test!
  return (
    <div role="dialog" aria-label="Driving test result" className="absolute inset-0 flex overflow-y-auto bg-ink/60 p-4">
      <div className="panel m-auto w-full max-w-lg p-8 short:p-4">
        <h1 className="font-sign text-3xl text-sun short:text-2xl">{passed ? 'You passed' : 'Not yet'}</h1>
        <div className="stripes my-4 h-2 short:my-2" />
        <p className="mb-2 flex justify-between text-2xl font-bold"><span>Driving score</span><span>{driving} / 100</span></p>
        <Mistakes counts={mistakes} />
        {!passed && <p className="mt-3 text-lg">{carried ? `You need ${TEST_PASS} points to pass.` : 'You left the passengers behind. Stop at Nuciti Central and wait for them.'}</p>}
        <div className="mt-5 flex flex-wrap gap-2 short:mt-3">
          {passed ? <Button primary autoFocus onClick={quit}>Get my driver ID</Button> : <><Button primary autoFocus onClick={() => start('test')}>Try again</Button><Button onClick={quit}>Back</Button></>}
        </div>
      </div>
    </div>
  )
}
