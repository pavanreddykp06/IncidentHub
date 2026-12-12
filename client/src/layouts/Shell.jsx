import { useEffect, useRef, useState } from 'react'
import { ClipboardList, LayoutDashboard, LogOut, Menu, Users, X } from 'lucide-react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../auth/use-auth'
import { changeSession } from '../auth/session'
import { LoadingPanel } from '../ui/Data'
import { Avatar, Brand } from '../ui/Common'

export function WorkspaceMenu({ children }) {
  const drawer = useRef(null)
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    function closeDesktopDrawer(event) {
      if (event.matches && drawer.current?.open) {
        drawer.current.close()
        document.getElementById('main-content')?.focus({ preventScroll: true })
      }
    }
    desktop.addEventListener('change', closeDesktopDrawer)
    return () => desktop.removeEventListener('change', closeDesktopDrawer)
  }, [])

  return <>
    <button className="icon-button menu-toggle" aria-label="Open navigation" aria-haspopup="dialog" aria-controls="workspace-nav" onClick={() => drawer.current.showModal()}><Menu aria-hidden="true" /></button>
    <dialog ref={drawer} id="workspace-nav" className="drawer" aria-label="Workspace navigation">
      <div className="drawer-header"><Brand /><button autoFocus className="icon-button" onClick={() => drawer.current.close()} aria-label="Close navigation"><X aria-hidden="true" /></button></div>
      <nav aria-label="Workspace" onClick={(event) => { if (event.target.closest('a')) drawer.current.close() }}>{children}</nav>
    </dialog>
  </>
}

export function Shell() {
  const { status, profile } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const previousPath = useRef(location.pathname)

  useEffect(() => {
    if (previousPath.current !== location.pathname) {
      document.getElementById('main-content')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
    previousPath.current = location.pathname
  }, [location.pathname])

  if (status === 'loading' || leaving) return <main className="page-message"><LoadingPanel label={leaving ? 'Signing out…' : 'Checking your session…'} /></main>
  if (!profile) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />

  const area = location.pathname.startsWith('/app/incidents') ? 'Incidents' : location.pathname.startsWith('/app/users') ? 'Users' : 'Dashboard'
  const links = <div className="nav-groups">
    <div className="nav-group">
      <p aria-hidden="true">Operations</p>
      <NavLink to="/app" end aria-label="Dashboard" title="Dashboard"><LayoutDashboard size={20} aria-hidden="true" /><span>Dashboard</span></NavLink>
      <NavLink to="/app/incidents" aria-label="Incidents" title="Incidents"><ClipboardList size={20} aria-hidden="true" /><span>Incidents</span></NavLink>
    </div>
    {profile.role === 'Admin' && <div className="nav-group">
      <p aria-hidden="true">Administration</p>
      <NavLink to="/app/users" aria-label="Users" title="Users"><Users size={20} aria-hidden="true" /><span>Users</span></NavLink>
    </div>}
  </div>

  async function logout() {
    setLeaving(true)
    try {
      await changeSession('logout')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLeaving(false)
      navigate('/login', { replace: true })
    }
  }

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar"><Brand /><nav aria-label="Workspace">{links}</nav></aside>
    <div className="workspace-body">
      <header className="app-header">
        <WorkspaceMenu>{links}</WorkspaceMenu>
        <nav className="workspace-location" aria-label="Workspace location"><NavLink to="/app" end>Workspace</NavLink><span>{area}</span></nav>
        <div className="account"><Avatar name={profile.name} /><div><strong>{profile.name}</strong><small>{profile.role}</small></div></div>
        <button className="button secondary sign-out" aria-label="Sign out" onClick={logout}><LogOut size={17} aria-hidden="true" /> <span>Sign out</span></button>
      </header>
      <main tabIndex={-1} id="main-content" className="workspace-main"><Outlet /></main>
    </div>
  </div>
}
