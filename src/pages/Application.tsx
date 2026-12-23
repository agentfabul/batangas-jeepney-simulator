import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { Page } from '../components/Page.tsx'
import { QUIZ, QUIZ_PASS, TEST_PASS } from '../game/career/rules.ts'
import { FIRST_ROUTE } from '../game/routes/catalog.ts'
import { STEPS, useCareer } from '../stores/career.ts'
import { useGame } from '../stores/game.ts'

const TERMINALS = { A: 'Alangilan (Grand Terminal)', B: 'Bayan (New Market)' }
const CHECKS = ['My driver is 18 or older.', "My driver has a professional driver's licence.", 'My driver is rested and has not been drinking.']
const NAME_LENGTH = 16

function Profile() {
  const { name, terminal, update } = useCareer()
  const [typed, setTyped] = useState(name)
  const clean = typed.trim()
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (clean) update({ name: clean, step: 'licence' }) }}>
      <label className="block text-xl font-bold">
        Driver nickname
        <input value={typed} maxLength={NAME_LENGTH} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="mt-1 block w-full max-w-sm select-text rounded border-2 border-paper/60 bg-ink px-4 py-2 text-xl font-medium" />
        <span className="mt-1 block text-base font-medium text-paper/80">Use a made-up name. It is saved in this browser, and in your account if you sign in.</span>
      </label>
      <fieldset>
        <legend className="mb-2 text-xl font-bold">Home terminal</legend>
        <div className="flex flex-wrap gap-2">
          {(['A', 'B'] as const).map((id) => <Button key={id} aria-pressed={terminal === id} primary={terminal === id} onClick={() => update({ terminal: id })}>{TERMINALS[id]}</Button>)}
        </div>
      </fieldset>
      <Button primary type="submit" disabled={!clean} className="disabled:opacity-50">Next</Button>
    </form>
  )
}

function Licence() {
  const { name, update } = useCareer()
  const [ticked, setTicked] = useState<string[]>([])
  return (
    <div className="space-y-4">
      <p className="text-lg">Confirm that {name} can apply. This is make-believe, so never enter a real licence number.</p>
      {CHECKS.map((c) => (
        <label key={c} className="flex items-center gap-3 text-xl">
          <input type="checkbox" checked={ticked.includes(c)} onChange={() => setTicked((t) => (t.includes(c) ? t.filter((x) => x !== c) : [...t, c]))} className="size-6 shrink-0 accent-sun" />{c}
        </label>
      ))}
      <Button primary disabled={ticked.length < CHECKS.length} className="disabled:opacity-50" onClick={() => update({ step: 'quiz' })}>Next</Button>
    </div>
  )
}

function Quiz() {
  const update = useCareer((s) => s.update)
  const [at, setAt] = useState(0)
  const [chosen, setChosen] = useState<number>()
  const [right, setRight] = useState(0)
  const question = QUIZ[at]
  if (!question) {
    const passed = right >= QUIZ_PASS
    return (
      <div className="space-y-4">
        <p className="text-2xl font-bold">{passed ? 'You passed.' : 'Not yet.'} {right} of {QUIZ.length} right.</p>
        <p className="text-lg">You need {QUIZ_PASS} to pass.</p>
        <Button primary autoFocus onClick={() => (passed ? update({ step: 'test' }) : (setAt(0), setRight(0)))}>{passed ? 'Next' : 'Try again'}</Button>
      </div>
    )
  }
  const answered = chosen !== undefined
  return (
    <div className="space-y-3">
      <p className="text-base text-paper/80">Question {at + 1} of {QUIZ.length}</p>
      <h2 className="text-2xl font-bold leading-tight short:text-xl">{question.ask}</h2>
      <div className="grid gap-2">
        {question.answers.map((a, i) => (
          <button key={a} type="button" disabled={answered} onClick={() => { setChosen(i); if (i === question.right) setRight(right + 1) }}
            className={`min-h-11 rounded px-4 py-2 text-left text-xl font-bold short:text-lg ${answered && i === question.right ? 'bg-[#1f7a45]' : chosen === i ? 'bg-pula' : 'bg-paper/12'} ${answered ? '' : 'cursor-pointer hover:bg-paper hover:text-ink'}`}>
            {a}
          </button>
        ))}
      </div>
      {answered && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg"><b>{chosen === question.right ? 'Correct.' : 'Wrong.'}</b> {question.why}</p>
          <Button primary autoFocus onClick={() => { setAt(at + 1); setChosen(undefined) }}>Next</Button>
        </div>
      )}
    </div>
  )
}

function DrivingTest() {
  const start = useGame((s) => s.start)
  return (
    <div className="space-y-4 text-lg">
      <p>A short drive on a real part of the route, about 270 m.</p>
      <ol className="list-decimal space-y-1 pl-6">
        <li>Stop at Nuciti Central and wait while passengers get on.</li>
        <li>Obey the traffic light and the speed limit.</li>
        <li>Follow the arrows to Robinsons Bank and stop there.</li>
      </ol>
      <p>You start with 100 points and lose some for each mistake. You need {TEST_PASS} to pass.</p>
      <Button primary autoFocus onClick={() => start('test')}>Start the driving test</Button>
    </div>
  )
}

function Approved() {
  const { name, terminal, permit, update } = useCareer()
  const [number] = useState(() => permit || `LARO-${Math.floor(1000 + Math.random() * 9000)}`)
  return (
    <div className="space-y-5">
      <p className="text-xl">Congratulations, {name}. You are approved to drive.</p>
      <div className="max-w-sm overflow-hidden rounded-lg bg-paper text-ink">
        <div className="bg-sun px-4 py-2 font-sign text-lg">Jeepney driver ID</div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 px-4 py-3 text-lg">
          <dt>Name</dt><dd className="font-bold">{name}</dd>
          <dt>Number</dt><dd className="font-bold">{number}</dd>
          <dt>Terminal</dt><dd className="font-bold">{TERMINALS[terminal]}</dd>
        </dl>
        <div className="stripes h-2" />
        <p className="px-4 py-1 text-base">Game ID only. Not a real document.</p>
      </div>
      <Button primary autoFocus onClick={() => { update({ permit: number, hired: true }); useGame.setState({ direction: terminal, routeId: FIRST_ROUTE }) }}>Choose my jeepney and route</Button>
    </div>
  )
}

const VIEWS = { profile: Profile, licence: Licence, quiz: Quiz, test: DrivingTest, approved: Approved }

export function Application() {
  const step = useCareer((s) => s.step)
  const at = STEPS.findIndex((s) => s.id === step)
  const View = VIEWS[step]
  return (
    <Page title="Driver application" side onBack={() => useGame.getState().show('menu')}>
      <ol className="mb-5 flex flex-wrap gap-x-4 gap-y-1 text-lg short:mb-3 short:text-base">
        {STEPS.map((s, i) => <li key={s.id} aria-current={i === at ? 'step' : undefined} className={i === at ? 'font-bold text-sun' : i < at ? '' : 'text-paper/65'}>{i + 1}. {s.name}{i < at && ' ✓'}</li>)}
      </ol>
      <View />
    </Page>
  )
}
