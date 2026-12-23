import { create } from 'zustand'
import { gradeTest, type Outcome, section, type TestResult } from '../game/career/rules.ts'
import { useCareer } from './career.ts'
import { tripMoney, type TripMoney } from '../game/passengers/fares.ts'
import { FIRST_ROUTE } from '../game/routes/catalog.ts'
import { engineAt } from '../game/vehicles/engines.ts'
import { useWallet } from './wallet.ts'
import { GameSession } from '../game/engine/session.ts'
import { RoadNetwork } from '../game/traffic/network.ts'
import { Traffic } from '../game/traffic/traffic.ts'
import { useSettings } from './settings.ts'
import { CollisionWorld } from '../game/physics/collision.ts'
import { goLandscape } from '../utils/landscape.ts'
import { askTilt } from '../utils/tilt.ts'
import type { MapOverview } from '../types/map.ts'

export type Screen = 'loading' | 'failed' | 'menu' | 'routes' | 'settings' | 'driving' | 'paused' | 'arrived' | 'exit' | 'career' | 'profile' | 'tested' | 'garage'
export type Mode = 'route' | 'free' | 'career' | 'test'

const TEST_ROAD = { from: 'Nuciti Central', to: 'Robinsons Bank', lead: 90 }

interface Game {
  screen: Screen
  cameFrom: Screen
  mode: Mode
  routeId: string
  direction: 'A' | 'B'
  camera: 'chase' | 'driver'
  touch: boolean
  tilting: boolean
  upright: boolean
  map: MapOverview | undefined
  world: CollisionWorld | undefined
  network: RoadNetwork | undefined
  session: GameSession | undefined
  ready: boolean
  money: TripMoney | undefined
  outcome: Outcome | undefined
  test: TestResult | undefined
  load: () => Promise<void>
  show: (screen: Screen) => void
  start: (mode: Mode, direction?: 'A' | 'B', routeId?: string) => void
  finish: () => void
  quit: () => void
}

export const useGame = create<Game>((set, get) => {
  const session = (routeId: string, direction: 'A' | 'B', guided: boolean, busy = false, test = false) => {
    const { map, world, network } = get()
    const whole = map!.routes.find((r) => r.id === routeId)!.directions.find((d) => d.id === direction)!
    const route = test ? section(whole, TEST_ROAD.from, TEST_ROAD.to, TEST_ROAD.lead) : whole
    if (!busy) return new GameSession(map!, world!, route, guided)
    const traffic = new Traffic(map!, network!)
    traffic.density = useSettings.getState().traffic
    return new GameSession(map!, world!, route, guided, traffic)
  }
  return {
    screen: 'loading',
    cameFrom: 'menu',
    mode: 'route',
    routeId: FIRST_ROUTE,
    direction: 'A',
    camera: 'chase',
    touch: matchMedia('(pointer: coarse)').matches,
    tilting: false,
    upright: false,
    map: undefined,
    world: undefined,
    network: undefined,
    session: undefined,
    ready: false,
    money: undefined,
    outcome: undefined,
    test: undefined,
    async load() {
      set({ screen: 'loading' })
      try {
        const [response] = await Promise.all([fetch('/map/overview.json'), document.fonts.load('40px Bungee')])
        const map: MapOverview = await response.json()
        set({ map, world: new CollisionWorld(map), network: new RoadNetwork(map) })
        set({ session: session(FIRST_ROUTE, 'A', false), screen: 'menu' })
      } catch {
        set({ screen: 'failed' })
      }
    },
    show: (screen) => set((s) => ({ screen, cameFrom: screen === 'settings' || screen === 'garage' ? s.screen : s.cameFrom })),
    start(mode, direction = get().direction, routeId = get().routeId) {
      if (get().touch) {
        if (useSettings.getState().tilt) askTilt()
        goLandscape()
      }
      if (mode === 'test') [direction, routeId] = ['A', FIRST_ROUTE]
      set({ mode, direction, routeId, ready: false, screen: 'driving', session: session(routeId, direction, mode !== 'free', true, mode === 'test') })
      get().session!.gearbox.engine = engineAt(useWallet.getState().engine)
    },
    finish() {
      const { mode, direction, routeId } = get()
      const { passengers, metres, record, route, seconds, gearbox } = get().session!
      passengers!.settle()
      if (mode === 'test') {
        const test = gradeTest(record!.score, passengers!.carried, record!.counts)
        if (test.passed) useCareer.getState().update({ step: 'approved' })
        return set({ test, screen: 'tested' })
      }
      const money = tripMoney(passengers!.fares, metres, gearbox.engine.kmPerLitre)
      const outcome = mode === 'career' ? useCareer.getState().finishTrip({
        to: route!.to, route: routeId, direction, driving: record!.score, satisfaction: passengers!.satisfaction, carried: passengers!.carried,
        expected: passengers!.expected, takeHome: money.takeHome, seconds, km: route!.length / 1000, mistakes: record!.counts,
      }) : undefined
      useWallet.getState().add(money.takeHome + (outcome?.bonus ?? 0))
      set({ money, outcome, screen: 'arrived' })
    },
    quit: () => set((s) => ({ ready: false, session: session(FIRST_ROUTE, 'A', false), screen: s.mode === 'career' || s.mode === 'test' ? 'career' : 'menu' })),
  }
})
