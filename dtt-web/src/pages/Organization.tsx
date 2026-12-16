import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAdminStore } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

export function OrganizationPage() {
  const { profile, fetchProfile, user, signOut } = useAuthStore()
  const { clinic, fetchClinic } = useAdminStore()
  const [clinicName, setClinicName] = useState('')
  const [joiningCode, setJoiningCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (profile?.clinic_id) void fetchClinic(profile.clinic_id)
  }, [profile?.clinic_id, fetchClinic])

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
    setMessage('Organization created.')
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

  const handleLeave = async () => {
    if (!profile?.id) return
    if (!window.confirm('Leave organization? You will lose access to shared datasets and client data.')) {
      return
    }
    await supabase.from('profiles').update({ clinic_id: null }).eq('id', profile.id)
    if (user) await fetchProfile(user.id)
    setMessage('Left organization.')
  }

  return (
    <div>
      <h1 className="page-title">Organization</h1>
      <p className="page-hint">Your account and clinic settings.</p>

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
          <span className="badge">
            {profile?.role === 'therapist' ? 'Therapist / BCBA' : 'Parent / Guardian'}
          </span>
        </p>
        <p>
          <span className="muted">Email</span>
          <br />
          <strong>{user?.email ?? '—'}</strong>
        </p>
      </div>

      {clinic ? (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Organization</h2>
          <p>
            <span className="muted">Name</span>
            <br />
            <strong>{clinic.name}</strong>
          </p>
          <p>
            <span className="muted">Invite code</span>
            <br />
            <strong style={{ letterSpacing: '0.08em' }}>{clinic.code}</strong>
          </p>
          <p className="muted">
            Share this code with parents or colleagues so they can join and you can see shared
            client data.
          </p>
          <button className="btn danger" type="button" onClick={() => void handleLeave()}>
            Leave Organization
          </button>
        </div>
      ) : (
        <>
          <form className="card" style={{ marginBottom: '1rem' }} onSubmit={handleCreate}>
            <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Create organization</h2>
            <p className="muted">
              Clinics and schools can create an org to share datasets and view client data across
              handlers.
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
