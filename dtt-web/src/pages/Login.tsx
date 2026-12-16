import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

export function LoginPage() {
  const signIn = useAuthStore((s) => s.signIn)
  const loading = useAuthStore((s) => s.loading)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }
    setError(null)
    const result = await signIn(email.trim().toLowerCase(), password)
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
          <h1>Welcome back</h1>
          <p>Sign in to manage your clients</p>
        </div>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <button className="btn full" type="submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign In'}
        </button>

        <p className="muted" style={{ textAlign: 'center', marginTop: '1rem' }}>
          New to DTT Admin? <Link to="/auth/register">Create an account</Link>
        </p>
      </form>
    </div>
  )
}
