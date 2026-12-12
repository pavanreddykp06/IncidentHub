import { useId, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Check, Circle, KeyRound, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { evaluateNewPassword, withinPasswordLimit } from '../../../shared/password-policy.mjs'
import toast from 'react-hot-toast'
import { authPost } from '../api/auth'
import { changeSession } from '../auth/session'
import { useAuth } from '../auth/use-auth'
import { AuthLayout } from '../layouts/AuthLayout'
import { ErrorNotice, Field, SecretField } from '../ui/Common'

const requirementLabels = {
  length: 'Minimum 8 characters',
  uppercase: 'At least one uppercase letter',
  lowercase: 'At least one lowercase letter',
  number: 'At least one number',
  special: 'At least one special character',
}

function checkPassword(password, isNew) {
  if (!withinPasswordLimit(password)) throw new Error('Your password is too long. Try a shorter password.')
  if (isNew && !evaluateNewPassword(password).valid) throw new Error('Meet all five password requirements to continue.')
}

function PasswordField({ label = 'Password', isNew = false }) {
  const hint = useId()
  const [password, setPassword] = useState('')
  const withinLimit = withinPasswordLimit(password)
  const requirements = isNew && evaluateNewPassword(password).requirements
  return <div className="password-field">
    <SecretField label={label} name="password" autoComplete={isNew ? 'new-password' : 'current-password'}
      icon={<LockKeyhole size={18} aria-hidden="true" />} aria-describedby={isNew || !withinLimit ? hint : undefined}
      placeholder={isNew ? 'Choose a password' : 'Enter your password'} aria-invalid={!withinLimit}
      value={password} onChange={event => setPassword(event.target.value)} required />
    {!isNew && <Link className="auth-text-link" to="/recover">Forgot password?</Link>}
    <div id={hint} aria-live="polite">
      {isNew && <ul className="password-checklist" aria-label="Password requirements">
        {Object.entries(requirementLabels).map(([key, text]) => {
          const met = requirements[key]
          const Icon = met ? Check : Circle
          return <li key={key} data-met={met}><Icon size={14} aria-hidden="true" />
            <span>{text}<span className="sr-only">{met ? ', met' : ', unmet'}</span></span></li>
        })}
      </ul>}
      {!withinLimit && <p className="password-hint" data-error="true">Your password is too long. Try a shorter password.</p>}
    </div>
  </div>
}

function EmailField() {
  return <Field label="Email address" name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" icon={<Mail size={18} aria-hidden="true" />} required />
}

function AccountForm({ register }) {
  const { status } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const from = location.state?.from
  const destination = from === '/app' || from?.startsWith('/app/') || from?.startsWith('/app?') ? from : '/app'
  if (status === 'signed-in' && !busy) return <Navigate to={destination} replace />

  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError(null)
    try {
      checkPassword(values.password, register)
      if (register) {
        await authPost('register', values)
        toast.success('Account created. Sign in to continue.')
        navigate('/login', { replace: true })
      } else {
        await changeSession('login', values)
        navigate(destination, { replace: true })
      }
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  const title = register ? 'Create an account' : 'Sign in'
  return <AuthLayout mode={register ? 'register' : 'login'} title={register ? 'Create your account' : 'Welcome back'} description={register ? 'Join as a Reporter to submit incidents and follow their progress.' : 'Sign in to your IncidentHub workspace.'}>
    <form onSubmit={submit} aria-busy={busy}>
      {register && <Field label="Full name" name="name" autoComplete="name" maxLength={100} placeholder="Alex Morgan" icon={<UserRound size={18} aria-hidden="true" />} required />}
      <EmailField />
      <PasswordField isNew={register} />
      <ErrorNotice error={error} />
      <button className="button" disabled={busy || status === 'loading'}>{busy ? (register ? 'Creating account…' : 'Signing in…') : title}</button>
    </form>
    <p>{register ? 'Already have an account?' : 'New to IncidentHub?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </AuthLayout>
}

const recoverySteps = {
  request: { label: 'Email', title: 'Recover your account', action: 'Send verification code', pending: 'Sending code…' },
  verify: { label: 'Verification', title: 'Enter your recovery code', action: 'Verify code', pending: 'Verifying code…' },
  reset: { label: 'New password', title: 'Choose a new password', action: 'Reset password', pending: 'Resetting password…' },
}

function RecoveryForm({ step, email, resetToken, onAdvance }) {
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setError(null)
    setBusy(true)
    try {
      if (step === 'request') {
        await authPost('forgot-password', values)
        onAdvance(values.email, '')
        navigate('/recover/verify')
      } else if (step === 'verify') {
        const { resetToken: grant } = await authPost('verify-otp', { email, otp: values.otp })
        onAdvance(email, grant)
        navigate('/recover/reset', { replace: true })
      } else {
        checkPassword(values.password, true)
        await changeSession('reset-password', { resetToken, password: values.password })
        onAdvance('', '')
        toast.success('Password updated. Sign in with your new password.')
        navigate('/login', { replace: true })
      }
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  const details = recoverySteps[step]
  const description = {
    request: 'Enter the email address for your account to request a recovery code.',
    verify: `If the account is eligible, a recovery code will be sent to ${email}. Enter all six digits, including any leading zero.`,
    reset: 'Choose a new password to use the next time you sign in.',
  }[step]
  return <AuthLayout mode="recover" title={details.title} description={description}>
    <ol className="recovery-steps" aria-label="Account recovery steps">
      {Object.entries(recoverySteps).map(([key, { label }], index) => <li key={key} aria-current={key === step ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}
    </ol>
    <form onSubmit={submit} aria-busy={busy}>
      {step === 'request' && <EmailField />}
      {step === 'verify' && <Field label="Six-digit code" name="otp" placeholder="6-digit code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" icon={<KeyRound size={18} aria-hidden="true" />} required />}
      {step === 'reset' && <PasswordField label="New password" isNew />}
      <ErrorNotice error={error} />
      <button className="button" disabled={busy}>{busy ? details.pending : details.action}</button>
    </form>
    <p><Link to="/login">Back to sign in</Link></p>
  </AuthLayout>
}

function Recovery() {
  const { pathname } = useLocation()
  const [progress, setProgress] = useState({ email: '', resetToken: '', visitedReset: false })
  const onAdvance = (email, resetToken) => setProgress({ email, resetToken, visitedReset: false })
  if (pathname === '/recover/reset' && progress.resetToken && !progress.visitedReset) {
    setProgress({ ...progress, visitedReset: true })
  } else if (pathname !== '/recover/reset' && progress.visitedReset) {
    setProgress({ email: '', resetToken: '', visitedReset: false })
  }
  return <Routes>
    <Route index element={<RecoveryForm key="request" step="request" onAdvance={onAdvance} />} />
    <Route path="verify" element={progress.email ? <RecoveryForm key="verify" step="verify" {...progress} onAdvance={onAdvance} /> : <Navigate to="/recover" replace />} />
    <Route path="reset" element={progress.resetToken ? <RecoveryForm key="reset" step="reset" {...progress} onAdvance={onAdvance} /> : <Navigate to="/recover" replace />} />
    <Route path="*" element={<Navigate to="/recover" replace />} />
  </Routes>
}

export function AuthPages({ mode }) {
  if (mode === 'recover') return <Recovery />
  return <AccountForm key={mode} register={mode === 'register'} />
}
