import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../stores/authStore'

type Path = 'choose' | 'owner' | 'employee'

export function SetupOrganizationPage() {
  const { profile, user, fetchProfile, refreshOrgGate, signOut } = useAuthStore()
  const [path, setPath] = useState<Path>('choose')
  const [orgName, setOrgName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const afterOrgReady = async () => {
    if (user) await fetchProfile(user.id)
    else await refreshOrgGate()
  }

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!orgName.trim() || !profile?.id || !user) return
    setSaving(true)
    setError(null)
    const { data, error: createError } = await supabase.rpc('create_clinic', {
      p_name: orgName.trim(),
    })
    if (createError || !data) {
      setError(createError?.message ?? 'Could not create organization.')
      setSaving(false)
      return
    }
    await supabase.from('profiles').update({ clinic_id: data.id }).eq('id', profile.id)
    await afterOrgReady()
    setSaving(false)
  }

  const onJoin = async (e: FormEvent) => {
    e.preventDefault()
    if (!inviteCode.trim() || !profile?.id) return
    setSaving(true)
    setError(null)
    const { data: foundClinic, error: joinError } = await supabase.rpc('join_clinic', {
      p_code: inviteCode.trim().toUpperCase(),
      p_profile_id: profile.id,
    })
    if (joinError || !foundClinic) {
      setError(joinError?.message ?? 'No organization found with that code.')
      setSaving(false)
      return
    }
    await afterOrgReady()
    setSaving(false)
  }

  return (
    <div className="centered">
      <div className="auth-card" style={{ width: 'min(480px, 100%)' }}>
        <div className="auth-header">
          <div className="logo-box">
            DTT
            <small>ADMIN</small>
          </div>
          <h1>Your workplace</h1>
          <p>
            Therapists need an organization before adding clients. Are you the owner of this
            clinic or school, or an employee joining with a code?
          </p>
        </div>

        {path === 'choose' && (
          <div className="role-grid">
            <button type="button" className="role-chip" onClick={() => setPath('owner')}>
              <strong>I own this place</strong>
              <div className="muted">Create a new organization and get an invite code for staff</div>
            </button>
            <button type="button" className="role-chip" onClick={() => setPath('employee')}>
              <strong>I work here</strong>
              <div className="muted">Enter the invite code from your clinic or school</div>
            </button>
          </div>
        )}

        {path === 'owner' && (
          <form onSubmit={onCreate}>
            <button
              type="button"
              className="btn ghost"
              style={{ marginBottom: '0.75rem' }}
              onClick={() => {
                setPath('choose')
                setError(null)
              }}
            >
              ← Back
            </button>
            <div className="field">
              <label htmlFor="setup-org-name">Organization name</label>
              <input
                id="setup-org-name"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Sunshine ABA Clinic"
                autoFocus
              />
            </div>
            {error && <p className="error-text">{error}</p>}
            <button className="btn full" type="submit" disabled={saving || !orgName.trim()}>
              {saving ? 'Creating…' : 'Create organization'}
            </button>
          </form>
        )}

        {path === 'employee' && (
          <form onSubmit={onJoin}>
            <button
              type="button"
              className="btn ghost"
              style={{ marginBottom: '0.75rem' }}
              onClick={() => {
                setPath('choose')
                setError(null)
              }}
            >
              ← Back
            </button>
            <div className="field">
              <label htmlFor="setup-invite">Invite code</label>
              <input
                id="setup-invite"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="6-character code"
                autoCapitalize="characters"
                autoFocus
              />
            </div>
            {error && <p className="error-text">{error}</p>}
            <button className="btn full" type="submit" disabled={saving || !inviteCode.trim()}>
              {saving ? 'Joining…' : 'Join organization'}
            </button>
          </form>
        )}

        <button className="btn ghost full" type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  )
}
