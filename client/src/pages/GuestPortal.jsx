import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, ClipboardList, Copy, FilePlus2, KeyRound, Search, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { submitGuestIncident, trackGuestIncident } from '../api/guest'
import { ErrorNotice, Field, SecretField } from '../ui/Common'
import { Badge, IncidentFields } from '../ui/Data'
import { formatDate, incidentFormValues } from '../ui/data-utils'

const referencePattern = 'INC-[A-F0-9]{16}'
const tokenPattern = '[A-Za-z0-9_\\-]{42}[AEIMQUYcgkosw048]'

function CopyValue({ label, value }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Clipboard unavailable. Select and copy the value manually.')
    }
  }
  return <div className="copy-value">
    <Field label={label} readOnly value={value} />
    <button type="button" className="icon-button" aria-label={`Copy ${label.toLowerCase()}`} onClick={copy}><Copy size={18} /></button>
  </div>
}

function GuestLayout({ title, description, guidance, tracking = false, children }) {
  return <main className={'site-container guest-page' + (tracking ? ' guest-tracking' : '')} id="public-content" tabIndex={-1}>
    <header className="guest-heading">
      <span className="eyebrow">{tracking ? <Search size={16} /> : <FilePlus2 size={16} />} Guest portal</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
    <div className="guest-grid">
      <section className="panel stack" aria-label={title}>{children}</section>
      <aside className="panel guest-guidance stack">{guidance}</aside>
    </div>
  </main>
}

export function GuestReport() {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const receipt = useRef(null)

  useEffect(() => {
    if (result) receipt.current?.focus()
  }, [result])

  async function submit(event) {
    event.preventDefault()
    setError(null)
    let body
    try {
      body = incidentFormValues(event.currentTarget)
      body.name = body.name.trim()
      if (!body.name) throw new Error('Enter your full name.')
    } catch (failure) {
      setError(failure)
      return
    }
    setBusy(true)
    try {
      setResult(await submitGuestIncident(body))
    } catch (failure) {
      setError(failure.status && failure.status < 500 ? failure : new Error('The submission could not be confirmed. If you submit again, you may create a duplicate report.'))
    } finally {
      setBusy(false)
    }
  }

  return <GuestLayout title={result ? 'Incident reported' : 'Report an incident as a guest'}
    description={result ? 'Your report has been submitted.' : 'Give the response team the information they need to investigate.'}
    guidance={<>
      <span className="feature-icon"><ClipboardList /></span>
      <h2>What happens next</h2>
      <ol>
        <li><strong>Receive your receipt</strong>Submission gives you an incident reference and a private token.</li>
        <li><strong>Save both values</strong>Keep the receipt somewhere private. The token is issued once.</li>
        <li><strong>Follow the response</strong>Enter both values on the tracking page to see the latest status.</li>
      </ol>
    </>}>
    {result ? <>
      <h2 className="receipt-title" tabIndex={-1} ref={receipt}><CheckCircle2 size={22} aria-hidden="true" /> Submission receipt</h2>
      <p className="token-warning"><strong>Save your tracking token now.</strong> It is shown only once. You’ll need it and your reference to track the incident.</p>
      <CopyValue label="Reference" value={result.reference} />
      <CopyValue label="Private tracking token" value={result.trackingToken} />
      <Link className="button" to="/guest/track">Go to tracking</Link>
    </> : <>
      <form onSubmit={submit} aria-busy={busy}>
        <fieldset className="form-group contact-group">
          <legend>Contact information</legend>
          <Field label="Full name" name="name" autoComplete="name" maxLength={100} placeholder="Alex Morgan" required />
          <Field label="Email address" name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required />
        </fieldset>
        <IncidentFields grouped />
        <p className="security-note"><ShieldCheck size={19} />Do not include passwords, API keys or other sensitive credentials in your report.</p>
        <ErrorNotice error={error} />
        <button className="button" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
      </form>
      <p>Already reported an incident? <Link to="/guest/track">Track your report</Link></p>
    </>}
  </GuestLayout>
}

export function GuestTrack() {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const pending = useRef(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const { reference, trackingToken } = Object.fromEntries(new FormData(form))
    setResult(null)
    setError(null)
    if (!new RegExp(`^${referencePattern}$`).test(reference) || !new RegExp(`^${tokenPattern}$`).test(trackingToken)) {
      setError(new Error('Enter the reference and tracking token exactly as shown on your submission receipt.'))
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    form.reset()
    try {
      const data = await trackGuestIncident({ reference, trackingToken }, controller.signal)
      if (!controller.signal.aborted) setResult(data)
    } catch (failure) {
      if (!controller.signal.aborted) {
        const message = failure.status === 404 ? 'No incident was found with those credentials.'
          : failure.status === 429 ? 'Too many tracking requests. Wait a moment before trying again.' : failure.message
        setError(new Error(message))
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <GuestLayout tracking title="Track a guest report" description="Check the latest status using the credentials from your submission receipt."
    guidance={<>
      <span className="feature-icon"><KeyRound /></span>
      <h2>Find your credentials</h2>
      <p>Your reference begins with <strong>INC-</strong>. Copy it and the tracking token exactly as shown on the receipt.</p>
      <p>Keep the token private. It is issued once and is required each time you track the report.</p>
      <Link className="guest-alt" to="/guest/report"><FilePlus2 size={18} /> Report a new incident <ArrowRight size={16} /></Link>
    </>}>
    <form onSubmit={submit} autoComplete="off" aria-busy={busy}>
      <Field label="Reference" name="reference" pattern={referencePattern} maxLength={20} placeholder="INC- followed by 16 characters" spellCheck={false} icon={<ClipboardList size={18} aria-hidden="true" />} required />
      <SecretField key={busy ? 'checking' : 'ready'} label="Tracking token" name="trackingToken" placeholder="Paste your private token" spellCheck={false} pattern={tokenPattern} maxLength={43} autoComplete="off" icon={<KeyRound size={18} aria-hidden="true" />} required />
      <ErrorNotice error={error} />
      <button className="button" disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
    </form>
    {result && <section className="tracking-result stack" aria-live="polite">
      <span className="eyebrow">Report status</span><h2>{result.title}</h2>
      <div><Badge value={result.status} /></div>
      <dl className="detail-grid">
        <div><dt>Category</dt><dd>{result.category}</dd></div>
        <div><dt>Created</dt><dd>{formatDate(result.createdAt)}</dd></div>
        <div><dt>Updated</dt><dd>{formatDate(result.updatedAt)}</dd></div>
      </dl>
    </section>}
  </GuestLayout>
}
