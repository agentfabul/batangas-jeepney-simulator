import { Button } from '../components/Button.tsx'
import { Controls } from '../components/Controls.tsx'
import { SteeringChoice } from '../components/SteeringChoice.tsx'
import { useGame } from '../stores/game.ts'

export function Paused() {
  const { show, start, mode, quit, touch } = useGame()
  return (
    <div role="dialog" aria-label="Paused" className="absolute inset-0 flex overflow-y-auto bg-ink/60 p-4">
      <div className="panel m-auto w-full max-w-2xl p-8 short:p-4">
        <h1 className="font-sign text-4xl text-sun short:text-2xl">Paused</h1>
        <div className="stripes my-5 h-2 short:my-3" />
        <div className="grid gap-8 sm:grid-cols-2">
          <div className="flex flex-col gap-2 short:grid short:grid-cols-2 short:sm:col-span-2">
            <Button primary autoFocus onClick={() => show('driving')}>Resume</Button>
            <Button onClick={() => start(mode)}>Restart</Button>
            <Button onClick={() => show('settings')}>Settings</Button>
            <Button onClick={quit}>{mode === 'career' || mode === 'test' ? 'Leave the trip' : 'Main menu'}</Button>
          </div>
          {touch ? <SteeringChoice /> : <Controls />}
        </div>
      </div>
    </div>
  )
}
