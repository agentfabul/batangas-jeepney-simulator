import { blankCareer } from '../stores/career.ts'
import { blankWallet } from '../stores/wallet.ts'
import { supabase } from './supabase.ts'

export interface Save { career: ReturnType<typeof blankCareer>; wallet: ReturnType<typeof blankWallet> }
export interface Stored { data: Save; version: number }
export interface Mark { user: string; version: number; dirty: boolean; sent?: Save }

const GIVE_UP = 15_000

function keep<T extends object>(blank: T, from: unknown): T {
  const given = (from ?? {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries(blank).map(([k, v]) => {
    const g = given[k]
    return [k, typeof g === typeof v && g !== null && Array.isArray(g) === Array.isArray(v) ? g : v]
  })) as T
}

export const clean = (data: unknown): Save => {
  const { career, wallet } = (data ?? {}) as Partial<Save>
  return { career: keep(blankCareer(), career), wallet: keep(blankWallet(), wallet) }
}

export const started = ({ career, wallet }: Save) => !!(career.name || career.trips || wallet.trips || wallet.balance || Object.keys(career.custom).length)

const text = (value: unknown) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v))
export const same = (a: unknown, b: unknown) => text(a) === text(b)

export function decide(here: Save, there: Stored | undefined, mark: Mark | undefined, user: string) {
  if (mark && !mark.dirty) return mark.user === user && mark.version && !there ? 'send' : 'take'
  if (mark && mark.user !== user) return started(here) ? 'ask' : 'take'
  if (!there) return 'send'
  if (mark && (mark.version === there.version || same(mark.sent, there.data))) return 'send'
  if (same(here, there.data)) return 'take'
  if (mark) return 'ask'
  if (!started(here)) return 'take'
  return started(there.data) ? 'ask' : 'send'
}

const table = () => supabase!.from('saves')

export async function fetchSave(): Promise<Stored | undefined> {
  const { data, error } = await table().select('data, version').abortSignal(AbortSignal.timeout(GIVE_UP)).maybeSingle()
  if (error) throw error
  return data ? { data: clean(data.data), version: data.version } : undefined
}

export async function storeSave(user: string, data: Save, version: number): Promise<number | undefined> {
  const { data: row, error } = version
    ? await table().update({ data }).eq('user_id', user).eq('version', version).select('version').abortSignal(AbortSignal.timeout(GIVE_UP)).maybeSingle()
    : await table().insert({ data }).select('version').abortSignal(AbortSignal.timeout(GIVE_UP)).maybeSingle()
  if (error && error.code !== '23505') throw error
  return row?.version
}
