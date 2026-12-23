import { create } from 'zustand'
import { clean, decide, fetchSave, type Mark, same, type Save, type Stored, storeSave } from '../services/cloud.ts'
import { supabase } from '../services/supabase.ts'
import { blankCareer, useCareer } from './career.ts'
import { blankWallet, useWallet } from './wallet.ts'

const MARK = 'jeepney-account'
const SEND_AFTER = 2500
const RETRY_AFTER = 30_000

interface Account {
  user?: { id: string; name: string }
  status: 'idle' | 'saving' | 'saved' | 'offline'
  problem: string
  choice?: Stored
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  choose: (keep: 'here' | 'account') => void
}

const readMark = (): Mark | undefined => JSON.parse(localStorage.getItem(MARK) ?? 'null') ?? undefined
const writeMark = (mark?: Mark) => (mark ? localStorage.setItem(MARK, JSON.stringify(mark)) : localStorage.removeItem(MARK))

const blank = (): Save => ({ career: blankCareer(), wallet: blankWallet() })
export const progressHere = (): Save => clean({ career: useCareer.getState(), wallet: useWallet.getState() })

let applying = false, timer: ReturnType<typeof setTimeout> | undefined
const otherTabs = new BroadcastChannel(MARK)

function put({ career, wallet }: Save) {
  applying = true
  useCareer.setState(career)
  useWallet.setState(wallet)
  applying = false
}

function apply(save: Save) {
  if (same(save, progressHere())) return
  put(save)
  otherTabs.postMessage(save)
}

const hydrated = ({ persist }: typeof useCareer | typeof useWallet) => new Promise<void>((done) => {
  if (persist.hasHydrated()) return done()
  persist.onFinishHydration(() => done())
})

export const useAccount = create<Account>()((set, get) => ({
  status: 'idle',
  problem: '',
  async signIn() {
    set({ problem: '' })
    const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin, queryParams: { prompt: 'select_account' } } })
    if (error) set({ problem: 'Google sign-in did not open. Try again.' })
  },
  async signOut() {
    set({ problem: '' })
    if (readMark()?.dirty) await sync()
    const mark = readMark(), mine = mark?.user === get().user?.id
    if (mine && mark?.dirty) return set({ problem: 'Your latest progress is not saved yet. Connect to the internet, then sign out.' })
    set({ user: undefined, status: 'idle', choice: undefined })
    if (mine) {
      writeMark()
      apply(blank())
    }
    await supabase!.auth.signOut({ scope: 'local' })
  },
  choose(keep) {
    const { user, choice } = get()
    if (!user || !choice) return
    if (keep === 'account') apply(choice.data)
    writeMark({ user: user.id, version: choice.version, dirty: keep === 'here' })
    set({ choice: undefined, status: 'saving' })
    later(0)
  },
}))

const sync = () => navigator.locks.request(MARK, async () => {
  const { user, choice } = useAccount.getState()
  if (!user || choice) return
  try {
    await Promise.all([hydrated(useCareer), hydrated(useWallet)])
    const there = await fetchSave()
    if (useAccount.getState().user?.id !== user.id) return
    const sent = progressHere(), next = decide(sent, there, readMark(), user.id)
    const { data, version } = there ?? { data: blank(), version: 0 }
    if (next === 'ask') return useAccount.setState({ choice: { data, version }, status: 'idle' })
    if (next === 'take') {
      apply(data)
      writeMark({ user: user.id, version, dirty: false })
    } else {
      useAccount.setState({ status: 'saving' })
      writeMark({ user: user.id, version, dirty: true, sent })
      const stored = await storeSave(user.id, sent, version)
      const dirty = stored === undefined || !same(sent, progressHere())
      writeMark({ user: user.id, version: stored ?? version, dirty })
      if (dirty) return later()
    }
    useAccount.setState({ status: 'saved', problem: '' })
  } catch {
    useAccount.setState({ status: 'offline' })
    later(RETRY_AFTER)
  }
})

function later(wait = SEND_AFTER) {
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), wait)
}

function changed() {
  if (applying) return
  otherTabs.postMessage(progressHere())
  const mark = readMark()
  if (mark) writeMark({ ...mark, dirty: true })
  if (useAccount.getState().user) later()
}

export function startAccount() {
  if (!supabase) return
  void Promise.all([hydrated(useCareer), hydrated(useWallet)]).then(() => {
    useCareer.subscribe(changed)
    useWallet.subscribe(changed)
    otherTabs.onmessage = ({ data }) => put(clean(data))
  })
  void supabase.auth.initialize().then(({ error }) => {
    if (!error) return
    useAccount.setState({ problem: 'Google sign-in was not finished. Try again.' })
    history.replaceState(null, '', location.pathname)
  })
  supabase.auth.onAuthStateChange((_, session) => {
    const next = session?.user
    if (!next) return useAccount.setState({ user: undefined, status: 'idle', choice: undefined })
    if (next.id !== useAccount.getState().user?.id) {
      const { full_name, name } = next.user_metadata
      useAccount.setState({ user: { id: next.id, name: String(full_name ?? name ?? next.email ?? 'Player') }, status: 'saving', problem: '', choice: undefined })
    }
    later(0)
  })
  addEventListener('online', () => later(0))
}
