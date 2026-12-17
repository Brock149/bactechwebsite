import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { learnerPlural, learnerSingular } from '../lib/roleLabels'
import {
  DEFAULT_CLIENT_SETTINGS,
  type ClientSettings,
  type Dataset,
  type PatientOrgShare,
  type Preset,
  type ShareScope,
  useAdminStore,
} from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

const SHARE_OPTIONS: { value: ShareScope; label: string; hint: string }[] = [
  {
    value: 'all',
    label: 'See all play history',
    hint: 'Everything this child has played, including home.',
  },
  {
    value: 'org_only',
    label: 'Only sessions from this organization’s presets',
    hint: 'Home play stays private to you.',
  },
  {
    value: 'none',
    label: 'See nothing',
    hint: 'Hide this child from the organization’s lists and reports.',
  },
]

const PAIR_OPTIONS = [2, 3, 4, 5, 6, 8, 10] as const
const CARDS_LEFT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
const INFINITE_GOALS = [5, 10, 15, 20, 25, 30] as const

type Mode = 'list' | 'create' | 'edit'

function maxAllowedPairs(cardCount: number): number {
  const allowed = PAIR_OPTIONS.filter((n) => n <= cardCount)
  return allowed.length > 0 ? allowed[allowed.length - 1]! : PAIR_OPTIONS[0]
}

function clampPairs(
  settings: ClientSettings,
  datasets: { id: string; card_count?: number }[],
): ClientSettings {
  if (!settings.dataset_id) return settings
  const count = datasets.find((d) => d.id === settings.dataset_id)?.card_count
  if (count == null) return settings
  const max = maxAllowedPairs(count)
  if (settings.num_pairs <= max && count >= 2) return settings
  return { ...settings, num_pairs: max }
}

function SettingsForm({
  settings,
  datasets,
  onChange,
}: {
  settings: ClientSettings
  datasets: Dataset[]
  onChange: <K extends keyof ClientSettings>(key: K, value: ClientSettings[K]) => void
}) {
  const selectedCardCount = settings.dataset_id
    ? (datasets.find((d) => d.id === settings.dataset_id)?.card_count ?? 10)
    : 10

  const handleSelectDataset = (id: string | null) => {
    onChange('dataset_id', id)
    if (id) {
      const count = datasets.find((d) => d.id === id)?.card_count ?? 10
      const max = maxAllowedPairs(count)
      if (settings.num_pairs > max) onChange('num_pairs', max)
    }
  }

  return (
    <>
      <div className="card" style={{ marginBottom: '1rem' }}>
        <label className="muted" style={{ fontWeight: 700, fontSize: '0.75rem' }}>
          GAME MODE
        </label>
        <div className="segmented" style={{ marginTop: '0.5rem' }}>
          {(['standard', 'infinite'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={settings.game_mode === m ? 'on' : ''}
              onClick={() => onChange('game_mode', m)}
            >
              {m === 'standard' ? 'Standard' : 'Infinite Loop'}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <label className="muted" style={{ fontWeight: 700, fontSize: '0.75rem' }}>
          ARRAY SIZE (PAIRS)
        </label>
        {settings.dataset_id && (
          <p className="muted">Limited to {selectedCardCount} cards in selected dataset.</p>
        )}
        <div className="chips" style={{ marginTop: '0.5rem' }}>
          {PAIR_OPTIONS.map((n) => {
            const disabled = n > selectedCardCount
            return (
              <button
                key={n}
                type="button"
                className={`chip ${settings.num_pairs === n && !disabled ? 'on' : ''}`}
                disabled={disabled}
                onClick={() => onChange('num_pairs', n)}
              >
                {n}
              </button>
            )
          })}
        </div>
      </div>

      {settings.game_mode === 'infinite' && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <label className="muted" style={{ fontWeight: 700, fontSize: '0.75rem' }}>
            CORRECT ANSWER GOAL
          </label>
          <div className="chips" style={{ marginTop: '0.5rem' }}>
            {INFINITE_GOALS.map((n) => (
              <button
                key={n}
                type="button"
                className={`chip ${settings.infinite_goal === n ? 'on' : ''}`}
                onClick={() => onChange('infinite_goal', n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <label className="muted" style={{ fontWeight: 700, fontSize: '0.75rem' }}>
          CARDS LEFT AFTER INCORRECT
        </label>
        <p className="muted">
          How many choices stay up after the first wrong answer. 1 leaves only the correct card.
        </p>
        <div className="chips">
          {CARDS_LEFT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              className={`chip ${settings.cards_left_after_incorrect === n ? 'on' : ''}`}
              onClick={() => onChange('cards_left_after_incorrect', n)}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="switch-row">
          <label>
            <strong>Step down after another miss</strong>
            <span>
              Each later miss on that same card removes one more choice until only the correct card
              is left.
            </span>
          </label>
          <input
            type="checkbox"
            checked={settings.step_down_on_repeat_miss !== false}
            onChange={(e) => onChange('step_down_on_repeat_miss', e.target.checked)}
          />
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <label className="muted" style={{ fontWeight: 700, fontSize: '0.75rem' }}>
          DATASET
        </label>
        <button
          type="button"
          className={`dataset-option ${settings.dataset_id === null ? 'on' : ''}`}
          onClick={() => handleSelectDataset(null)}
        >
          <span>Default (Built-in Cards)</span>
        </button>
        {datasets.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`dataset-option ${settings.dataset_id === d.id ? 'on' : ''}`}
            onClick={() => handleSelectDataset(d.id)}
          >
            <span>{d.name}</span>
            {d.card_count != null && <span className="muted">{d.card_count} cards</span>}
          </button>
        ))}
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div className="switch-row">
          <label>
            <strong>Messy Mode</strong>
            <span>Cards appear rotated or tilted</span>
          </label>
          <input
            type="checkbox"
            checked={settings.messy}
            onChange={(e) => onChange('messy', e.target.checked)}
          />
        </div>
        {settings.messy && (
          <>
            {(
              [
                ['messy_rotation', 'Rotate 180°'],
                ['messy_flip', 'Rotate 90° (sideways)'],
                ['messy_tilt', 'Slight tilt (15–30°)'],
              ] as const
            ).map(([key, label]) => (
              <div className="switch-row" key={key}>
                <label>
                  <strong>{label}</strong>
                </label>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(e) => onChange(key, e.target.checked)}
                />
              </div>
            ))}
          </>
        )}
        <div className="switch-row">
          <label>
            <strong>Shuffle Cards</strong>
            <span>Randomize card order each session</span>
          </label>
          <input
            type="checkbox"
            checked={settings.shuffle}
            onChange={(e) => onChange('shuffle', e.target.checked)}
          />
        </div>
      </div>
    </>
  )
}

export function ClientConfigurePage() {
  const { id = '' } = useParams()
  const profile = useAuthStore((s) => s.profile)
  const {
    clients,
    datasets,
    presets,
    loadingPresets,
    clinic,
    fetchClients,
    fetchDatasets,
    fetchPresets,
    fetchClinic,
    createPreset,
    updatePreset,
    deletePreset,
    setActivePreset,
    fetchPatientOrgShares,
    setPatientOrgShare,
    claimPatientOwnership,
  } = useAdminStore()

  const isParent = profile?.role === 'parent'
  const myRole: 'parent' | 'clinic' = isParent ? 'parent' : 'clinic'
  const client = clients.find((c) => c.id === id)
  const ownsClient = !!client && client.handler_id === profile?.id
  const canClaim =
    isParent && !!client && !ownsClient && !!profile?.clinic_id && client.clinic_id === profile.clinic_id

  const [mode, setMode] = useState<Mode>('list')
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null)
  const [presetName, setPresetName] = useState('')
  const [settings, setSettings] = useState<ClientSettings>(DEFAULT_CLIENT_SETTINGS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shares, setShares] = useState<PatientOrgShare[]>([])
  const [shareReady, setShareReady] = useState(true)
  const [savingShare, setSavingShare] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [ownershipMessage, setOwnershipMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id || !profile?.id) return
    if (clients.length === 0) await fetchClients(profile.id)
    await Promise.all([fetchPresets(id), fetchDatasets(profile.id, profile.clinic_id)])
    if (profile.clinic_id) void fetchClinic(profile.clinic_id)
    if (isParent) {
      const { data, error: shareError } = await fetchPatientOrgShares(id)
      if (shareError && /could not find the function|schema cache/i.test(shareError)) {
        setShareReady(false)
        setShares([])
      } else {
        setShareReady(true)
        setShares(data)
      }
    }
  }, [
    id,
    profile?.id,
    profile?.clinic_id,
    clients.length,
    isParent,
    fetchClients,
    fetchPresets,
    fetchDatasets,
    fetchClinic,
    fetchPatientOrgShares,
  ])

  useEffect(() => {
    void load()
  }, [load])

  const activeShareClinicId = client?.clinic_id ?? profile?.clinic_id ?? null
  const activeShare =
    shares.find((s) => s.clinic_id === activeShareClinicId) ??
    (activeShareClinicId && clinic?.id === activeShareClinicId
      ? {
          patient_id: id,
          clinic_id: activeShareClinicId,
          share_scope: 'all' as ShareScope,
          clinic_name: clinic.name,
        }
      : null)

  const onShareChange = async (scope: ShareScope) => {
    if (!activeShareClinicId || !ownsClient) return
    setSavingShare(true)
    setError(null)
    const { error: shareError } = await setPatientOrgShare(id, activeShareClinicId, scope)
    setSavingShare(false)
    if (shareError) {
      setError(shareError)
      return
    }
    setShares((prev) => {
      const rest = prev.filter((s) => s.clinic_id !== activeShareClinicId)
      return [
        ...rest,
        {
          patient_id: id,
          clinic_id: activeShareClinicId,
          share_scope: scope,
          clinic_name: clinic?.name ?? activeShare?.clinic_name,
        },
      ]
    })
  }

  const onClaim = async () => {
    if (!canClaim) return
    if (
      !window.confirm(
        `Take ownership of ${client?.name ?? 'this child'}? You will become the lasting home for their play history. The organization can still see what you allow under Sharing.`,
      )
    ) {
      return
    }
    setClaiming(true)
    setOwnershipMessage(null)
    const { error: claimError } = await claimPatientOwnership(id)
    setClaiming(false)
    if (claimError) {
      setError(claimError)
      return
    }
    setOwnershipMessage('You now own this child’s account history.')
    void load()
  }

  const onChange = <K extends keyof ClientSettings>(key: K, value: ClientSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }))

  const openCreate = () => {
    setEditingPreset(null)
    setPresetName('')
    setSettings(DEFAULT_CLIENT_SETTINGS)
    setMode('create')
    setError(null)
  }

  const openEdit = (preset: Preset) => {
    setEditingPreset(preset)
    setPresetName(preset.name)
    setSettings(clampPairs({ ...DEFAULT_CLIENT_SETTINGS, ...preset.config }, datasets))
    setMode('edit')
    setError(null)
  }

  const handleSave = async () => {
    if (!id || !presetName.trim()) {
      setError('Please give this preset a name.')
      return
    }
    const next = clampPairs(settings, datasets)
    setSettings(next)
    setSaving(true)
    setError(null)
    const result =
      mode === 'create'
        ? await createPreset(id, presetName.trim(), next)
        : await updatePreset(editingPreset!.id, presetName.trim(), next)
    setSaving(false)
    if (result.error) setError(result.error)
    else setMode('list')
  }

  const ownsAsClinic = !isParent && !!client?.handler_id && client.handler_id === profile?.id
  const filedRole = (role: Preset['created_by_role']) =>
    ownsAsClinic && role === 'parent' ? 'clinic' : role
  const myPresets = presets.filter((p) => filedRole(p.created_by_role) === myRole)
  const otherPresets = presets.filter((p) => filedRole(p.created_by_role) !== myRole)
  const otherLabel = isParent ? 'Clinic presets' : 'Home presets'

  if (mode === 'create' || mode === 'edit') {
    return (
      <div>
        <button className="btn ghost" type="button" onClick={() => setMode('list')}>
          ← Back to Presets
        </button>
        <h1 className="page-title">
          {mode === 'create'
            ? `New ${isParent ? 'Home' : 'Clinic'} Preset`
            : `Edit: ${editingPreset?.name}`}
        </h1>
        <div className="field">
          <label htmlFor="preset-name">Preset name</label>
          <input
            id="preset-name"
            className="text-input"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder={isParent ? 'e.g. Home — Easy' : 'e.g. Clinic session'}
            maxLength={60}
          />
        </div>
        <SettingsForm settings={settings} datasets={datasets} onChange={onChange} />
        {error && <p className="error-text">{error}</p>}
        <button className="btn" type="button" disabled={saving} onClick={() => void handleSave()}>
          {saving ? 'Saving…' : mode === 'create' ? 'Create Preset' : 'Save Changes'}
        </button>
      </div>
    )
  }

  return (
    <div>
      <p>
        <Link to="/clients">← {learnerPlural(profile?.role)}</Link>
      </p>
      <h1 className="page-title">
        {client?.name ?? `${learnerSingular(profile?.role, true)} presets`}
      </h1>
      <p className="page-hint">
        {isParent
          ? 'Home presets are the program you run at home. Clinic presets come from the organization. Play uses the one marked Active.'
          : "Clinic presets are this organization's program. Home presets belong to the parent. Play uses the one marked Active."}
      </p>

      {canClaim && (
        <div className="card" style={{ marginBottom: '1rem', borderColor: 'var(--warning)' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Take ownership</h2>
          <p className="muted">
            The clinic added this child first. When you have a parent account, you should own their
            history. Tap below to move ownership to you — play history is kept.
          </p>
          <button className="btn" type="button" disabled={claiming} onClick={() => void onClaim()}>
            {claiming ? 'Taking ownership…' : 'Take ownership'}
          </button>
        </div>
      )}

      {ownershipMessage && <p className="muted">{ownershipMessage}</p>}

      {isParent && ownsClient && activeShareClinicId && shareReady && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Sharing with organization</h2>
          <p className="muted">
            You choose what{' '}
            <strong>{activeShare?.clinic_name ?? clinic?.name ?? 'this organization'}</strong> can
            see. (You can only be in one org at a time for now.)
          </p>
          <div className="share-options" role="group" aria-label="What the organization can see">
            {SHARE_OPTIONS.map((opt) => (
              <label key={opt.value} className={`share-option ${activeShare?.share_scope === opt.value ? 'on' : ''}`}>
                <input
                  type="checkbox"
                  checked={activeShare?.share_scope === opt.value}
                  disabled={savingShare}
                  onChange={() => void onShareChange(opt.value)}
                />
                <span>
                  <strong>{opt.label}</strong>
                  <br />
                  <span className="muted">{opt.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {savingShare && <p className="muted">Saving…</p>}
        </div>
      )}

      {isParent && ownsClient && !shareReady && (
        <p className="muted" style={{ marginBottom: '1rem' }}>
          Sharing controls need a one-time database update on Supabase (migration 023). Ask Brock to
          run it, then refresh.
        </p>
      )}

      <div className="toolbar">
        <h2 style={{ margin: 0, fontSize: '1rem' }}>
          {isParent ? 'Home presets' : 'Clinic presets'}
        </h2>
        <button className="btn" type="button" onClick={openCreate}>
          + New
        </button>
      </div>

      {loadingPresets ? (
        <p className="muted">Loading presets…</p>
      ) : myPresets.length === 0 ? (
        <div className="empty card">
          <p>No presets yet — tap + New to create one.</p>
        </div>
      ) : (
        myPresets.map((preset) => (
          <PresetCard
            key={preset.id}
            preset={preset}
            canEdit
            onEdit={() => openEdit(preset)}
            onDelete={async () => {
              if (!window.confirm(`Delete “${preset.name}”? This cannot be undone.`)) return
              const { error: delError } = await deletePreset(preset.id)
              if (delError) window.alert(delError)
            }}
            onSetActive={async () => {
              const { error: activeError } = await setActivePreset(id, preset.id)
              if (activeError) window.alert(activeError)
            }}
          />
        ))
      )}

      {otherPresets.length > 0 && (
        <>
          <h2 style={{ fontSize: '1rem', marginTop: '1.5rem' }}>{otherLabel}</h2>
          {otherPresets.map((preset) => (
            <PresetCard
              key={preset.id}
              preset={preset}
              canEdit={false}
              onSetActive={async () => {
                const { error: activeError } = await setActivePreset(id, preset.id)
                if (activeError) window.alert(activeError)
              }}
            />
          ))}
        </>
      )}
    </div>
  )
}

function PresetCard({
  preset,
  canEdit,
  onEdit,
  onDelete,
  onSetActive,
}: {
  preset: Preset
  canEdit: boolean
  onEdit?: () => void
  onDelete?: () => void
  onSetActive: () => void
}) {
  const cfg = preset.config
  return (
    <div className={`preset-card ${preset.is_active ? 'active' : ''}`}>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div>
          <strong>
            {preset.name}{' '}
            {preset.is_active && <span className="badge active">Active</span>}
          </strong>
          <div className="muted">
            {cfg.game_mode === 'infinite' ? '∞ Infinite' : '▶ Standard'} · {cfg.num_pairs} pairs
            {cfg.messy ? ' · Messy' : ''}
            {cfg.shuffle ? ' · Shuffle' : ''}
            {cfg.dataset_id ? ' · Custom set' : ''}
          </div>
        </div>
      </div>
      <div className="preset-actions">
        {!preset.is_active && (
          <button className="btn secondary" type="button" onClick={onSetActive}>
            Set Active
          </button>
        )}
        {canEdit && (
          <>
            <button className="btn secondary" type="button" onClick={onEdit}>
              Edit
            </button>
            <button className="btn danger" type="button" onClick={onDelete}>
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  )
}
