import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env

export const supabase = url && key && navigator.locks ? createClient(url, key, { auth: { flowType: 'pkce' } }) : undefined
