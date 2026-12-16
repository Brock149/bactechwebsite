import { useState, type FormEvent } from 'react'
import { useAuthStore } from '../stores/authStore'

type Role = 'therapist' | 'parent'

export function SetupProfilePage() {
  const { user, createAdminProfile, signOut } = useAuthStore()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('parent')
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
    const result = await createAdminProfile(name.trim(), role)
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
            You&apos;re signed in as {user?.email}. Tell us who you are to set up your admin
            profile.
          </p>
        </div>

        <div className="field">
          <label>I am a…</label>
          <div className="role-grid">
            {(
              [
                ['parent', 'Parent / Guardian', 'Manage your children at home'],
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

        <div className="field">
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={role === 'parent' ? 'e.g. Sarah Johnson' : 'e.g. Dr. Maria Torres'}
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
