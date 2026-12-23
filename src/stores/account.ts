import { create } from 'zustand'
import { clean, decide, fetchSave, type Mark, type Save, type Stored, storeSave } from '../services/cloud.ts'
import { supabase } from '../services/supabase.ts'
import { blankCareer, useCareer } from './career.ts'
import { blankWallet, useWallet } from './wallet.ts'

const MARK = 'jeepney-account'
const SEND_AFTER = 2500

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

export const progressHere = (): Save => clean({ career: useCareer.getState(), wallet: useWallet.getState() })

let applying = false, edits = 0, timer: ReturnType<typeof setTimeout> | undefined, sending: Promise<void> | undefined

function apply({ career, wallet }: Save) {
  applying = true
  useCareer.setState(career)
  useWallet.setState(wallet)
  applying = false
}

const hydrated = ({ persist }: typeof useCareer | typeof useWallet) => new Promise<void>((done) => {
  if (persist.hasHydrated()) return done()
  persist.onFinishHydration(() => done())
})

export const useAccount = create<Account>()((set) => ({
  status: 'idle',
  problem: '',
  async signIn() {
    set({ problem: '' })
    const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })
    if (error) set({ problem: 'Google sign-in did not open. Try again.' })
  },
  async signOut() {
    set({ problem: '' })
    if (readMark()?.dirty) await send()
    if (readMark()?.dirty) return set({ problem: 'Your latest progress is not saved yet. Connect to the internet, then sign out.' })
    set({ user: undefined, status: 'idle', choice: undefined })
    writeMark()
    apply({ career: blankCareer(), wallet: blankWallet() })
    await supabase!.auth.signOut({ scope: 'local' })
  },
  choose(keep) {
    const { user, choice } = useAccount.getState()
    if (!user || !choice) return
    set({ choice: undefined, status: 'saved' })
    writeMark({ user: user.id, version: choice.version, dirty: keep === 'here' })
    if (keep === 'here') void send()
    else apply(choice.data)
  },
}))

async function open(user: { id: string; name: string }) {
  useAccount.setState({ user, status: 'saving', problem: '' })
  try {
    await Promise.all([hydrated(useCareer), hydrated(useWallet)])
    const there = await fetchSave()
    if (useAccount.getState().user?.id !== user.id) return
    const next = decide(progressHere(), there, readMark(), user.id)
    if (next === 'ask') return useAccount.setState({ choice: there, status: 'idle' })
    if (next === 'fresh') apply({ career: blankCareer(), wallet: blankWallet() })
    if (next === 'take') apply(there!.data)
    writeMark({ user: user.id, version: there?.version ?? 0, dirty: next === 'send' || next === 'fresh' })
    if (next === 'send' || next === 'fresh') await send()
    else useAccount.setState({ status: 'saved' })
  } catch {
    useAccount.setState({ status: 'offline' })
  }
}

function send() {
  clearTimeout(timer)
  return (sending ??= push().finally(() => { sending = undefined }))
}

async function push() {
  const { user, choice } = useAccount.getState(), mark = readMark()
  if (!user || choice || mark?.user !== user.id || !mark.dirty) return
  const before = edits
  useAccount.setState({ status: 'saving' })
  try {
    const version = await storeSave(user.id, progressHere(), mark.version)
    if (version === undefined) return void setTimeout(() => open(user))
    const more = edits !== before
    writeMark({ user: user.id, version, dirty: more })
    if (more) later()
    else useAccount.setState({ status: 'saved' })
  } catch {
    useAccount.setState({ status: 'offline' })
  }
}

const later = () => {
  clearTimeout(timer)
  timer = setTimeout(() => void send(), SEND_AFTER)
}

function changed() {
  const mark = readMark(), { user } = useAccount.getState()
  if (applying || !mark) return
  edits++
  writeMark({ ...mark, dirty: true })
  if (mark.user === user?.id) later()
}

export function startAccount() {
  if (!supabase) return
  if (new URLSearchParams(location.search).has('error')) {
    useAccount.setState({ problem: 'Google sign-in was not finished. Try again.' })
    history.replaceState(null, '', location.pathname)
  }
  void Promise.all([hydrated(useCareer), hydrated(useWallet)]).then(() => {
    useCareer.subscribe(changed)
    useWallet.subscribe(changed)
  })
  supabase.auth.onAuthStateChange((_, session) => {
    const now = useAccount.getState().user, next = session?.user
    if (next?.id === now?.id) return
    if (!next) return useAccount.setState({ user: undefined, status: 'idle', choice: undefined })
    const { full_name, name } = next.user_metadata
    const user = { id: next.id, name: String(full_name ?? name ?? next.email ?? 'Player') }
    useAccount.setState({ user })
    setTimeout(() => void open(user))
  })
  addEventListener('online', () => {
    const { user, status } = useAccount.getState()
    if (user && status === 'offline') void open(user)
  })
}
