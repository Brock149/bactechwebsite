import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

function buildClient(): SupabaseClient {
  if (!supabaseConfigured) {
    console.warn(
      'Supabase credentials missing — set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (same values as the Expo DTT Admin app).',
    )
  }

  return createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseAnonKey || 'placeholder',
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      },
    },
  )
}

export const supabase = buildClient()
