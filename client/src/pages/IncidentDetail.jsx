import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { activeEngineers, incidentRequest } from '../api/incidents'
import { revalidateProfile } from '../auth/session'
import { useAuth } from '../auth/use-auth'
import { useResource } from '../hooks/use-resource'
import { ErrorNotice, Field } from '../ui/Common'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Badge, DescriptionField, IncidentFields, Pagination, Resource, SelectField } from '../ui/Data'
import { formatDate, incidentFormValues, severities, statuses } from '../ui/data-utils'

function Assignment({ incident, submit, busy }) {
  const engineers = useResource((signal) => activeEngineers({ signal }), 'engineers')
  return <section className="panel stack"><h2>Assignment</h2>
    <Resource resource={engineers}>{({ items }) => items.length ? <form onSubmit={(event) => submit(event, '/assignment', 'PATCH', 'Change assignment?')}>
      <SelectField label="Active engineer" name="engineerId" blank="Select an engineer" options={items} defaultValue={incident.engineerId ?? ''} required />
      <button className="button secondary" disabled={busy}>Save assignment</button>
    </form> : <p>No active engineers available.</p>}</Resource>
  </section>
}

function History({ reference, archived, kind, revision, submit, busy }) {
  const [page, setPage] = useState(1)
  const comments = kind === 'comments'
  const resource = useResource((signal) => incidentRequest(reference, `/${kind}`, { query: { archived, page }, signal }),
    JSON.stringify([reference, archived, kind, page, revision]))
  return <section className="panel stack">
    <h2>{comments ? 'Comments' : 'Activity history'}</h2>
    {comments && !archived && <form onSubmit={(event) => submit(event, '/comments', 'POST')}>
      <Field label="Add a comment"><textarea name="content" required maxLength={2000} placeholder="Share an update with the response team." /></Field>
      <div className="actions"><button className="button" disabled={busy}>Post comment</button></div>
    </form>}
    <Resource resource={resource}>{(data) => <>
      {data.items.length ? <ul className={`history-list${comments ? '' : ' timeline'}`}>{data.items.map((item) => <li key={item.id}>
        {comments ? <>
          <strong>{item.author.name ?? `Account ID ${item.author.id}`}</strong>
          <p className="preserve-lines">{item.content}</p>
        </> : <>
          <strong className="capitalize">{item.action.replaceAll('_', ' ')}</strong>
          <p>{item.actorType === 'account' ? `Account ID ${item.actorId}` : item.actorType}</p>
          {item.next && <dl className="changes">{Object.entries(item.next).map(([field, value]) => <div key={field}>
            <dt>{field === 'engineerId' ? 'Engineer ID' : field === 'commentId' ? 'Comment ID' : field}</dt>
            <dd>{item.previous && Object.hasOwn(item.previous, field) && <span>{String(item.previous[field] ?? 'None')} → </span>}{String(value ?? 'None')}</dd>
          </div>)}</dl>}
        </>}
        <small><Clock3 size={14} aria-hidden="true" /><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></small>
      </li>)}</ul> : <p>{comments ? 'No comments yet.' : 'No activity recorded.'}</p>}
      <Pagination data={data} onPage={setPage} />
    </>}</Resource>
  </section>
}

function IncidentView({ incident, profile, archived, reload }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [revision, setRevision] = useState(0)
  const [fresh, setFresh] = useState(null)
  const current = fresh ?? incident
  const { reference } = current
  const admin = profile.role === 'Admin'
  const canEdit = !archived && (admin || (profile.role === 'Reporter' && current.reporterId === profile.id && current.status === 'Open'))
  const canTransition = !archived && (admin || (profile.role === 'Engineer' && current.engineerId === profile.id))
  const next = statuses[statuses.indexOf(current.status) + 1]
  const transitions = [...(next ? [next] : []), ...(admin && ['Resolved', 'Closed'].includes(current.status) ? ['Open'] : [])]

  async function mutate({ path, method, body, form }) {
    setConfirm(null)
    setBusy(true)
    setFeedback(null)
    try {
      await incidentRequest(reference, path, { method, body })
      toast.success(path === '/comments' ? 'Comment posted.' : 'Incident updated.')
      if (path === '/archive' || path === '/restore') {
        navigate(`/app/incidents/${reference}${path === '/archive' ? '?archived=true' : ''}`, { replace: true })
        return
      }
      if (path === '/comments') form.reset()
      const updated = await incidentRequest(reference, '', { query: { archived } })
      setFresh(updated)
      setRevision((value) => value + 1)
    } catch (error) {
      if (error.status === 403 || error.status === 401) await revalidateProfile()
      const uncertain = !error.status || error.status >= 500
      const message = uncertain ? 'The result could not be confirmed. Review the current incident before trying again.' : error.message
      setFeedback(new Error(message))
      try {
        const latest = await incidentRequest(reference, '', { query: { archived } })
        setFresh(latest)
        setRevision((value) => value + 1)
      } catch {
        reload()
      }
    } finally {
      setBusy(false)
    }
  }

  function submit(event, path, method, title) {
    event.preventDefault()
    const form = event.currentTarget
    try {
      const body = incidentFormValues(form)
      const message = path === '/assignment' ? `Assign ${reference} to ${form.elements.engineerId.selectedOptions[0].text}?` : undefined
      const action = { path, method, body, form, message }
      if (title) setConfirm({ title, ...action })
      else void mutate(action)
    } catch (error) {
      setFeedback(error)
    }
  }

  return <div className="stack">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/app/incidents">Incidents</Link><span aria-current="page">Incident details</span></nav>
    <header className="page-heading"><div><p className="reference">{reference}</p><h1>{current.title}</h1></div>
      <div className="actions"><Badge value={current.status} /><Badge value={current.severity} />{archived && <Badge value="Archived" />}</div>
    </header>
    <ErrorNotice error={feedback} />
    <div className="incident-layout">
      <section className="panel stack incident-description"><h2>Description</h2>
          <p className="preserve-lines">{current.description}</p>
        </section>
      <aside className="stack incident-sidebar" aria-label="Incident information and actions">
        <section className="panel stack"><h2>Incident information</h2>
          <dl className="incident-metadata">
            <div><dt>Category</dt><dd>{current.category}</dd></div>
            <div><dt>Reporter ID</dt><dd>{current.reporterId ?? 'Guest'}</dd></div>
            <div><dt>Engineer ID</dt><dd>{current.engineerId ?? 'Unassigned'}</dd></div>
            <div><dt>Created</dt><dd>{formatDate(current.createdAt)}</dd></div>
            <div><dt>Updated</dt><dd>{formatDate(current.updatedAt)}</dd></div>
            {archived && <div><dt>Archived</dt><dd>{formatDate(current.archivedAt)}</dd></div>}
          </dl>
        </section>
        {canEdit && <details className="panel incident-edit"><summary>Edit incident</summary>
          <form key={revision} className="editor" onSubmit={(event) => submit(event, '', 'PATCH')}>
            {admin ? <><IncidentFields incident={current} /><SelectField label="Severity" name="severity" options={severities} defaultValue={current.severity} /></> : <DescriptionField value={current.description} />}
            <button className="button" disabled={busy}>Save changes</button>
          </form>
        </details>}
        {admin && !archived && <Assignment key={revision} incident={current} submit={submit} busy={busy} />}
        {canTransition && transitions.length > 0 && <section className="panel stack"><h2>Status</h2>
          <form key={revision} onSubmit={(event) => submit(event, '/status', 'PATCH', 'Change incident status?')}>
            <SelectField label="Next status" name="status" options={transitions} />
            <div className="actions"><button className="button" disabled={busy}>Update status</button></div>
          </form>
        </section>}
        {admin && <section className="panel stack"><h2>{archived ? 'Restore incident' : 'Archive incident'}</h2>
          <div className="actions"><button className={archived ? 'button secondary' : 'button caution'} disabled={busy}
            onClick={() => setConfirm({ title: archived ? 'Restore this incident?' : 'Archive this incident?', path: archived ? '/restore' : '/archive', method: 'POST' })}>
            {archived ? 'Restore incident' : 'Archive incident'}
          </button></div>
        </section>}
      </aside>
      <div className="stack incident-history">
        <History reference={reference} archived={archived} kind="comments" revision={revision} submit={submit} busy={busy} />
        <History reference={reference} archived={archived} kind="activity" revision={revision} />
      </div>
    </div>
    {confirm && <ConfirmDialog title={confirm.title} message={confirm.path === '/status' ? `Move ${reference} from ${current.status} to ${confirm.body.status}?` : confirm.message ?? `Apply this change to ${reference}?`} onClose={() => setConfirm(null)} onConfirm={() => void mutate(confirm)} />}
  </div>
}

export function IncidentDetail() {
  const { reference } = useParams()
  const [params] = useSearchParams()
  const { profile } = useAuth()
  const archived = params.get('archived') === 'true'
  const key = JSON.stringify([reference, archived, profile.id, profile.role])
  const resource = useResource((signal) => incidentRequest(reference, '', { query: { archived }, signal }), key)
  return <Resource resource={resource}>{(incident) => <IncidentView key={key} incident={incident} profile={profile} archived={archived} reload={resource.reload} />}</Resource>
}
