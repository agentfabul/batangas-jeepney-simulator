import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const box = vi.hoisted(() => {
  const store = new Map<string, string>(), tabs = new Set<{ onmessage?: (e: { data: unknown }) => void }>()
  let line: Promise<unknown> = Promise.resolve()
  class Channel {
    onmessage?: (e: { data: unknown }) => void
    constructor() { tabs.add(this) }
    postMessage(data: unknown) { for (const t of tabs) if (t !== this) setTimeout(() => t.onmessage?.({ data: structuredClone(data) }), 1) }
  }
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    location: { search: '', origin: 'http://localhost', pathname: '/' }, addEventListener: () => {}, BroadcastChannel: Channel,
  })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_: string, work: () => Promise<unknown>) => (line = line.then(work)) } } })
  const heard = new Set<(event: string, session: unknown) => void>()
  return { store, rows: new Map<string, { data: unknown; version: number }>(), me: '', online: true, lost: false, writes: 0, heard, listen: (e: string, x: unknown) => heard.forEach((f) => f(e, x)) }
})

vi.mock('../src/services/saves.ts', () => ({ saves: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }))
vi.mock('../src/services/supabase.ts', () => {
  const answer = (work: () => { data: unknown; error: unknown }) => ({ abortSignal: () => ({ maybeSingle: async () => {
    await new Promise((done) => setTimeout(done, 50))
    if (!box.online) throw new Error('offline')
    const reply = work()
    if (box.lost && box.writes) throw new Error('reply lost')
    return reply
  } }) })
  const from = () => ({
    select: () => answer(() => ({ data: structuredClone(box.rows.get(box.me) ?? null), error: null })),
    insert: ({ data }: { data: unknown }) => ({ select: () => answer(() => {
      if (box.rows.has(box.me)) return { data: null, error: { code: '23505' } }
      box.writes++
      box.rows.set(box.me, { data: structuredClone(data), version: 1 })
      return { data: { version: 1 }, error: null }
    }) }),
    update: ({ data }: { data: unknown }) => ({ eq: () => ({ eq: (_: string, version: number) => ({ select: () => answer(() => {
      if (box.rows.get(box.me)?.version !== version) return { data: null, error: null }
      box.writes++
      box.rows.set(box.me, { data: structuredClone(data), version: version + 1 })
      return { data: { version: version + 1 }, error: null }
    }) }) }) }),
  })
  return { supabase: { from, auth: {
    initialize: async () => ({ error: null }), onAuthStateChange: (f: (event: string, session: unknown) => void) => void box.heard.add(f),
    signOut: async () => box.listen('SIGNED_OUT', null), signInWithOAuth: async () => ({ error: null }),
  } } }
})

vi.useFakeTimers()
async function openTab() {
  vi.resetModules()
  const { startAccount, useAccount } = await import('../src/stores/account.ts')
  const { blankCareer, useCareer } = await import('../src/stores/career.ts')
  const { blankWallet, useWallet } = await import('../src/stores/wallet.ts')
  startAccount()
  await vi.advanceTimersByTimeAsync(10)
  return { useAccount, blankCareer, useCareer, blankWallet, useWallet }
}
const second = await openTab()
const { useAccount, blankCareer, useCareer, blankWallet, useWallet } = await openTab()
const { clean } = await import('../src/services/cloud.ts')

const settle = () => vi.advanceTimersByTimeAsync(6000)
const signIn = async (id: string, name = id) => {
  box.me = id
  const session = { user: { id, email: `${id}@example.com`, user_metadata: { full_name: name } } }
  box.listen('INITIAL_SESSION', session)
  box.listen('SIGNED_IN', session)
  await settle()
}
const signOut = async () => { const done = useAccount.getState().signOut(); await settle(); await done }
const saved = (id: string) => clean(box.rows.get(id)?.data)
const account = (name: string, balance: number, version = 3) => ({ data: { career: { ...blankCareer(), name, xp: 950 }, wallet: { ...blankWallet(), balance, trips: 4 } }, version })

beforeEach(async () => {
  box.online = true
  box.lost = false
  box.listen('SIGNED_OUT', null)
  await settle()
  box.store.clear()
  box.rows.clear()
  useCareer.setState(blankCareer())
  useWallet.setState(blankWallet())
  await settle()
  box.writes = 0
})

afterEach(async () => {
  await settle()
  expect(second.useCareer.getState().name).toBe(useCareer.getState().name)
  expect(second.useWallet.getState().balance).toBe(useWallet.getState().balance)
})

it('sends the progress on this device to a new account once', async () => {
  useCareer.setState({ name: 'Juan' })
  useWallet.getState().add(250)
  await signIn('a', 'Juan Cruz')
  expect(saved('a')).toMatchObject({ career: { name: 'Juan' }, wallet: { balance: 250 } })
  expect(box.writes).toBe(1)
  expect(useAccount.getState()).toMatchObject({ user: { name: 'Juan Cruz' }, status: 'saved' })
})

it('brings the account progress to a new device', async () => {
  box.rows.set('a', account('Maria', 900))
  await signIn('a')
  expect(useCareer.getState().name).toBe('Maria')
  expect(useWallet.getState().balance).toBe(900)
  expect(box.writes).toBe(0)
})

it('saves new trips after signing in, in one write', async () => {
  await signIn('a')
  box.writes = 0
  useWallet.getState().add(100)
  useWallet.getState().add(50)
  await settle()
  expect(saved('a').wallet.balance).toBe(150)
  expect(box.writes).toBe(1)
})

it.each(['here', 'account'] as const)('asks before replacing different progress, keeping %s', async (keep) => {
  box.rows.set('a', account('Maria', 900))
  useCareer.setState({ name: 'Juan' })
  useWallet.getState().add(70)
  await signIn('a')
  expect(useAccount.getState().choice?.data.career.name).toBe('Maria')
  expect(useCareer.getState().name).toBe('Juan')
  expect(saved('a').career.name).toBe('Maria')
  useAccount.getState().choose(keep)
  await settle()
  const name = keep === 'here' ? 'Juan' : 'Maria'
  expect(useCareer.getState().name).toBe(name)
  expect(saved('a').career.name).toBe(name)
})

it('keeps trips made offline and sends them later', async () => {
  await signIn('a')
  box.online = false
  useWallet.getState().add(300)
  await settle()
  expect(useAccount.getState().status).toBe('offline')
  await signOut()
  expect(useAccount.getState().user).toBeTruthy()
  expect(useWallet.getState().balance).toBe(300)
  box.online = true
  await signOut()
  expect(saved('a').wallet.balance).toBe(300)
  expect(useAccount.getState().user).toBeUndefined()
  expect(useWallet.getState().balance).toBe(0)
})

it('asks when another device saved first', async () => {
  await signIn('a')
  box.rows.set('a', account('Maria', 900, 7))
  useWallet.getState().add(40)
  await settle()
  expect(saved('a').wallet.balance).toBe(900)
  expect(useAccount.getState().choice?.version).toBe(7)
})

it('never gives one player the progress of another', async () => {
  await signIn('a')
  useWallet.getState().add(500)
  await settle()
  box.listen('SIGNED_OUT', null)
  await signIn('b')
  expect(saved('b').wallet.balance).toBe(0)
  expect(useWallet.getState().balance).toBe(0)
  expect(saved('a').wallet.balance).toBe(500)
})

it('ignores damaged account data', () => {
  const save = clean({ career: { name: 5, history: 'x', xp: 40, hacked: true }, wallet: null })
  expect(save.career).toEqual({ ...blankCareer(), xp: 40 })
  expect(save.wallet).toEqual(blankWallet())
})

it('keeps the progress on this device when signing out before it was ever saved', async () => {
  box.online = false
  useCareer.setState({ name: 'Juan' })
  useWallet.getState().add(700)
  await signIn('a')
  expect(useAccount.getState().status).toBe('offline')
  await signOut()
  await settle()
  expect(useAccount.getState().user).toBeUndefined()
  expect(useCareer.getState().name).toBe('Juan')
  expect(useWallet.getState().balance).toBe(700)
})

it('tries again by itself after a failed first save', async () => {
  box.online = false
  useWallet.getState().add(80)
  await signIn('a')
  box.online = true
  await vi.advanceTimersByTimeAsync(40_000)
  expect(saved('a').wallet.balance).toBe(80)
  expect(useAccount.getState().status).toBe('saved')
})

it('does not ask when only the reply to a save was lost', async () => {
  await signIn('a')
  box.lost = true
  box.writes = 0
  useWallet.getState().add(100)
  await settle()
  expect(saved('a').wallet.balance).toBe(100)
  expect(useAccount.getState().status).toBe('offline')
  box.lost = false
  useWallet.getState().add(60)
  await settle()
  expect(useAccount.getState().choice).toBeUndefined()
  expect(saved('a').wallet.balance).toBe(160)
})

it('adds up trips from two open tabs', async () => {
  await signIn('a')
  useWallet.getState().add(100)
  await settle()
  second.useWallet.getState().add(5)
  await settle()
  expect(saved('a').wallet.balance).toBe(105)
})

it('clears the other tab too when the next player signs in', async () => {
  useCareer.setState({ name: 'Anna' })
  await signIn('a')
  await signOut()
  await settle()
  await signIn('b')
  second.useWallet.getState().add(10)
  await settle()
  expect(saved('b')).toMatchObject({ career: { name: '' }, wallet: { balance: 10 } })
  expect(saved('a').career.name).toBe('Anna')
})

it('asks before dropping unsaved trips of another account', async () => {
  await signIn('a')
  box.online = false
  useWallet.getState().add(900)
  await settle()
  box.listen('SIGNED_OUT', null)
  box.online = true
  await signIn('b')
  expect(useWallet.getState().balance).toBe(900)
  expect(useAccount.getState().choice).toBeTruthy()
  expect(box.rows.has('b')).toBe(false)
  useAccount.getState().choose('account')
  second.useAccount.getState().choose('account')
  await settle()
  expect(useWallet.getState().balance).toBe(0)
  expect(saved('b').wallet.balance).toBe(0)
})

it('asks before replacing a jeepney painted in the garage', async () => {
  box.rows.set('a', account('Maria', 900))
  useCareer.setState({ custom: { batangueno: { name: 'ATE JOY' } } })
  await signIn('a')
  expect(useAccount.getState().choice).toBeTruthy()
})

it('takes newer progress from another device when the player comes back', async () => {
  await signIn('a')
  box.rows.set('a', account('Maria', 600, 9))
  await signIn('a')
  expect(useWallet.getState().balance).toBe(600)
  expect(useAccount.getState().choice).toBeUndefined()
})

it('clears the account after a reset', async () => {
  box.rows.set('a', account('Maria', 900))
  await signIn('a')
  useCareer.getState().reset()
  useWallet.getState().reset()
  await settle()
  expect(saved('a')).toMatchObject({ career: { name: '', xp: 0 }, wallet: { balance: 0 } })
})
