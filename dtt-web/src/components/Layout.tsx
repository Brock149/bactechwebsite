import { NavLink, Outlet } from 'react-router-dom'
import { learnerPlural } from '../lib/roleLabels'
import { useAuthStore } from '../stores/authStore'

export function Layout() {
  const profile = useAuthStore((s) => s.profile)
  const learnersTab = learnerPlural(profile?.role)

  const tabs = [
    { to: '/clients', label: learnersTab },
    { to: '/reports', label: 'Reports' },
    { to: '/datasets', label: 'Datasets' },
    { to: '/organization', label: 'Org' },
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              DTT
            </div>
            <div className="brand-text">
              <div className="brand-title">DTT Admin</div>
              <div className="brand-sub">
                {profile?.name ??
                  (profile?.role === 'parent' ? 'Home admin' : 'Clinic admin')}
              </div>
            </div>
          </div>
          <nav className="nav-tabs" aria-label="Admin sections">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
