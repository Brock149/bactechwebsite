import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { learnerPlural, learnerSingular } from '../lib/roleLabels'
import {
  DEFAULT_CLIENT_SETTINGS,
  type ClientSettings,
  type Dataset,
  type OrgParentOption,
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
const CORRECTS_TO_GIFT = [3, 5, 8, 10, 15, 20] as const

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
          CORRECTS BEFORE GIFT
        </label>
        <p className="muted">
          How many first-try correct answers fill the Party meter and open the gift box (fills one
          Pal silhouette). Default is 10.
        </p>
        <div className="chips">
          {CORRECTS_TO_GIFT.map((n) => (
            <button
              key={n}
              type="button"
              className={`chip ${(settings.corrects_to_gift ?? 10) === n ? 'on' : ''}`}
              onClick={() => onChange('corrects_to_gift', n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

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
          CARD SET (ORG DATASET)
        </label>
        <p className="muted">
          Datasets are organization card libraries. This preset only picks which set to play.
        </p>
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

function isHomePreset(preset: Preset): boolean {
  return preset.created_by_role === 'parent'
}

function presetGroupKey(preset: Preset): string {
  if (isHomePreset(preset)) return 'home'
  if (preset.clinic_id) return `org:${preset.clinic_id}`
  const name = preset.clinic_name?.trim()
  return name ? `org-name:${name}` : 'org:unknown'
}

function presetGroupLabel(
  preset: Preset,
  organizations: { id: string; name: string }[],
): string {
  if (isHomePreset(preset)) return 'Home presets'
  const fromMembership = organizations.find((o) => o.id === preset.clinic_id)
  const name = fromMembership?.name?.trim() || preset.clinic_name?.trim()
  return name ? `${name} presets` : 'Organization presets'
}

export function ClientConfigurePage() {
  const { id = '' } = useParams()
  const profile = useAuthStore((s) => s.profile)
  const {
    clients,
    datasets,
    presets,
    loadingPresets,
    organizations,
    fetchClients,
    fetchDatasets,
    fetchPresets,
    fetchMyOrganizations,
    createPreset,
    updatePreset,
    deletePreset,
    setActivePreset,
    fetchPatientOrgShares,
    setPatientOrgShare,
    grantPatientOwnership,
    listOrgParentsForTransfer,
  } = useAdminStore()

  const isParent = profile?.role === 'parent'
  const client = clients.find((c) => c.id === id)
  const ownsClient = !!client && client.handler_id === profile?.id
  const canGrant =
    !isParent && !!client && ownsClient

  const [mode, setMode] = useState<Mode>('list')
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null)
  const [presetName, setPresetName] = useState('')
  const [settings, setSettings] = useState<ClientSettings>(DEFAULT_CLIENT_SETTINGS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shares, setShares] = useState<PatientOrgShare[]>([])
  const [shareReady, setShareReady] = useState(true)
  const [savingShare, setSavingShare] = useState(false)
  const [ownershipMessage, setOwnershipMessage] = useState<string | null>(null)
  const [parentOptions, setParentOptions] = useState<OrgParentOption[]>([])
  const [selectedParentId, setSelectedParentId] = useState('')
  const [granting, setGranting] = useState(false)

  const load = useCallback(async () => {
    if (!id || !profile?.id) return
    if (clients.length === 0) await fetchClients(profile.id)
    const orgs = await fetchMyOrganizations(profile.id)
    await Promise.all([fetchPresets(id), fetchDatasets(profile.id, profile.clinic_id)])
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
    if (!isParent && ownsClient) {
      const { data } = await listOrgParentsForTransfer(id)
      setParentOptions(data)
    }
    void orgs
  }, [
    id,
    profile?.id,
    profile?.clinic_id,
    clients.length,
    isParent,
    ownsClient,
    fetchClients,
    fetchPresets,
    fetchDatasets,
    fetchMyOrganizations,
    fetchPatientOrgShares,
    listOrgParentsForTransfer,
  ])

  useEffect(() => {
    void load()
  }, [load])

  const shareTargets = useMemo(() => {
    // Orgs the parent belongs to — share rows may or may not exist yet
    return organizations.map((org) => {
      const existing = shares.find((s) => s.clinic_id === org.id)
      return {
        clinic_id: org.id,
        clinic_name: org.name,
        share_scope: (existing?.share_scope ?? null) as ShareScope | null,
      }
    })
  }, [organizations, shares])

  const onShareChange = async (clinicId: string, scope: ShareScope, clinicName?: string) => {
    if (!ownsClient) return
    setSavingShare(true)
    setError(null)
    const { error: shareError } = await setPatientOrgShare(id, clinicId, scope)
    setSavingShare(false)
    if (shareError) {
      setError(shareError)
      return
    }
    setShares((prev) => {
      const rest = prev.filter((s) => s.clinic_id !== clinicId)
      return [
        ...rest,
        {
          patient_id: id,
          clinic_id: clinicId,
          share_scope: scope,
          clinic_name: clinicName,
        },
      ]
    })
  }

  const onGrant = async () => {
    if (!canGrant || !selectedParentId) return
    const parent = parentOptions.find((p) => p.id === selectedParentId)
    if (
      !window.confirm(
        `Transfer ${client?.name ?? 'this child'} to ${parent?.name ?? 'this parent'}? They become the lasting home for play history. Your organization keeps access under Sharing.`,
      )
    ) {
      return
    }
    setGranting(true)
    setOwnershipMessage(null)
    const { error: grantError } = await grantPatientOwnership(id, selectedParentId)
    setGranting(false)
    if (grantError) {
      setError(grantError)
      return
    }
    setOwnershipMessage(`Ownership moved to ${parent?.name ?? 'the parent'}.`)
    setSelectedParentId('')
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

  const primaryOrg =
    organizations.find((o) => o.is_primary) ?? organizations[0] ?? null
  const mySectionKey = isParent
    ? 'home'
    : primaryOrg?.id
      ? `org:${primaryOrg.id}`
      : profile?.clinic_id
        ? `org:${profile.clinic_id}`
        : null

  const mySectionTitle = isParent
    ? 'Home presets'
    : primaryOrg?.name
      ? `${primaryOrg.name} presets`
      : 'Organization presets'

  const myPresets = useMemo(() => {
    if (!mySectionKey) {
      // Clinic with no org yet: never claim home or foreign presets as ours
      return []
    }
    return presets.filter((p) => presetGroupKey(p) === mySectionKey)
  }, [presets, mySectionKey])

  const groupedOther = useMemo(() => {
    const map = new Map<string, { label: string; presets: Preset[] }>()
    for (const preset of presets) {
      const key = presetGroupKey(preset)
      if (mySectionKey && key === mySectionKey) continue
      const existing = map.get(key)
      if (existing) existing.presets.push(preset)
      else map.set(key, { label: presetGroupLabel(preset, organizations), presets: [preset] })
    }
    // Home first, then org sections A–Z by label
    return [...map.entries()]
      .sort(([keyA, a], [keyB, b]) => {
        if (keyA === 'home') return -1
        if (keyB === 'home') return 1
        return a.label.localeCompare(b.label)
      })
      .map(([, group]) => group)
  }, [presets, mySectionKey, organizations])

  if (mode === 'create' || mode === 'edit') {
    return (
      <div>
        <button className="btn ghost" type="button" onClick={() => setMode('list')}>
          ← Back to Presets
        </button>
        <h1 className="page-title">
          {mode === 'create'
            ? `New ${isParent ? 'Home' : 'Organization'} Preset`
            : `Edit: ${editingPreset?.name}`}
        </h1>
        <div className="field">
          <label htmlFor="preset-name">Preset name</label>
          <input
            id="preset-name"
            className="text-input"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder={isParent ? 'e.g. Home — Easy' : 'e.g. Morning session'}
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
          ? 'Presets are this child’s game configs. Home presets are yours; each organization keeps its own section by name. Datasets (card photos) live on the org, not here. Play uses the Active preset. New children stay home-only until you share them.'
          : 'Presets are per-client game configs under each owner’s section. Home presets stay with the parent — they are never mixed into your clinic list. Datasets are org-scoped card libraries; presets only pick which set to play. Play uses the Active preset.'}
      </p>

      {canGrant && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Transfer ownership to a parent</h2>
          <p className="muted">
            Parents cannot claim a child themselves. When the parent has joined this organization,
            transfer ownership here. Play history stays; they become the lasting home account.
          </p>
          {parentOptions.length === 0 ? (
            <p className="muted">
              No parent accounts in your organization yet. Ask the parent to join with the invite
              code first.
            </p>
          ) : (
            <div className="field">
              <label htmlFor="grant-parent">Parent</label>
              <select
                id="grant-parent"
                className="text-input"
                value={selectedParentId}
                onChange={(e) => setSelectedParentId(e.target.value)}
              >
                <option value="">Choose a parent…</option>
                {parentOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                className="btn"
                type="button"
                style={{ marginTop: '0.75rem' }}
                disabled={!selectedParentId || granting}
                onClick={() => void onGrant()}
              >
                {granting ? 'Transferring…' : 'Transfer ownership'}
              </button>
            </div>
          )}
        </div>
      )}

      {ownershipMessage && <p className="muted">{ownershipMessage}</p>}

      {isParent && ownsClient && shareReady && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Sharing with organizations</h2>
          <p className="muted">
            This child starts <strong>home only</strong>. Join school, clinic, or tutor orgs, then
            choose what each one can see. You can belong to more than one organization.
          </p>
          {shareTargets.length === 0 ? (
            <p className="muted">
              You are not in an organization yet. Open Organization, join with an invite code, then
              come back to share this child.
            </p>
          ) : (
            shareTargets.map((target) => (
              <div key={target.clinic_id} style={{ marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', marginBottom: '0.35rem' }}>
                  {target.clinic_name}
                  {!target.share_scope && (
                    <span className="muted" style={{ fontWeight: 500 }}>
                      {' '}
                      · not shared yet (home only for this org)
                    </span>
                  )}
                </h3>
                <div
                  className="share-options"
                  role="group"
                  aria-label={`What ${target.clinic_name} can see`}
                >
                  {SHARE_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`share-option ${target.share_scope === opt.value ? 'on' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={target.share_scope === opt.value}
                        disabled={savingShare}
                        onChange={() =>
                          void onShareChange(target.clinic_id, opt.value, target.clinic_name)
                        }
                      />
                      <span>
                        <strong>{opt.label}</strong>
                        <br />
                        <span className="muted">{opt.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))
          )}
          {savingShare && <p className="muted">Saving…</p>}
        </div>
      )}

      {isParent && ownsClient && !shareReady && (
        <p className="muted" style={{ marginBottom: '1rem' }}>
          Sharing controls need a database update on Supabase (migrations 023 and 025). Ask Brock to
          run them, then refresh.
        </p>
      )}

      {error && <p className="error-text">{error}</p>}

      <div className="toolbar">
        <h2 style={{ margin: 0, fontSize: '1rem' }}>{mySectionTitle}</h2>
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

      {groupedOther.map((group) => (
        <div key={group.label}>
          <h2 style={{ fontSize: '1rem', marginTop: '1.5rem' }}>{group.label}</h2>
          {group.presets.map((preset) => (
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
        </div>
      ))}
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
            {' · '}gift @{cfg.corrects_to_gift ?? 10}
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
