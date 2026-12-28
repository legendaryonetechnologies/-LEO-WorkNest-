import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { DashboardPage } from './pages/DashboardPage'
import { SpacesPage } from './pages/SpacesPage'
import { MembershipsPage } from './pages/MembershipsPage'
import { ReservationsPage } from './pages/ReservationsPage'
import { CheckInsPage } from './pages/CheckInsPage'
import { CommunityPage } from './pages/CommunityPage'
import { BillingPage } from './pages/BillingPage'
import { ReportsPage } from './pages/ReportsPage'
import { SettingsPage } from './pages/SettingsPage'

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/spaces" element={<SpacesPage />} />
          <Route path="/memberships" element={<MembershipsPage />} />
          <Route path="/reservations" element={<ReservationsPage />} />
          <Route path="/check-ins" element={<CheckInsPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  )
}
