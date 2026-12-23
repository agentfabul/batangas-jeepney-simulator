import { useEffect } from 'react'
import { ChooseProgress } from './components/ChooseProgress.tsx'
import { Credit } from './components/Credit.tsx'
import { Hud } from './components/hud/Hud.tsx'
import { RotatePhone } from './components/RotatePhone.tsx'
import { GameScene } from './game/engine/GameScene.tsx'
import { Arrived } from './pages/Arrived.tsx'
import { Career } from './pages/Career.tsx'
import { Garage } from './pages/Garage.tsx'
import { DriverProfile } from './pages/DriverProfile.tsx'
import { Tested } from './pages/Tested.tsx'
import { MainMenu } from './pages/MainMenu.tsx'
import { Message } from './pages/Message.tsx'
import { Paused } from './pages/Paused.tsx'
import { RouteSelection } from './pages/RouteSelection.tsx'
import { SettingsPage } from './pages/SettingsPage.tsx'
import { useGame } from './stores/game.ts'

if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { game: useGame })

export function App() {
  const { screen, map, ready, load } = useGame()
  useEffect(() => { void load() }, [load])

  return (
    <main className="relative h-full">
      {map && <div className="absolute inset-0"><GameScene /></div>}
      {screen === 'loading' && <Message title="Loading Batangas" />}
      {screen === 'failed' && <Message title="The map did not load" text="Check your connection, then try again." action="Try again" onAction={load} />}
      {screen === 'exit' && <Message title="Salamat, ingat!" text="You can close this browser tab now." action="Back to menu" onAction={() => useGame.getState().show('menu')} />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'career' && <Career />}
      {screen === 'garage' && <Garage />}
      {screen === 'profile' && <DriverProfile />}
      {screen === 'tested' && <Tested />}
      {screen === 'routes' && <RouteSelection />}
      {screen === 'settings' && <SettingsPage />}
      {(screen === 'driving' || screen === 'paused' || screen === 'arrived') && <Hud />}
      {screen === 'driving' && !ready && <Message title="Getting the road ready" />}
      {screen === 'paused' && <Paused />}
      {screen === 'arrived' && <Arrived />}
      {screen !== 'driving' && screen !== 'paused' && screen !== 'arrived' && screen !== 'garage' && <Credit />}
      {screen === 'menu' && <ChooseProgress />}
      <RotatePhone />
    </main>
  )
}
