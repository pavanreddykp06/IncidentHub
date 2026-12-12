import { Check, ClipboardList, FilePenLine, Fingerprint, KeyRound, LockKeyhole, Mail, MessageSquare, Route, ShieldCheck, UserRound, Wrench } from 'lucide-react'

const stories = {
  login: {
    title: 'Pick up the response where you left off.',
    copy: 'Review incidents, ownership, and team updates in your workspace.',
    nodes: [[ClipboardList, 'Report'], [Wrench, 'Investigate'], [Check, 'Resolve']],
    icon: Route,
  },
  register: {
    title: 'Follow your report from the start.',
    copy: 'Your Reporter account keeps your incident details, comments, and progress together.',
    nodes: [[UserRound, 'Your account'], [FilePenLine, 'Incident'], [MessageSquare, 'Updates']],
    icon: ClipboardList,
  },
  recover: {
    title: 'A secure path back to your workspace.',
    copy: 'Verify access to your email before choosing a new password.',
    nodes: [[Mail, 'Email'], [Fingerprint, 'Verify'], [KeyRound, 'Reset']],
    icon: LockKeyhole,
  },
}

export function AuthLayout({ mode, title, description, children }) {
  const story = stories[mode]
  const Icon = story.icon
  return <main className="auth-layout" id="public-content" tabIndex={-1}>
    <div className="auth-card">
      <aside className="auth-story">
        <div className="story-figure" aria-hidden="true"><span className="story-center"><Icon /></span>
          <div className="story-path">{story.nodes.map(([NodeIcon,label]) => <div key={label}><span><NodeIcon /></span><small>{label}</small></div>)}</div>
        </div>
        <div><span className="story-label"><ShieldCheck size={16} /> {mode === 'recover' ? 'Account recovery' : 'Incident workspace'}</span>
          <h2>{story.title}</h2><p>{story.copy}</p></div>
      </aside>
      <section className="auth-form-panel" aria-labelledby="auth-form-title"><div className="auth-form-content stack">
        <header><h1 id="auth-form-title">{title}</h1><p>{description}</p></header>{children}
      </div></section>
    </div>
  </main>
}
