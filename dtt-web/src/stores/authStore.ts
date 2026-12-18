import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type AdminRole = 'therapist' | 'parent'

export interface AdminProfile {
  id: string
  user_id: string
  name: string
  role: AdminRole
  clinic_id: string | null
  avatar_url: string | null
}

function roleFromMetadata(user: User | null | undefined): AdminRole | null {
  const meta = user?.user_metadata ?? {}
  const raw = meta.admin_role ?? meta.role
  if (raw === 'therapist' || raw === 'parent') return raw
  return null
}

function nameFromMetadata(user: User | null | undefined): string | null {
  const meta = user?.user_metadata ?? {}
  const name = typeof meta.name === 'string' ? meta.name.trim() : ''
  if (name) return name
  const full = typeof meta.full_name === 'string' ? meta.full_name.trim() : ''
  return full || null
}

interface AuthState {
  user: User | null
  session: Session | null
  profile: AdminProfile | null
  allProfiles: AdminProfile[]
  /** Therapist with no org yet — must create or join before Clients. */
  needsOrgSetup: boolean
  loading: boolean
  initialized: boolean

  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (
    email: string,
    password: string,
    name: string,
    role: AdminRole,
  ) => Promise<{ error: string | null }>
  createAdminProfile: (name: string, role: AdminRole) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  fetchProfile: (userId: string) => Promise<void>
  refreshOrgGate: () => Promise<void>
  getPendingRole: () => AdminRole | null
  getPendingName: () => string | null
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  profile: null,
  allProfiles: [],
  needsOrgSetup: false,
  loading: true,
  initialized: false,

  getPendingRole: () => roleFromMetadata(get().user),
  getPendingName: () => nameFromMetadata(get().user),

  initialize: async () => {
    if (get().initialized) return
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session?.user) {
        set({ session, user: session.user })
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
          set({ profile: null, allProfiles: [], needsOrgSetup: false })
        }
      })
    } catch {
      set({ loading: false, initialized: true })
    }
  },

  fetchProfile: async (_userId: string) => {
    const { data } = await supabase.rpc('get_all_my_profiles')
    const profiles = Array.isArray(data) ? (data as AdminProfile[]) : []
    let adminProfile =
      profiles.find((p) => p.role === 'therapist' || p.role === 'parent') ?? null

    // Signup may have stored role/name in auth metadata when create_profile
    // could not run (email confirm / no session). Create once — do not re-ask.
    if (!adminProfile) {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const pendingRole = roleFromMetadata(user)
      const pendingName = nameFromMetadata(user)
      if (user && pendingRole && pendingName) {
        const { error } = await supabase.rpc('create_profile', {
          p_name: pendingName,
          p_role: pendingRole,
        })
        if (!error) {
          const { data: again } = await supabase.rpc('get_all_my_profiles')
          const next = Array.isArray(again) ? (again as AdminProfile[]) : []
          adminProfile =
            next.find((p) => p.role === 'therapist' || p.role === 'parent') ?? null
          set({ allProfiles: next, profile: adminProfile })
          if (adminProfile) {
            await get().refreshOrgGate()
            return
          }
        }
      }
      set({ profile: null, allProfiles: profiles, needsOrgSetup: false })
      return
    }

    set({ profile: adminProfile, allProfiles: profiles })
    await get().refreshOrgGate()
  },

  refreshOrgGate: async () => {
    const profile = get().profile
    if (!profile || profile.role !== 'therapist') {
      set({ needsOrgSetup: false })
      return
    }

    const { data, error } = await supabase.rpc('list_my_organizations', {
      p_profile_id: profile.id,
    })
    if (!error && Array.isArray(data)) {
      set({ needsOrgSetup: data.length === 0 })
      return
    }

    // Older DB without multi-org RPC — fall back to clinic_id stamp
    set({ needsOrgSetup: !profile.clinic_id })
  },

  signIn: async (email, password) => {
    set({ loading: true })
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    set({ loading: false })
    return { error: error?.message ?? null }
  },

  signUp: async (email, password, name, role) => {
    set({ loading: true })
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          role,
          admin_role: role,
        },
      },
    })
    if (error || !data.user) {
      set({ loading: false })
      return { error: error?.message ?? 'Sign up failed' }
    }

    // Prefer creating the profile now when a session exists. If email
    // confirmation leaves no session, metadata still carries role for later.
    if (data.session) {
      const { error: profileError } = await supabase.rpc('create_profile', {
        p_name: name,
        p_role: role,
      })
      set({ loading: false })
      return { error: profileError?.message ?? null }
    }

    set({ loading: false })
    return { error: null }
  },

  createAdminProfile: async (name, role) => {
    const { error } = await supabase.rpc('create_profile', {
      p_name: name,
      p_role: role,
    })
    if (error) return { error: error.message }

    // Persist so future sign-ins never re-ask Parent vs Therapist.
    await supabase.auth.updateUser({
      data: { name, role, admin_role: role },
    })

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      set({ user })
      await useAuthStore.getState().fetchProfile(user.id)
    }
    return { error: null }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({
      user: null,
      session: null,
      profile: null,
      allProfiles: [],
      needsOrgSetup: false,
    })
  },
}))
