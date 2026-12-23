import { useEffect } from 'react'
import { useGame } from '../stores/game.ts'
import { goLandscape } from '../utils/landscape.ts'
import { Button } from './Button.tsx'

const UPRIGHT = matchMedia('(orientation: portrait) and (max-width: 600px)')

export function RotatePhone() {
  const show = useGame((s) => s.touch && s.upright)
  useEffect(() => {
    const update = () => useGame.setState({ upright: UPRIGHT.matches })
    update()
    UPRIGHT.addEventListener('change', update)
    return () => UPRIGHT.removeEventListener('change', update)
  }, [])
  if (!show) return null
  return (
    <div role="alertdialog" aria-label="Rotate your phone" className="absolute inset-0 z-50 grid place-content-center justify-items-center gap-5 bg-ink p-8 text-center">
      <svg viewBox="0 0 120 120" className="size-32 text-sun" fill="none" stroke="currentColor" strokeWidth="5" aria-hidden="true">
        <rect x="14" y="14" width="42" height="74" rx="6" opacity=".45" /><rect x="34" y="66" width="74" height="42" rx="6" fill="#14171f" />
        <path d="M70 22q26 4 28 30m-10-8 10 10 9-11" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h1 className="font-sign text-3xl text-sun">Rotate your phone</h1>
      <p className="max-w-xs text-xl">This game is played in landscape. Turn your phone sideways to continue.</p>
      <Button primary onClick={goLandscape}>Switch to landscape</Button>
    </div>
  )
}
