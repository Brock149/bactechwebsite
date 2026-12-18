import { useMemo, useState, type FormEvent } from 'react'
import { useAuthStore, type AdminRole } from '../stores/authStore'

export function SetupProfilePage() {
  const { user, createAdminProfile, signOut, getPendingRole, getPendingName } = useAuthStore()
  const pendingRole = useMemo(() => getPendingRole(), [user, getPendingRole])
  const pendingName = useMemo(() => getPendingName(), [user, getPendingName])
  const roleLocked = pendingRole !== null

  const [name, setName] = useState(pendingName ?? '')
  const [role, setRole] = useState<AdminRole>(pendingRole ?? 'parent')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter your name.')
      return
    }
    setSaving(true)
    setError(null)
    const chosenRole = pendingRole ?? role
    const result = await createAdminProfile(name.trim(), chosenRole)
    setSaving(false)
    if (result.error) setError(result.error)
  }

  return (
    <div className="centered">
      <form className="auth-card" onSubmit={onSubmit}>
        <div className="auth-header">
          <div className="logo-box">
            DTT
            <small>ADMIN</small>
          </div>
          <h1>One more step</h1>
          <p>
            You&apos;re signed in as {user?.email}.
            {roleLocked
              ? ' Confirm your name to finish setting up your admin profile.'
              : ' Tell us who you are to set up your admin profile.'}
          </p>
        </div>

        {roleLocked ? (
          <div className="field">
            <label>Account type</label>
            <p style={{ margin: 0 }}>
              <strong>
                {pendingRole === 'therapist' ? 'Therapist / BCBA (ABA)' : 'Parent / Guardian'}
              </strong>
            </p>
            <p className="muted" style={{ margin: '0.35rem 0 0', fontSize: '0.9rem' }}>
              Chosen when you created this account — we won&apos;t ask again.
            </p>
          </div>
        ) : (
          <div className="field">
            <label>I am a…</label>
            <div className="role-grid">
              {(
                [
                  ['parent', 'Parent / Guardian', 'Manage your kids at home'],
                  ['therapist', 'Therapist / BCBA', 'Manage clients at a clinic or school'],
                ] as const
              ).map(([value, title, desc]) => (
                <button
                  key={value}
                  type="button"
                  className={`role-chip ${role === value ? 'on' : ''}`}
                  onClick={() => setRole(value)}
                >
                  <strong>{title}</strong>
                  <div className="muted">{desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              (pendingRole ?? role) === 'parent' ? 'e.g. Sarah Johnson' : 'e.g. Dr. Maria Torres'
            }
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <button className="btn full" type="submit" disabled={saving || !name.trim()}>
          {saving ? 'Saving…' : 'Set Up My Account'}
        </button>

        <button className="btn ghost full" type="button" onClick={() => void signOut()}>
          Sign out and use a different account
        </button>
      </form>
    </div>
  )
}
