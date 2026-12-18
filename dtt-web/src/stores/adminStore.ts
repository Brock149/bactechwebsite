import { create } from 'zustand'
import { supabase } from '../lib/supabase'

export interface ClientProfile {
  id: string
  user_id: string
  name: string
  role: 'patient'
  clinic_id: string | null
  handler_id: string | null
  avatar_url: string | null
  created_at: string
}

export interface GameSession {
  id: string
  profile_id: string
  dataset_id: string | null
  game_mode: 'standard' | 'infinite'
  num_pairs: number
  messy: boolean
  messy_tilt: boolean
  messy_sideways: boolean
  shuffle_mode: boolean
  fade_percentage: number
  started_at: string
  ended_at: string | null
  total_correct: number
  total_incorrect: number
  correct_first_try: number
  longest_streak: number
  effective_deck_size: number
  avg_response_correct_ms: number | null
  avg_response_incorrect_ms: number | null
  duration_seconds: number | null
}

export interface ClientReportSummary {
  sessions: number
  totalCardsPlayed: number
  correctFirstTry: number
  incorrectTrials: number
  totalIncorrectPresses: number
  accuracy: number
  errorRate: number
  bestStreak: number
  avgStreak: number
  avgCorrectResponseMs: number
  avgIncorrectResponseMs: number
  avgSessionDurationSec: number
  messySessions: number
  shuffleSessions: number
  days: number
}

export interface SessionSeriesItem {
  id: string
  started_at: string
  ended_at?: string | null
  game_mode: string
  num_pairs: number
  messy: boolean
  shuffle_mode: boolean
  total_correct: number
  total_incorrect: number
  correct_first_try: number
  longest_streak: number
  duration_seconds: number | null
  fallback_duration_seconds?: number | null
  avg_response_correct_ms: number | null
  avg_response_incorrect_ms: number | null
  accuracy: number
  error_rate: number
  preset_id?: string | null
  preset_name?: string | null
}

export interface CardAccuracyItem {
  card_id: string
  card_label: string | null
  dataset_name: string | null
  total_shown: number
  correct: number
  incorrect: number
  accuracy: number
  avg_response_ms: number | null
  avg_correct_ms: number | null
  avg_incorrect_ms: number | null
}

export interface ArraySizeBreakdown {
  num_pairs: number
  sessions: number
  avg_accuracy: number
  avg_correct_ms: number | null
  avg_streak: number
}

export interface MissTryCard {
  card_label: string
  try1: number
  try2: number
  try3: number
  try4plus: number
}

export interface MissTries {
  try1: number
  try2: number
  try3: number
  try4plus: number
  byCard: MissTryCard[]
}

export interface MessyBreakdown {
  messy: boolean
  sessions: number
  avg_accuracy: number
  avg_correct_ms: number | null
  avg_streak: number
  /** Optional label when exporting Normal / Messy / Shuffle rows. */
  conditionLabel?: string
}

export interface Dataset {
  id: string
  owner_id: string
  clinic_id: string | null
  name: string
  is_builtin: boolean
  created_at: string
  card_count?: number
}

export interface Card {
  id: string
  dataset_id: string
  label: string
  image_path: string | null
  emoji: string | null
  sort_order: number
}

export interface ClientSettings {
  game_mode: 'standard' | 'infinite'
  num_pairs: number
  messy: boolean
  messy_rotation: boolean
  messy_flip: boolean
  messy_tilt: boolean
  shuffle: boolean
  dataset_id: string | null
  cards_left_after_incorrect: number
  step_down_on_repeat_miss?: boolean
  infinite_goal: number
  /** First-try corrects that fill the Party meter / open the gift. Default 10. */
  corrects_to_gift: number
  preset_label: string | null
}

export interface Clinic {
  id: string
  name: string
  code: string
  owner_id: string
  created_at: string
  joined_at?: string
  is_primary?: boolean
}

export type ShareScope = 'all' | 'org_only' | 'none'

export interface PatientOrgShare {
  patient_id: string
  clinic_id: string
  share_scope: ShareScope
  clinic_name?: string
  clinic_code?: string
  updated_at?: string
}

export interface OrgParentOption {
  id: string
  name: string
  user_id: string
  role: string
}

export interface Preset {
  id: string
  name: string
  config: ClientSettings
  created_by_role: 'parent' | 'clinic'
  clinic_id?: string | null
  clinic_name?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export const DEFAULT_CLIENT_SETTINGS: ClientSettings = {
  game_mode: 'standard',
  num_pairs: 5,
  messy: false,
  messy_rotation: true,
  messy_flip: true,
  messy_tilt: true,
  shuffle: true,
  dataset_id: null,
  cards_left_after_incorrect: 1,
  step_down_on_repeat_miss: true,
  infinite_goal: 10,
  corrects_to_gift: 10,
  preset_label: null,
}

interface AdminState {
  clients: ClientProfile[]
  selectedClient: ClientProfile | null
  clientSessions: GameSession[]
  clientReport: ClientReportSummary | null
  sessionSeries: SessionSeriesItem[]
  cardAccuracy: CardAccuracyItem[]
  arrayBreakdown: ArraySizeBreakdown[]
  messyBreakdown: MessyBreakdown[]
  missTries: MissTries | null
  datasets: Dataset[]
  selectedDataset: Dataset | null
  datasetCards: Card[]
  clinic: Clinic | null
  organizations: Clinic[]
  presets: Preset[]
  loadingClients: boolean
  loadingSessions: boolean
  loadingReport: boolean
  loadingDatasets: boolean
  loadingPresets: boolean
  presetFilterReady: boolean

  fetchClients: (adminProfileId: string) => Promise<void>
  createClient: (
    name: string,
    handlerProfileId: string,
  ) => Promise<{ data: ClientProfile | null; error: string | null }>
  selectClient: (client: ClientProfile) => void
  fetchClientSessions: (clientId: string, limit?: number) => Promise<void>
  fetchClientReport: (
    clientId: string,
    days?: number,
    presetId?: string | null,
  ) => Promise<void>
  fetchDatasets: (adminProfileId: string, clinicId?: string | null) => Promise<void>
  selectDataset: (dataset: Dataset) => void
  fetchDatasetCards: (datasetId: string) => Promise<void>
  fetchClinic: (clinicId: string) => Promise<void>
  fetchMyOrganizations: (profileId: string) => Promise<Clinic[]>
  fetchPresets: (clientProfileId: string) => Promise<void>
  createPreset: (
    clientProfileId: string,
    name: string,
    config: ClientSettings,
  ) => Promise<{ data: Preset | null; error: string | null }>
  updatePreset: (
    presetId: string,
    name: string,
    config: ClientSettings,
  ) => Promise<{ error: string | null }>
  deletePreset: (presetId: string) => Promise<{ error: string | null }>
  setActivePreset: (
    clientProfileId: string,
    presetId: string,
  ) => Promise<{ error: string | null }>
  fetchPatientOrgShares: (
    patientId: string,
  ) => Promise<{ data: PatientOrgShare[]; error: string | null }>
  setPatientOrgShare: (
    patientId: string,
    clinicId: string,
    scope: ShareScope,
  ) => Promise<{ error: string | null }>
  grantPatientOwnership: (
    patientId: string,
    newParentProfileId: string,
  ) => Promise<{ data: ClientProfile | null; error: string | null }>
  listOrgParentsForTransfer: (
    patientId: string,
  ) => Promise<{ data: OrgParentOption[]; error: string | null }>
  leaveOrganization: (
    profileId: string,
    clinicId?: string | null,
  ) => Promise<{ error: string | null }>
}

export const useAdminStore = create<AdminState>((set) => ({
  clients: [],
  selectedClient: null,
  clientSessions: [],
  clientReport: null,
  sessionSeries: [],
  cardAccuracy: [],
  arrayBreakdown: [],
  messyBreakdown: [],
  missTries: null,
  datasets: [],
  selectedDataset: null,
  datasetCards: [],
  clinic: null,
  organizations: [],
  presets: [],
  loadingClients: false,
  loadingSessions: false,
  loadingReport: false,
  loadingDatasets: false,
  loadingPresets: false,
  presetFilterReady: true,

  fetchClients: async (adminProfileId) => {
    set({ loadingClients: true })
    try {
      const { data, error } = await supabase.rpc('get_clinic_and_handler_patients', {
        p_handler_id: adminProfileId,
      })

      if (error) {
        console.warn('fetchClients error:', error.message)
        set({ clients: [], loadingClients: false })
        return
      }

      set({
        clients: (Array.isArray(data) ? data : []) as ClientProfile[],
        loadingClients: false,
      })
    } catch {
      set({ loadingClients: false })
    }
  },

  selectClient: (client) => set({ selectedClient: client, clientSessions: [] }),

  fetchClientSessions: async (clientId, limit = 50) => {
    set({ loadingSessions: true })
    try {
      const { data } = await supabase.rpc('get_session_history', {
        p_profile_id: clientId,
        p_limit: limit,
      })
      set({
        clientSessions: (Array.isArray(data) ? data : []) as GameSession[],
        loadingSessions: false,
      })
    } catch {
      set({ loadingSessions: false })
    }
  },

  fetchClientReport: async (clientId, days = 30, presetId = null) => {
    set({ loadingReport: true })
    const filtered = {
      summary: { p_profile_id: clientId, p_days: days, p_preset_id: presetId },
      series: { p_profile_id: clientId, p_days: days, p_preset_id: presetId },
      cards: { p_profile_id: clientId, p_limit: 200, p_days: days, p_preset_id: presetId },
      breakdown: { p_profile_id: clientId, p_days: days, p_preset_id: presetId },
    }
    const plain = {
      summary: { p_profile_id: clientId, p_days: days },
      series: { p_profile_id: clientId, p_days: days },
      cards: { p_profile_id: clientId, p_limit: 200 },
      breakdown: { p_profile_id: clientId, p_days: days },
    }
    try {
      let presetFilterReady = true
      let [summaryRes, seriesRes, cardRes, breakdownRes] = await Promise.all([
        supabase.rpc('get_client_report_summary', filtered.summary),
        supabase.rpc('get_session_series', filtered.series),
        supabase.rpc('get_card_accuracy_report', filtered.cards),
        supabase.rpc('get_settings_breakdown', filtered.breakdown),
      ])
      const unsupported = [summaryRes, seriesRes, cardRes, breakdownRes].some((res) =>
        /could not find the function|schema cache|p_preset_id/i.test(res.error?.message ?? ''),
      )
      if (unsupported) {
        presetFilterReady = false
        ;[summaryRes, seriesRes, cardRes, breakdownRes] = await Promise.all([
          supabase.rpc('get_client_report_summary', plain.summary),
          supabase.rpc('get_session_series', plain.series),
          supabase.rpc('get_card_accuracy_report', plain.cards),
          supabase.rpc('get_settings_breakdown', plain.breakdown),
        ])
      }

      const breakdown = breakdownRes.data as
        | { byArraySize: ArraySizeBreakdown[]; byMessyMode: MessyBreakdown[] }
        | null
      let missRes = await supabase.rpc('get_miss_tries', {
        p_profile_id: clientId,
        p_days: days,
        p_preset_id: presetId,
      })
      if (
        missRes.error &&
        /could not find the function|schema cache|p_preset_id/i.test(missRes.error.message ?? '')
      ) {
        missRes = await supabase.rpc('get_miss_tries', {
          p_profile_id: clientId,
          p_days: days,
        })
      }
      const missTries = missRes.error ? null : (missRes.data as MissTries)

      set({
        clientReport: summaryRes.data as ClientReportSummary | null,
        sessionSeries: (Array.isArray(seriesRes.data) ? seriesRes.data : []) as SessionSeriesItem[],
        cardAccuracy: (Array.isArray(cardRes.data) ? cardRes.data : []) as CardAccuracyItem[],
        arrayBreakdown: breakdown?.byArraySize ?? [],
        messyBreakdown: breakdown?.byMessyMode ?? [],
        missTries,
        presetFilterReady,
        loadingReport: false,
      })
    } catch {
      set({ loadingReport: false })
    }
  },

  fetchDatasets: async (adminProfileId) => {
    set({ loadingDatasets: true })
    try {
      const { data, error } = await supabase.rpc('get_handler_datasets', {
        p_handler_id: adminProfileId,
      })

      if (error) {
        console.warn('fetchDatasets error:', error.message)
        set({ datasets: [], loadingDatasets: false })
        return
      }

      set({
        datasets: (Array.isArray(data) ? data : []) as Dataset[],
        loadingDatasets: false,
      })
    } catch {
      set({ loadingDatasets: false })
    }
  },

  selectDataset: (dataset) => set({ selectedDataset: dataset, datasetCards: [] }),

  fetchDatasetCards: async (datasetId) => {
    const { data, error } = await supabase.rpc('get_dataset_cards', {
      p_dataset_id: datasetId,
    })
    if (error) {
      set({ datasetCards: [] })
      return
    }
    set({ datasetCards: (Array.isArray(data) ? data : []) as Card[] })
  },

  createClient: async (name, handlerProfileId) => {
    const { data, error } = await supabase.rpc('create_patient', {
      p_name: name,
      p_handler_id: handlerProfileId,
    })
    return { data: data as ClientProfile | null, error: error?.message ?? null }
  },

  fetchClinic: async (clinicId) => {
    const { data } = await supabase.from('clinics').select('*').eq('id', clinicId).single()
    if (data) set({ clinic: data as Clinic })
  },

  fetchMyOrganizations: async (profileId) => {
    const { data, error } = await supabase.rpc('list_my_organizations', {
      p_profile_id: profileId,
    })
    if (error) {
      // Older DB without 025 — fall back to single clinic_id stamp
      const { data: profile } = await supabase
        .from('profiles')
        .select('clinic_id')
        .eq('id', profileId)
        .single()
      if (!profile?.clinic_id) {
        set({ organizations: [], clinic: null })
        return []
      }
      const { data: clinic } = await supabase
        .from('clinics')
        .select('*')
        .eq('id', profile.clinic_id)
        .single()
      const list = clinic ? [{ ...(clinic as Clinic), is_primary: true }] : []
      set({ organizations: list, clinic: list[0] ?? null })
      return list
    }
    const list = (Array.isArray(data) ? data : []) as Clinic[]
    const primary = list.find((o) => o.is_primary) ?? list[0] ?? null
    set({ organizations: list, clinic: primary })
    return list
  },

  fetchPresets: async (clientProfileId) => {
    set({ loadingPresets: true })
    try {
      const { data } = await supabase.rpc('get_presets', { p_profile_id: clientProfileId })
      set({
        presets: (Array.isArray(data) ? data : []) as Preset[],
        loadingPresets: false,
      })
    } catch {
      set({ presets: [], loadingPresets: false })
    }
  },

  createPreset: async (clientProfileId, name, config) => {
    const { data, error } = await supabase.rpc('create_preset', {
      p_profile_id: clientProfileId,
      p_name: name,
      p_config: config,
    })
    if (!error && data) {
      set((state) => ({ presets: [...state.presets, data as Preset] }))
    }
    return { data: data as Preset | null, error: error?.message ?? null }
  },

  updatePreset: async (presetId, name, config) => {
    const { error } = await supabase.rpc('update_preset', {
      p_preset_id: presetId,
      p_name: name,
      p_config: config,
    })
    if (!error) {
      set((state) => ({
        presets: state.presets.map((p) =>
          p.id === presetId ? { ...p, name, config, updated_at: new Date().toISOString() } : p,
        ),
      }))
    }
    return { error: error?.message ?? null }
  },

  deletePreset: async (presetId) => {
    const { error } = await supabase.rpc('delete_preset', { p_preset_id: presetId })
    if (!error) {
      set((state) => ({ presets: state.presets.filter((p) => p.id !== presetId) }))
    }
    return { error: error?.message ?? null }
  },

  setActivePreset: async (clientProfileId, presetId) => {
    const { error } = await supabase.rpc('set_active_preset_id', {
      p_profile_id: clientProfileId,
      p_preset_id: presetId,
    })
    if (!error) {
      set((state) => ({
        presets: state.presets.map((p) => ({ ...p, is_active: p.id === presetId })),
      }))
    }
    return { error: error?.message ?? null }
  },

  fetchPatientOrgShares: async (patientId) => {
    const { data, error } = await supabase.rpc('get_patient_org_shares', {
      p_patient_id: patientId,
    })
    if (error) {
      return { data: [], error: error.message }
    }
    return { data: (Array.isArray(data) ? data : []) as PatientOrgShare[], error: null }
  },

  setPatientOrgShare: async (patientId, clinicId, scope) => {
    const { error } = await supabase.rpc('set_patient_org_share', {
      p_patient_id: patientId,
      p_clinic_id: clinicId,
      p_scope: scope,
    })
    return { error: error?.message ?? null }
  },

  grantPatientOwnership: async (patientId, newParentProfileId) => {
    const { data, error } = await supabase.rpc('grant_patient_ownership', {
      p_patient_id: patientId,
      p_new_parent_id: newParentProfileId,
    })
    if (!error && data) {
      const granted = data as ClientProfile
      set((state) => ({
        clients: state.clients.map((c) => (c.id === patientId ? { ...c, ...granted } : c)),
        selectedClient:
          state.selectedClient?.id === patientId
            ? { ...state.selectedClient, ...granted }
            : state.selectedClient,
      }))
    }
    return { data: (data as ClientProfile) ?? null, error: error?.message ?? null }
  },

  listOrgParentsForTransfer: async (patientId) => {
    const { data, error } = await supabase.rpc('list_org_parents_for_transfer', {
      p_patient_id: patientId,
    })
    if (error) return { data: [], error: error.message }
    return { data: (Array.isArray(data) ? data : []) as OrgParentOption[], error: null }
  },

  leaveOrganization: async (profileId, clinicId = null) => {
    const args: { p_profile_id: string; p_clinic_id?: string } = {
      p_profile_id: profileId,
    }
    if (clinicId) args.p_clinic_id = clinicId
    const { error } = await supabase.rpc('leave_organization', args)
    if (error) {
      // Older databases may not have the RPC yet — fall back to clearing this profile only
      const { error: fallbackError } = await supabase
        .from('profiles')
        .update({ clinic_id: null })
        .eq('id', profileId)
      if (fallbackError) return { error: error.message }
      set({ clinic: null, organizations: [] })
      return { error: null }
    }
    const remaining = await useAdminStore.getState().fetchMyOrganizations(profileId)
    if (remaining.length === 0) set({ clinic: null })
    return { error: null }
  },
}))
