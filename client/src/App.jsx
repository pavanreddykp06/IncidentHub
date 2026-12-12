import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthPages } from './pages/AuthPages'
import { Incidents, NewIncident } from './pages/Incidents'
import { IncidentDetail } from './pages/IncidentDetail'
import { GuestReport, GuestTrack } from './pages/GuestPortal'
import { AdminUsers } from './pages/AdminUsers'
import { Shell } from './layouts/Shell'
import { PublicLayout } from './layouts/PublicLayout'
import { Landing } from './pages/Landing'
import { PageMessage } from './ui/Common'
import { LoadingPanel } from './ui/Data'

const Dashboard = lazy(() => import('./pages/Dashboard'))

export default function App() {
  return <BrowserRouter>
    <Toaster position="top-right" toastOptions={{ className: 'app-toast' }} />
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/guest/report" element={<GuestReport />} />
        <Route path="/guest/track" element={<GuestTrack />} />
      </Route>
      <Route element={<PublicLayout compact />}>
        <Route path="/login" element={<AuthPages mode="login" />} />
        <Route path="/register" element={<AuthPages mode="register" />} />
        <Route path="/recover/*" element={<AuthPages mode="recover" />} />
      </Route>
      <Route path="/unauthorized" element={<PageMessage title="Access denied" message="Your account cannot open this page." to="/app" label="Back to workspace" />} />
      <Route path="/app" element={<Shell />}>
        <Route index element={<Suspense fallback={<LoadingPanel label="Loading dashboard…" />}><Dashboard /></Suspense>} />
        <Route path="incidents" element={<Incidents />} />
        <Route path="incidents/new" element={<NewIncident />} />
        <Route path="incidents/:reference" element={<IncidentDetail />} />
        <Route path="users" element={<AdminUsers />} />
      </Route>
      <Route path="*" element={<PageMessage title="Page not found" message="This address does not match an IncidentHub page." to="/" label="Return home" />} />
    </Routes>
  </BrowserRouter>
}
