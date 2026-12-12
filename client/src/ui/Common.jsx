import { Activity, CircleAlert, Eye, EyeOff, FileQuestion, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

export function Brand() {
  return <Link className="brand" to="/"><span className="brand-icon"><Activity size={21} aria-hidden="true" /></span><span>Incident<b>Hub</b></span></Link>
}

export function PageMessage({ title, message, to, label }) {
  const Icon = title === 'Access denied' ? ShieldAlert : FileQuestion
  return <main className="panel page-message"><span className="feature-icon"><Icon size={22} aria-hidden="true" /></span><h1>{title}</h1><p>{message}</p>{to && <Link className="button" to={to}>{label}</Link>}</main>
}

export function ErrorNotice({ error }) {
  return error && <p className="error" role="alert"><CircleAlert size={18} aria-hidden="true" /><span>{error.message}</span></p>
}

export function Avatar({ name }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase()
  return <span className="avatar" aria-hidden="true">{initials}</span>
}

export function Field({ label, children, icon, action, ...props }) {
  return <div className="field">
    <label className="field">
      <span>{label}{(props.required || children?.props?.required) && <span className="required-mark" aria-hidden="true"> *</span>}</span>
      {children ?? (icon || action ? <span className="field-input" data-icon={Boolean(icon)} data-action={Boolean(action)}>
        {icon}<input {...props} />
      </span> : <input {...props} />)}
    </label>
    {action}
  </div>
}

export function SecretField({ label, ...props }) {
  const [visible, setVisible] = useState(false)
  const action = <button type="button" className="icon-button field-action" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} onClick={() => setVisible(!visible)}>
    {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
  </button>
  return <Field {...props} label={label} type={visible ? 'text' : 'password'} action={action} />
}
