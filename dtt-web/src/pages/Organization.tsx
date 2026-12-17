import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { orgShareHint, roleBadgeLabel } from '../lib/roleLabels'
import { supabase } from '../lib/supabase'
import { type Clinic, useAdminStore } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

interface OrgMember {
  id: string
  name: string
  role: string
  user_id: string
}

const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomInviteCode(length = 6): string {
  let code = ''
  for (let i = 0; i < length; i++) {
    code += INVITE_CHARS[Math.floor(Math.random() * INVITE_CHARS.length)]
  }
  return code
}

export function OrganizationPage() {
  const { profile, fetchProfile, user, signOut } = useAuthStore()
  const { clinic, organizations, fetchClinic, fetchMyOrganizations } = useAdminStore()
  const [clinicName, setClinicName] = useState('')
  const [joiningCode, setJoiningCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [savingRename, setSavingRename] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null)
  const [members, setMembers] = useState<OrgMember[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const activeOrg: Clinic | null =
    organizations.find((o) => o.id === selectedOrgId) ??
    organizations.find((o) => o.is_primary) ??
    clinic ??
    organizations[0] ??
    null

  const isOwner = !!(activeOrg && user && activeOrg.owner_id === user.id)
  const ownerMember = members.find((m) => m.user_id === activeOrg?.owner_id)
  const ownerLabel = isOwner
    ? 'You (this account)'
    : (ownerMember?.name ?? 'Another account owns this org')

  const loadMembers = useCallback(async (clinicId: string) => {
    setLoadingMembers(true)
    // Parents: only load adult members — never query patient rows for the org roster
    let query = supabase
      .from('profiles')
      .select('id, name, role, user_id')
      .eq('clinic_id', clinicId)
      .order('name')
    if (profile?.role === 'parent') {
      query = query.in('role', ['parent', 'therapist'])
    }
    const { data, error: membersError } = await query
    if (membersError) {
      setMembers([])
    } else {
      setMembers((data ?? []) as OrgMember[])
    }
    setLoadingMembers(false)
  }, [profile?.role])

  const refreshOrgs = useCallback(async () => {
    if (!profile?.id) return
    const list = await fetchMyOrganizations(profile.id)
    if (list.length > 0) {
      const next =
        list.find((o) => o.id === selectedOrgId) ??
        list.find((o) => o.is_primary) ??
        list[0]!
      setSelectedOrgId(next.id)
      void fetchClinic(next.id)
      void loadMembers(next.id)
    } else {
      setSelectedOrgId(null)
      setMembers([])
    }
  }, [profile?.id, selectedOrgId, fetchMyOrganizations, fetchClinic, loadMembers])

  useEffect(() => {
    void refreshOrgs()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once profile is ready
  }, [profile?.id])

  useEffect(() => {
    if (activeOrg?.id) {
      setRenameValue(activeOrg.name)
      void loadMembers(activeOrg.id)
    } else {
      setMembers([])
    }
  }, [activeOrg?.id, activeOrg?.name, loadMembers])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!clinicName.trim() || !profile?.id || !user) return
    setCreating(true)
    setError(null)
    setMessage(null)
    const { data, error: createError } = await supabase.rpc('create_clinic', {
      p_name: clinicName.trim(),
    })
    if (createError || !data) {
      setError(createError?.message ?? 'Could not create organization.')
      setCreating(false)
      return
    }
    // 025 create_clinic already links membership + clinic_id; keep legacy update as safety
    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id)
    await fetchProfile(user.id)
    setClinicName('')
    setCreating(false)
    setSelectedOrgId(data.id)
    setMessage('Organization created. You are the owner.')
    void refreshOrgs()
  }

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault()
    if (!joiningCode.trim() || !profile?.id) return
    setJoining(true)
    setError(null)
    setMessage(null)
    const { data: foundClinic, error: joinError } = await supabase.rpc('join_clinic', {
      p_code: joiningCode.trim().toUpperCase(),
      p_profile_id: profile.id,
    })
    if (joinError || !foundClinic) {
      setError(joinError?.message ?? 'No organization found with that code.')
      setJoining(false)
      return
    }
    if (user) await fetchProfile(user.id)
    setJoiningCode('')
    setJoining(false)
    setSelectedOrgId(foundClinic.id)
    setMessage(
      profile.role === 'parent'
        ? `Joined ${foundClinic.name}. Your children stay home-only until you share each one.`
        : `Joined ${foundClinic.name}.`,
    )
    void refreshOrgs()
  }

  const handleRename = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeOrg || !isOwner || !renameValue.trim()) return
    setSavingRename(true)
    setError(null)
    setMessage(null)
    const { error: updateError } = await supabase
      .from('clinics')
      .update({ name: renameValue.trim() })
      .eq('id', activeOrg.id)
    setSavingRename(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setRenaming(false)
    setMessage('Organization renamed.')
    void refreshOrgs()
  }

  const handleRegenerateCode = async () => {
    if (!activeOrg || !isOwner) return
    if (
      !window.confirm(
        'Generate a new invite code? The old code will stop working immediately.',
      )
    ) {
      return
    }
    setRegenerating(true)
    setError(null)
    setMessage(null)
    const nextCode = randomInviteCode()
    const { error: updateError } = await supabase
      .from('clinics')
      .update({ code: nextCode })
      .eq('id', activeOrg.id)
    setRegenerating(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setMessage(`Invite code updated to ${nextCode}.`)
    void refreshOrgs()
  }

  const handleLeave = async (org: Clinic) => {
    if (!profile?.id) return
    const ownerLeaving = !!(user && org.owner_id === user.id)
    if (ownerLeaving) {
      if (
        !window.confirm(
          `Leave ${org.name}? You own this organization. Play history stays on your account. Continue?`,
        )
      ) {
        return
      }
    } else if (
      !window.confirm(
        `Leave ${org.name}? Your child’s play history stays on your account. Sharing with this org stops.`,
      )
    ) {
      return
    }
    const { leaveOrganization } = useAdminStore.getState()
    const { error: leaveError } = await leaveOrganization(profile.id, org.id)
    if (leaveError) {
      setError(leaveError)
      return
    }
    if (user) await fetchProfile(user.id)
    setMessage(`Left ${org.name}. Play history stayed on your account.`)
    void refreshOrgs()
  }

  const isParent = profile?.role === 'parent'
  const adminMembers = members.filter((m) => m.role === 'therapist' || m.role === 'parent')
  // HIPAA: parents must never see other families' kids on the org roster
  const patientMembers = isParent
    ? []
    : members.filter((m) => m.role === 'patient')
  const hasOrgs = organizations.length > 0

  return (
    <div>
      <h1 className="page-title">Organization</h1>
      <p className="page-hint">
        Your account, invite codes, and members. You can belong to more than one organization
        (school, clinic, tutor).
      </p>

      {error && <p className="error-text">{error}</p>}
      {message && <p className="muted">{message}</p>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Your account</h2>
        <p>
          <span className="muted">Name</span>
          <br />
          <strong>{profile?.name ?? '—'}</strong>
        </p>
        <p>
          <span className="muted">Role</span>
          <br />
          <span className="badge">{roleBadgeLabel(profile?.role)}</span>
        </p>
        <p>
          <span className="muted">Email</span>
          <br />
          <strong>{user?.email ?? '—'}</strong>
        </p>
      </div>

      {hasOrgs && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>
            Your organizations ({organizations.length})
          </h2>
          <p className="muted">
            Parents: joining does <strong>not</strong> auto-add your children. Share each child from
            their presets screen. Clinics transfer ownership to parents — parents never self-claim.
          </p>
          <ul className="member-list">
            {organizations.map((org) => (
              <li key={org.id}>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setSelectedOrgId(org.id)
                    void fetchClinic(org.id)
                  }}
                >
                  <strong>{org.name}</strong>
                </button>
                <span className="muted">
                  {org.is_primary || org.id === activeOrg?.id ? ' · Viewing' : ''}
                  {user && org.owner_id === user.id ? ' · Owner' : ''}
                  {' · '}
                  <button
                    type="button"
                    className="btn-link"
                    style={{ color: 'var(--danger, #b42318)' }}
                    onClick={() => void handleLeave(org)}
                  >
                    Leave
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeOrg ? (
        <>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{activeOrg.name}</h2>
              <span className={`badge ${isOwner ? 'badge-owner' : ''}`}>
                {isOwner ? 'Owner' : 'Member'}
              </span>
            </div>

            <p>
              <span className="muted">Ownership</span>
              <br />
              <strong>{ownerLabel}</strong>
            </p>
            <p className="muted" style={{ marginTop: '-0.35rem' }}>
              Only the owner can rename the org or change the invite code. Each staff person
              should use their own login (not one shared clinic password). Parents control what
              this org can see on each child’s Sharing settings.
            </p>

            {renaming && isOwner ? (
              <form onSubmit={(e) => void handleRename(e)} className="inline-form">
                <div className="field">
                  <label htmlFor="rename-org">Name</label>
                  <input
                    id="rename-org"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    autoFocus
                  />
                </div>
                <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
                  <button
                    className="btn secondary"
                    type="button"
                    onClick={() => {
                      setRenaming(false)
                      setRenameValue(activeOrg.name)
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn"
                    type="submit"
                    disabled={savingRename || !renameValue.trim()}
                  >
                    {savingRename ? 'Saving…' : 'Save name'}
                  </button>
                </div>
              </form>
            ) : (
              <p>
                <span className="muted">Name</span>
                <br />
                <strong>{activeOrg.name}</strong>
                {isOwner && (
                  <>
                    {' '}
                    <button
                      className="btn-link"
                      type="button"
                      onClick={() => setRenaming(true)}
                    >
                      Rename
                    </button>
                  </>
                )}
              </p>
            )}

            <p>
              <span className="muted">Invite code</span>
              <br />
              <strong className="invite-code">{activeOrg.code}</strong>
            </p>
            <p className="muted">{orgShareHint(profile?.role)}</p>
            {isOwner && (
              <button
                className="btn secondary"
                type="button"
                disabled={regenerating}
                onClick={() => void handleRegenerateCode()}
                style={{ marginBottom: '0.75rem' }}
              >
                {regenerating ? 'Updating…' : 'Regenerate invite code'}
              </button>
            )}

            <div>
              <button
                className="btn danger"
                type="button"
                onClick={() => void handleLeave(activeOrg)}
              >
                Leave {activeOrg.name}
              </button>
            </div>
          </div>

          <div className="card" style={{ marginBottom: '1rem' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>
              Members{' '}
              <span className="muted" style={{ fontWeight: 500 }}>
                ({members.length}
                {loadingMembers ? '…' : ''})
              </span>
            </h2>
            {loadingMembers && members.length === 0 ? (
              <p className="muted">Loading members…</p>
            ) : members.length === 0 ? (
              <p className="muted">No profiles linked to this organization yet.</p>
            ) : (
              <>
                {adminMembers.length > 0 && (
                  <div className="member-block">
                    <h3 className="member-heading">Admins &amp; parents</h3>
                    <ul className="member-list">
                      {adminMembers.map((m) => (
                        <li key={m.id}>
                          <strong>{m.name}</strong>
                          <span className="muted">
                            {roleBadgeLabel(m.role)}
                            {m.user_id === activeOrg.owner_id ? ' · Owner' : ''}
                            {m.id === profile?.id ? ' · You' : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {patientMembers.length > 0 && (
                  <div className="member-block">
                    <h3 className="member-heading">
                      Linked learners ({patientMembers.length})
                    </h3>
                    <ul className="member-list">
                      {patientMembers.map((m) => (
                        <li key={m.id}>
                          <strong>{m.name}</strong>
                          <span className="muted">Learner profile</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      ) : null}

      <form className="card" style={{ marginBottom: '1rem' }} onSubmit={(e) => void handleCreate(e)}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>
          {hasOrgs ? 'Create another organization' : 'Create organization'}
        </h2>
        <p className="muted">
          Clinics and schools use the same Organization. You can join several at once. Give each
          staff person their own login. The creator becomes the owner.
        </p>
        <div className="field">
          <label htmlFor="org-name">Organization name</label>
          <input
            id="org-name"
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
            placeholder="Organization name"
          />
        </div>
        <button className="btn" type="submit" disabled={!clinicName.trim() || creating}>
          {creating ? 'Creating…' : 'Create'}
        </button>
      </form>

      <form className="card" style={{ marginBottom: '1rem' }} onSubmit={(e) => void handleJoin(e)}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>
          {hasOrgs ? 'Join another organization' : 'Join organization'}
        </h2>
        <p className="muted">
          Have an invite code? Enter it below
          {profile?.role === 'parent'
            ? ' — joining does not auto-add your children.'
            : '.'}
        </p>
        <div className="field">
          <label htmlFor="join-code">Invite code</label>
          <input
            id="join-code"
            value={joiningCode}
            onChange={(e) => setJoiningCode(e.target.value)}
            placeholder="6-character code"
            maxLength={6}
            style={{ textTransform: 'uppercase' }}
          />
        </div>
        <button className="btn" type="submit" disabled={!joiningCode.trim() || joining}>
          {joining ? 'Joining…' : 'Join'}
        </button>
      </form>

      <button className="btn secondary" type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  )
}
