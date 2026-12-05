import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './components/AppLayout'
import { FullScreenSpinner } from './components/ui'
import Login from './pages/Login'
import ResetPassword from './pages/ResetPassword'
import AdminDashboard from './pages/AdminDashboard'
import BranchDashboard from './pages/BranchDashboard'
import DailyReportForm from './pages/DailyReportForm'
import ReportsPage from './pages/ReportsPage'
import ReportDetailPage from './pages/ReportDetailPage'
import MonthlySummary from './pages/MonthlySummary'
import Analytics from './pages/Analytics'
import BranchesPage from './pages/BranchesPage'
import UsersPage from './pages/UsersPage'
import AuditPage from './pages/AuditPage'
import SettingsPage from './pages/SettingsPage'
import KitchenStockPage from './pages/KitchenStockPage'

function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (!user) return <Navigate to="/login" replace />
  return <AppLayout />
}

function AdminOnly() {
  const { user } = useAuth()
  return user?.role === 'ADMIN' ? <Outlet /> : <Navigate to="/" replace />
}

function BranchOnly() {
  const { user } = useAuth()
  return user?.role === 'BRANCH' ? <Outlet /> : <Navigate to="/" replace />
}

function Home() {
  const { user } = useAuth()
  return user?.role === 'ADMIN' ? <AdminDashboard /> : <BranchDashboard />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<Protected />}>
            <Route path="/" element={<Home />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/reports/:id" element={<ReportDetailPage />} />
            <Route path="/summary" element={<MonthlySummary />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/kitchen-stock" element={<KitchenStockPage />} />
            <Route element={<AdminOnly />}>
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/branches" element={<BranchesPage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/audit" element={<AuditPage />} />
            </Route>
            <Route element={<BranchOnly />}>
              <Route path="/daily-report" element={<DailyReportForm />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
