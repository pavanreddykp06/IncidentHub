import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '../ui/Common'
import { useAuth } from '../auth/use-auth'

const sections = [
  ['Features', 'features'], ['How it works', 'how-it-works'],
  ['User roles', 'user-roles'], ['Guest portal', 'guest-portal'],
]

function PublicHeader({ signedIn, compact }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef(null)
  const { hash, pathname } = useLocation()
  return <header className="public-header" onKeyDown={event => {
    if (open && event.key === 'Escape') {
      setOpen(false)
      toggle.current?.focus()
    }
  }}>
    <a className="skip-link" href="#public-content">Skip to content</a>
    <div className="site-container public-header-inner">
      <Brand />
      {compact ? <Link className="auth-home-link" to="/">Back to home <ArrowUpRight size={16} /></Link> : <>
        <button ref={toggle} className="icon-button public-menu-toggle" type="button" aria-expanded={open} aria-controls="public-nav" aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="public-nav" className="public-nav" aria-label="Main navigation" data-open={open}>
          {sections.map(([label, id]) => <Link key={id} to={'/#' + id} aria-current={pathname === '/' && hash === '#' + id ? 'location' : undefined} onClick={() => setOpen(false)}>{label}</Link>)}
          <div className="nav-account">{!signedIn && <Link to="/login">Sign in</Link>}
            <Link className="button" to={signedIn ? '/app' : '/register'}>{signedIn ? 'Open workspace' : 'Create account'}</Link>
          </div>
        </nav>
      </>}
    </div>
  </header>
}

function Footer({ signedIn }) {
  const groups = [
    ['Product', sections.slice(0, 3).map(([label, id]) => [label, '/#' + id])],
    ['Guest portal', [['Report an incident', '/guest/report'], ['Track a report', '/guest/track']]],
    ['Account', signedIn ? [['Open workspace', '/app']] : [['Sign in', '/login'], ['Create account', '/register'], ['Recover access', '/recover']]],
  ]
  return <footer className="public-footer"><div className="site-container">
    <div className="footer-columns">
      <div><Brand /><p>A shared workspace for reporting IT incidents and coordinating their resolution.</p></div>
      {groups.map(([group, links]) => <nav key={group} aria-label={group + ' footer links'}><strong>{group}</strong>{links.map(([label, to]) => <Link key={to} to={to}>{label}</Link>)}</nav>)}
    </div>
    <small>© {new Date().getFullYear()} IncidentHub</small>
  </div></footer>
}

export function PublicLayout({ compact = false }) {
  const { pathname, hash, key } = useLocation()
  const { status } = useAuth()
  const previousKey = useRef(key)
  useEffect(() => {
    const navigated = previousKey.current !== key
    previousKey.current = key
    if (pathname === '/' && sections.some(([, id]) => hash === '#' + id)) {
      const section = document.getElementById(hash.slice(1))
      section?.focus({ preventScroll: true })
      section?.scrollIntoView()
    } else if (navigated && !hash) {
      document.getElementById('public-content')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [pathname, hash, key])
  return <div className={'public-site' + (compact ? ' account-site' : '')}>
    <PublicHeader key={key} signedIn={status === 'signed-in'} compact={compact} />
    <Outlet />
    {!compact && <Footer signedIn={status === 'signed-in'} />}
  </div>
}
