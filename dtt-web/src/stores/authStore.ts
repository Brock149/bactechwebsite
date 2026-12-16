import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export interface AdminProfile {
  id: string
  user_id: string
  name: string
  role: 'therapist' | 'parent'
  clinic_id: string | null
  avatar_url: string | null
}

interface AuthState {
  user: User | null
  session: Session | null
  profile: AdminProfile | null
  allProfiles: AdminProfile[]
  loading: boolean
  initialized: boolean

  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (
    email: string,
    password: string,
    name: string,
    role: 'therapist' | 'parent',
  ) => Promise<{ error: string | null }>
  createAdminProfile: (
    name: string,
    role: 'therapist' | 'parent',
  ) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  fetchProfile: (userId: string) => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  allProfiles: [],
  loading: true,
  initialized: false,

  initialize: async () => {
    if (get().initialized) return
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session?.user) {
        await get().fetchProfile(session.user.id)
      }

      set({
        session,
        user: session?.user ?? null,
        loading: false,
        initialized: true,
      })

      supabase.auth.onAuthStateChange(async (_event, nextSession) => {
        set({ session: nextSession, user: nextSession?.user ?? null })
        if (nextSession?.user) {
          await get().fetchProfile(nextSession.user.id)
        } else {
          set({ profile: null, allProfiles: [] })
        }
      })
    } catch {
      set({ loading: false, initialized: true })
    }
  },

  fetchProfile: async (_userId: string) => {
    const { data } = await supabase.rpc('get_all_my_profiles')
    if (!Array.isArray(data) || data.length === 0) {
      set({ profile: null, allProfiles: [] })
      return
    }

    const profiles = data as AdminProfile[]
    const adminProfile =
      profiles.find((p) => p.role === 'therapist' || p.role === 'parent') ?? null

    set({ profile: adminProfile, allProfiles: profiles })
  },

  signIn: async (email, password) => {
    set({ loading: true })
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    set({ loading: false })
    return { error: error?.message ?? null }
  },

  signUp: async (email, password, name, role) => {
    set({ loading: true })
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error || !data.user) {
      set({ loading: false })
      return { error: error?.message ?? 'Sign up failed' }
    }

    const { error: profileError } = await supabase.rpc('create_profile', {
      p_name: name,
      p_role: role,
    })

    set({ loading: false })
    return { error: profileError?.message ?? null }
  },

  createAdminProfile: async (name, role) => {
    const { error } = await supabase.rpc('create_profile', {
      p_name: name,
      p_role: role,
    })
    if (error) return { error: error.message }
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) await useAuthStore.getState().fetchProfile(user.id)
    return { error: null }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({ user: null, session: null, profile: null, allProfiles: [] })
  },
}))
