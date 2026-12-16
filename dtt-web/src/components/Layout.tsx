import { NavLink, Outlet } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

const tabs = [
  { to: '/clients', label: 'Clients' },
  { to: '/reports', label: 'Reports' },
  { to: '/datasets', label: 'Datasets' },
  { to: '/organization', label: 'Org' },
]

export function Layout() {
  const profile = useAuthStore((s) => s.profile)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">DTT</div>
          <div>
            <div className="brand-title">DTT Admin</div>
            <div className="brand-sub">{profile?.name ?? 'Clinic admin'}</div>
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
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
