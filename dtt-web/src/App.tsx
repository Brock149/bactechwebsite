import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGuard } from './components/AuthGuard'
import { Layout } from './components/Layout'
import { ClientConfigurePage } from './pages/ClientConfigure'
import { ClientsPage } from './pages/Clients'
import { DatasetDetailPage, DatasetsPage } from './pages/Datasets'
import { LoginPage } from './pages/Login'
import { OrganizationPage } from './pages/Organization'
import { RegisterPage } from './pages/Register'
import { ReportsPage } from './pages/Reports'
import { SetupOrganizationPage } from './pages/SetupOrganization'
import { SetupProfilePage } from './pages/SetupProfile'

export default function App() {
  return (
    <BrowserRouter basename="/dtt">
      <Routes>
        <Route element={<AuthGuard />}>
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/register" element={<RegisterPage />} />
          <Route path="/setup-profile" element={<SetupProfilePage />} />
          <Route path="/setup-organization" element={<SetupOrganizationPage />} />
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/clients" replace />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/clients/:id" element={<ClientConfigurePage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/datasets" element={<DatasetsPage />} />
            <Route path="/datasets/:id" element={<DatasetDetailPage />} />
            <Route path="/organization" element={<OrganizationPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/clients" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
