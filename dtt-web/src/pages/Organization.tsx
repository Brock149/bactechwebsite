import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { orgShareHint, roleBadgeLabel } from '../lib/roleLabels'
import { supabase } from '../lib/supabase'
import { useAdminStore } from '../stores/adminStore'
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
  const { clinic, fetchClinic } = useAdminStore()
  const [clinicName, setClinicName] = useState('')
  const [joiningCode, setJoiningCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [savingRename, setSavingRename] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [members, setMembers] = useState<OrgMember[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const isOwner = !!(clinic && user && clinic.owner_id === user.id)
  const ownerMember = members.find((m) => m.user_id === clinic?.owner_id)
  const ownerLabel = isOwner
    ? 'You (this account)'
    : (ownerMember?.name ?? 'Another account owns this org')

  const loadMembers = useCallback(async (clinicId: string) => {
    setLoadingMembers(true)
    const { data, error: membersError } = await supabase
      .from('profiles')
      .select('id, name, role, user_id')
      .eq('clinic_id', clinicId)
      .order('name')
    if (membersError) {
      setMembers([])
    } else {
      setMembers((data ?? []) as OrgMember[])
    }
    setLoadingMembers(false)
  }, [])

  useEffect(() => {
    if (profile?.clinic_id) void fetchClinic(profile.clinic_id)
  }, [profile?.clinic_id, fetchClinic])

  useEffect(() => {
    if (clinic?.id) {
      setRenameValue(clinic.name)
      void loadMembers(clinic.id)
    } else {
      setMembers([])
    }
  }, [clinic?.id, clinic?.name, loadMembers])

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
    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id)
    await fetchProfile(user.id)
    void fetchClinic(data.id)
    setClinicName('')
    setCreating(false)
    setMessage('Organization created. You are the owner.')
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
    void fetchClinic(foundClinic.id)
    setJoiningCode('')
    setJoining(false)
    setMessage(`Joined ${foundClinic.name}.`)
  }

  const handleRename = async (e: FormEvent) => {
    e.preventDefault()
    if (!clinic || !isOwner || !renameValue.trim()) return
    setSavingRename(true)
    setError(null)
    setMessage(null)
    const { error: updateError } = await supabase
      .from('clinics')
      .update({ name: renameValue.trim() })
      .eq('id', clinic.id)
    setSavingRename(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setRenaming(false)
    void fetchClinic(clinic.id)
    setMessage('Organization renamed.')
  }

  const handleRegenerateCode = async () => {
    if (!clinic || !isOwner) return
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
      .eq('id', clinic.id)
    setRegenerating(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    void fetchClinic(clinic.id)
    setMessage(`Invite code updated to ${nextCode}.`)
  }

  const handleLeave = async () => {
    if (!profile?.id) return
    if (isOwner) {
      if (
        !window.confirm(
          'You own this organization. Leaving removes you and the kids you manage from the org. Their play history stays on your account; the org loses access. Org ownership of the invite code stays on this account for now. Continue?',
        )
      ) {
        return
      }
    } else if (
      !window.confirm(
        'Leave this organization? Your child’s play history stays on your account. The organization loses access to kids you manage, and you lose access to shared photo sets.',
      )
    ) {
      return
    }
    const { leaveOrganization } = useAdminStore.getState()
    const { error: leaveError } = await leaveOrganization(profile.id)
    if (leaveError) {
      setError(leaveError)
      return
    }
    if (user) await fetchProfile(user.id)
    setMessage('Left organization. Play history stayed on your account.')
  }

  const adminMembers = members.filter((m) => m.role === 'therapist' || m.role === 'parent')
  const patientMembers = members.filter((m) => m.role === 'patient')

  return (
    <div>
      <h1 className="page-title">Organization</h1>
      <p className="page-hint">Your account, ownership, invite code, and members.</p>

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

      {clinic ? (
        <>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Organization</h2>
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
                      setRenameValue(clinic.name)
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
                <strong>{clinic.name}</strong>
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
              <strong className="invite-code">{clinic.code}</strong>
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
              <button className="btn danger" type="button" onClick={() => void handleLeave()}>
                Leave Organization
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
                            {m.user_id === clinic.owner_id ? ' · Owner' : ''}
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
      ) : (
        <>
          <form className="card" style={{ marginBottom: '1rem' }} onSubmit={handleCreate}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Create organization</h2>
            <p className="muted">
              Clinics and schools use the same Organization. You can only be in one at a time for
              now. Give each staff person their own login. The creator becomes the owner.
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

          <form className="card" style={{ marginBottom: '1rem' }} onSubmit={handleJoin}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Join organization</h2>
            <p className="muted">Have an invite code? Enter it below.</p>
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
        </>
      )}

      <button className="btn secondary" type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  )
}
