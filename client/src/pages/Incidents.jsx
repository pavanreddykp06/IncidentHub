import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { activeEngineers, createIncident, listIncidents } from '../api/incidents'
import { useAuth } from '../auth/use-auth'
import { useResource } from '../hooks/use-resource'
import { ErrorNotice, Field } from '../ui/Common'
import { IncidentFields, IncidentRows, Pagination, Resource, SelectField } from '../ui/Data'
import { incidentFormValues, severities, statuses } from '../ui/data-utils'

const assignmentOptions = [{ id: 'unassigned', name: 'Unassigned' }]
const sortOptions = [
  { id: 'createdAt:desc', name: 'Newest created' },
  { id: 'createdAt:asc', name: 'Oldest created' },
  { id: 'updatedAt:desc', name: 'Recently updated' },
  { id: 'updatedAt:asc', name: 'Least recently updated' },
]

function AssignmentFilter() {
  const engineers = useResource((signal) => activeEngineers({ signal }), 'engineers')
  return <>
    <SelectField label="Assignment" name="assignment" blank="Any assignment" options={[...assignmentOptions, ...(engineers.data?.items ?? [])]} />
    {engineers.error && <div><ErrorNotice error={engineers.error} /><button type="button" className="button secondary" onClick={engineers.reload}>Reload engineers</button></div>}
  </>
}

export function Incidents() {
  const { profile } = useAuth()
  const admin = profile.role === 'Admin'
  const [filters, setFilters] = useState({})
  const [assignmentLabel, setAssignmentLabel] = useState('')
  const [page, setPage] = useState(1)
  const { search, category, status, severity, assignment, sortOrder, archived } = filters
  const [sort, direction] = (sortOrder || 'createdAt:desc').split(':')
  const query = { search, category, status, severity, sort, direction, page,
    archived: admin ? archived : undefined,
    engineerId: admin && assignment !== 'unassigned' ? assignment : undefined,
    unassigned: admin && assignment === 'unassigned' ? 'true' : undefined }
  const incidents = useResource((signal) => listIncidents({ query, signal }), JSON.stringify([profile.id, profile.role, query]))
  const applied = [
    ['Search', search], ['Category', category], ['Status', status], ['Severity', severity],
    ['Sort', sortOrder !== 'createdAt:desc' && sortOptions.find(({ id }) => id === sortOrder)?.name],
    ['Records', admin && archived === 'true' && 'Archived'],
    ['Assignment', admin && assignment && assignmentLabel],
  ].filter(([, value]) => value)

  function filter(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = [...new FormData(form)].map(([key, value]) => [key, value.trim()])
    setFilters(Object.fromEntries(values))
    setAssignmentLabel(form.elements.namedItem('assignment')?.selectedOptions[0]?.text ?? '')
    setPage(1)
  }

  return <div className="stack">
    <header className="page-heading"><div><h1>Incidents</h1><p>Search and filter incidents available to your account.</p></div><Link className="button" to="/app/incidents/new"><Plus size={18} aria-hidden="true" /> Report an incident</Link></header>
    <form className="panel incident-filters" aria-label="Filter incidents" onSubmit={filter} onReset={() => { setFilters({}); setAssignmentLabel(''); setPage(1) }}>
      <div className="filter-primary"><Field label="Search incidents" name="search" maxLength={80} placeholder="Title or reference" icon={<Search size={18} aria-hidden="true" />} />
      <SelectField label="Sort by" name="sortOrder" options={sortOptions} /></div>
      <div className="filters"><Field label="Category" placeholder="Any category" name="category" maxLength={80} />
      <SelectField label="Status" name="status" blank="Any status" options={statuses} />
      <SelectField label="Severity" name="severity" blank="Any severity" options={severities} />
      {admin && <>
        <SelectField label="Records" name="archived" options={[{ id: 'false', name: 'Active' }, { id: 'true', name: 'Archived' }]} />
        <AssignmentFilter />
      </>}
      </div><div className="actions filter-actions"><button className="button">Apply filters</button><button type="reset" className="button secondary">Reset</button></div>
    </form>
    {applied.length > 0 && <ul className="actions applied-filters" aria-label="Applied filters">
      {applied.map(([label, value]) => <li key={label}><strong>{label}</strong> {value}</li>)}
    </ul>}
    <Resource resource={incidents}>{(data) => <>
      <p role="status">{data.total} {data.total === 1 ? 'incident' : 'incidents'}</p>
      <IncidentRows items={data.items} archived={query.archived === 'true'} />
      <Pagination data={data} onPage={setPage} />
    </>}</Resource>
  </div>
}

export function NewIncident() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(event) {
    event.preventDefault()
    setError(null)
    let fields
    try {
      fields = incidentFormValues(event.currentTarget)
    } catch (failure) {
      setError(failure)
      return
    }
    setBusy(true)
    try {
      const incident = await createIncident(fields)
      toast.success('Incident reported.')
      navigate(`/app/incidents/${incident.reference}`, { replace: true })
    } catch (failure) {
      setError(failure.status && failure.status < 500 ? failure : new Error('The submission could not be confirmed. Check the incident list before submitting again.'))
    } finally {
      setBusy(false)
    }
  }

  return <div className="stack">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/app/incidents">Incidents</Link><span aria-current="page">New incident</span></nav>
    <header className="page-heading"><div><h1>Report an incident</h1><p>Describe the issue so the response team can investigate it.</p></div></header>
    <form onSubmit={submit} className="panel editor" aria-busy={busy}><IncidentFields grouped /><ErrorNotice error={error} />
      <div className="actions"><Link className="button secondary" to="/app/incidents">Cancel</Link><button className="button" disabled={busy}>{busy ? 'Submitting…' : 'Submit incident'}</button></div>
    </form>
  </div>
}
