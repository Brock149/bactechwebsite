import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

type Role = 'therapist' | 'parent'

export function RegisterPage() {
  const signUp = useAuthStore((s) => s.signUp)
  const loading = useAuthStore((s) => s.loading)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('therapist')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in all fields.')
      return
    }
    setError(null)
    const result = await signUp(email.trim().toLowerCase(), password, name.trim(), role)
    if (result.error) setError(result.error)
    else setDone(true)
  }

  if (done) {
    return (
      <div className="centered">
        <div className="auth-card">
          <h1>Check your email</h1>
          <p className="muted">
            If your project requires email confirmation, confirm the link then{' '}
            <Link to="/auth/login">sign in</Link>. Otherwise you can continue once the session is
            ready.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="centered">
      <form className="auth-card" onSubmit={onSubmit}>
        <div className="auth-header">
          <div className="logo-box">
            DTT
            <small>ADMIN</small>
          </div>
          <h1>Create account</h1>
          <p>Therapist or parent admin access</p>
        </div>

        <div className="field">
          <label>I am a…</label>
          <div className="role-grid">
            {(
              [
                ['therapist', 'Therapist / BCBA (ABA)', 'Manage clients at a clinic or school'],
                ['parent', 'Parent / Guardian', 'Manage children at home'],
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
          <label htmlFor="name">Name</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <button className="btn full" type="submit" disabled={loading}>
          {loading ? 'Creating…' : 'Create account'}
        </button>

        <p className="muted" style={{ textAlign: 'center', marginTop: '1rem' }}>
          Already have an account? <Link to="/auth/login">Sign in</Link>
        </p>
      </form>
    </div>
  )
}
