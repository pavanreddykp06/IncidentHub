import { Activity, ArrowRight, ChartNoAxesCombined, Check, ClipboardList, FilePlus2, Fingerprint, Gauge, Layers3, LayoutDashboard, ListChecks, MessageSquare, Search, ShieldCheck, SlidersHorizontal, UserRound, Users, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/use-auth'
import { Badge } from '../ui/Data'
import { statuses } from '../ui/data-utils'

const capabilities = [
  [ClipboardList, 'Incident management', 'Capture the issue, keep its reference, and find it again by title, category, or status.'],
  [Users, 'Engineer assignment', 'Give an active engineer ownership of the investigation and reassign it as work changes.'],
  [SlidersHorizontal, 'Status and severity', 'Distinguish urgent incidents from routine reports and follow each change in status.'],
  [ChartNoAxesCombined, 'Workspace analytics', 'See incident volume over 30 days, with breakdowns by status, severity, and category.'],
  [MessageSquare, 'Comments and activity', 'Keep the team’s conversation alongside a history of changes to the incident.'],
  [ShieldCheck, 'Role-based access', 'Work within your team role or submit and track an individual report through the guest portal.'],
]
const steps = ['Record the issue.', 'Examine the symptoms.', 'Work on a fix.', 'Record the resolution.', 'Complete the incident.']
const roles = [
  [UserRound, 'Reporter', 'Submit an incident, follow its progress, and add context through comments.'],
  [Wrench, 'Engineer', 'Investigate assigned incidents, coordinate fixes, and advance their status.'],
  [ShieldCheck, 'Admin', 'Prioritize incidents, assign engineers, and manage account access.'],
]
const samples = [['VPN connection interrupted', 'Investigating'], ['Email delivery delayed', 'Open'], ['Report export unavailable', 'Resolved']]
const distribution = [['Open', 8], ['Investigating', 4], ['In Progress', 6], ['Resolved', 4], ['Closed', 2]]

function WorkspacePreview() {
  return <figure className="workspace-preview">
    <figcaption><span><Layers3 size={16} /> Workspace preview</span><strong>Sample data</strong></figcaption>
    <div className="mini-shell">
      <div className="mini-rail" aria-hidden="true"><Activity /><LayoutDashboard /><ClipboardList /><Users /></div>
      <div className="mini-main"><strong className="mini-title">Incident overview</strong>
        <div className="mini-metrics">{[['Total incidents', 24], ['Open', 8], ['Critical', 2]].map(([label, n]) => <div key={label}><span>{label}</span><b>{n}</b></div>)}</div>
        <div className="mini-charts"><div><strong>Incident volume</strong><small>Last 30 days</small>
          <svg viewBox="0 0 220 57" preserveAspectRatio="none" role="img" aria-label="Illustrative incident volume over 30 days">
            <path d="M0 15H220 M0 32H220 M0 50H220" fill="none" stroke="#dce5f3" strokeDasharray="3 3" />
            <path d="M0 44 16 40 30 43 45 29 60 35 75 23 90 33 108 21 124 24 140 12 156 21 172 14 189 18 204 8 220 14V57H0Z" fill="#e5efff" />
            <path d="M0 44 16 40 30 43 45 29 60 35 75 23 90 33 108 21 124 24 140 12 156 21 172 14 189 18 204 8 220 14" fill="none" stroke="#2563eb" strokeWidth="2.5" />
          </svg></div><div><strong>Status mix</strong><div className="mini-mix" role="img" aria-label={distribution.map(([label,n]) => label + ' ' + n).join(', ')}>{distribution.map(([label,n]) => <i key={label} style={{flex:n}} />)}</div><small>Open 8 · In progress 6</small></div></div>
        <strong className="mini-recent">Recent incidents</strong>
        <ul>{samples.map(([title,status]) => <li key={title}><span>{title}</span><Badge value={status} /></li>)}</ul>
      </div>
    </div>
  </figure>
}

export function Landing() {
  const { status } = useAuth()
  const account = status === 'signed-in' ? ['/app', 'Open workspace'] : ['/register', 'Create account']
  const accountLink = <Link className="button" to={account[0]}>{account[1]} <ArrowRight size={17} /></Link>
  return <main className="landing" id="public-content" tabIndex={-1}>
    <div className="hero-band"><section className="site-container hero" aria-labelledby="landing-title">
      <div className="hero-copy"><span className="product-label"><Activity size={16} /> IT incident management</span>
        <h1 id="landing-title">Resolve incidents with <em>clarity and confidence.</em></h1>
        <p>Report, assign, track and resolve operational incidents in one secure, role-based workspace.</p>
        <div className="actions">{accountLink}<Link className="button secondary" to="/guest/report">Report as a guest</Link></div>
        <ul className="hero-points"><li><ShieldCheck /> Role-based access</li><li><ListChecks /> Activity history</li></ul>
      </div><WorkspacePreview />
    </section></div>
    <section className="site-container site-section" id="features" tabIndex={-1}><div className="section-intro"><span className="eyebrow">Features</span><h2>One place for the entire response.</h2></div>
      <div className="capability-grid">{capabilities.map(([Icon,title,description]) => <article className="capability" key={title}><span className="feature-icon"><Icon /></span><h3>{title}</h3><p>{description}</p></article>)}</div>
    </section>
    <div className="lifecycle-band"><section className="site-container site-section" id="how-it-works" tabIndex={-1}>
      <div className="section-intro"><span className="eyebrow">How it works</span><h2>From first report to closure.</h2><p>Admins can assign an engineer to take ownership as the incident moves through these five statuses.</p></div>
      <ol className="lifecycle">{statuses.map((s,i) => <li key={s}><span aria-hidden="true">{i === 4 ? <Check size={16} /> : i+1}</span><h3>{s}</h3><p>{steps[i]}</p></li>)}</ol>
    </section></div>
    <section className="site-container site-section roles-layout" id="user-roles" tabIndex={-1}>
      <div className="section-intro"><span className="eyebrow">User roles</span><h2>Clear ownership at every step.</h2><p>New accounts start with Reporter access. Admins manage the roles within the workspace.</p></div>
      <div className="role-list">{roles.map(([Icon,title,description]) => <article key={title}><span className="feature-icon"><Icon /></span><div><h3>{title}</h3><p>{description}</p></div></article>)}</div>
    </section>
    <div className="portal-band"><section className="site-container site-section" id="guest-portal" tabIndex={-1}>
      <div className="section-intro"><span className="eyebrow"><Fingerprint size={17} /> Guest portal</span><h2>Get help without an account.</h2></div>
      <div className="portal-paths"><Link to="/guest/report"><FilePlus2 /><div><h3>Report an incident</h3><p>Tell the team what happened and get a private submission receipt.</p></div><ArrowRight /></Link>
        <Link to="/guest/track"><Search /><div><h3>Track a report</h3><p>Check its latest status with the reference and private token from your receipt.</p></div><ArrowRight /></Link></div>
    </section></div>
    <section className="site-container landing-cta"><div><span className="eyebrow"><Gauge size={16} /> Your workspace</span><h2>Bring your next incident into focus.</h2></div>{accountLink}</section>
  </main>
}
