import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { supabaseConfigured } from '../lib/supabase'
import { useAuthStore } from '../stores/authStore'

export function AuthGuard() {
  const location = useLocation()
  const { initialized, session, profile, needsOrgSetup, initialize } = useAuthStore()

  useEffect(() => {
    void initialize()
  }, [initialize])

  if (!supabaseConfigured) {
    return (
      <div className="centered">
        <div className="auth-card">
          <h1>Supabase not configured</h1>
          <p className="muted">
            Add the same project URL and anon key the mobile DTT Admin uses. Copy them into{' '}
            <code>dtt-web/.env</code> as <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code>, then rebuild. On Vercel, set those same names under
            Project → Settings → Environment Variables.
          </p>
          <p className="muted">
            See <code>dtt-web/.env.example</code> and <code>dtt-web/README.md</code>.
          </p>
        </div>
      </div>
    )
  }

  if (!initialized) {
    return (
      <div className="centered">
        <p className="muted">Loading DTT Admin…</p>
      </div>
    )
  }

  const path = location.pathname
  const inAuth = path.startsWith('/auth')
  const inSetup = path.startsWith('/setup-profile')
  const inOrgSetup = path.startsWith('/setup-organization')

  if (!session) {
    if (!inAuth) return <Navigate to="/auth/login" replace />
    return <Outlet />
  }

  if (!profile) {
    if (!inSetup) return <Navigate to="/setup-profile" replace />
    return <Outlet />
  }

  // Therapists must create or join an org before Clients / Add first client.
  if (needsOrgSetup) {
    if (!inOrgSetup) return <Navigate to="/setup-organization" replace />
    return <Outlet />
  }

  if (inAuth || inSetup || inOrgSetup) {
    return <Navigate to="/clients" replace />
  }

  return <Outlet />
}
