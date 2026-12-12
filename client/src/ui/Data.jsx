import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox } from 'lucide-react'
import { ErrorNotice, Field } from './Common'
import { formatDate } from './data-utils'

export function Badge({ value }) {
  const tone = { Critical: 'red', High: 'amber', Investigating: 'amber', Resolved: 'green', Active: 'green', 'In Progress': 'violet', Low: 'slate', Engineer: 'violet', Admin: 'navy', Archived: 'slate', Closed: 'slate', Inactive: 'slate' }[value] ?? 'blue'
  return <span className={`badge badge-${tone}`}>{value}</span>
}

export function SelectField({ label, options, blank, ...props }) {
  return <Field label={label}><select {...props}>
    {blank && <option value="">{blank}</option>}
    {options.map((option) => typeof option === 'string'
      ? <option key={option} value={option}>{option}</option>
      : <option key={option.id} value={option.id}>{option.name}</option>)}
  </select></Field>
}

export function Resource({ resource, children, loading = 'Loading…' }) {
  if (resource.loading) return <LoadingPanel label={loading} />
  if (resource.error) return <div className="panel stack"><ErrorNotice error={resource.error} /><button className="button secondary" onClick={resource.reload}>Try again</button></div>
  return children(resource.data)
}

export function LoadingPanel({ label }) {
  return <div className="panel stack" role="status">
    <p>{label}</p>
    <div className="skeleton" aria-hidden="true"><span /><span /><span /></div>
  </div>
}

export function EmptyState({ title, message }) {
  return <div className="panel empty-state"><span className="feature-icon"><Inbox size={22} aria-hidden="true" /></span><strong>{title}</strong><p>{message}</p></div>
}

export function Pagination({ data, onPage }) {
  const last = Math.min(1000, Math.max(1, Math.ceil(data.total / data.limit)))
  if (last === 1 && data.page === 1) return null
  return <nav aria-label="Pagination" className="actions pagination">
    <button className="button secondary" disabled={data.page <= 1} onClick={() => onPage(Math.min(last, data.page - 1))}>Previous</button>
    <span>Page {data.page} of {last}</span>
    <button className="button secondary" disabled={data.page >= last} onClick={() => onPage(data.page + 1)}>Next</button>
  </nav>
}

export function IncidentRows({ items, archived = false }) {
  if (!items.length) return <EmptyState title="No incidents found" message="Incidents will appear here when they match this view." />
  return <div className="data-table"><table className="incident-table" role="table" aria-label="Incidents">
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Incident</th><th scope="col" role="columnheader">Category</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Severity</th><th scope="col" role="columnheader">Created</th></tr></thead>
    <tbody role="rowgroup">{items.map((item) => <tr key={item.reference} role="row">
      <td role="cell"><Link to={`/app/incidents/${item.reference}${archived ? '?archived=true' : ''}`}><strong>{item.title}</strong></Link><small className="reference">{item.reference}</small></td>
      <td role="cell" data-label="Category">{item.category}</td><td role="cell" data-label="Status"><Badge value={item.status} /></td>
      <td role="cell" data-label="Severity"><Badge value={item.severity} /></td><td role="cell" data-label="Created">{formatDate(item.createdAt)}</td>
    </tr>)}</tbody>
  </table></div>
}

export function IncidentFields({ incident, grouped = false }) {
  const categoryId = useId()
  const details = <>
    <Field label="Title" name="title" maxLength={160} defaultValue={incident?.title} placeholder={grouped ? 'For example, report export unavailable' : undefined} required />
    <Field label="Category" name="category" list={categoryId} maxLength={80} defaultValue={incident?.category} placeholder="Choose or enter a category" required />
    <datalist id={categoryId}>{['Network', 'Hardware', 'Software', 'Access', 'Email', 'Reporting'].map(category => <option value={category} key={category} />)}</datalist>
  </>
  const description = <DescriptionField value={incident?.description} placeholder={grouped ? 'Describe what happened, when it started, and who was affected.' : undefined} />
  if (!grouped) return <>{details}{description}</>
  return <>
    <fieldset className="form-group"><legend>Incident information</legend>{details}</fieldset>
    {description}
  </>
}

export function DescriptionField({ value, placeholder }) {
  const hint = useId()
  const [length, setLength] = useState(value?.length ?? 0)
  return <div className="description-field"><Field label="Description"><textarea name="description" maxLength={5000}
    defaultValue={value} placeholder={placeholder} aria-describedby={hint} onChange={event => setLength(event.target.value.length)} required /></Field>
    <div id={hint} className="field-hint"><span>Include symptoms, timing, and impact.</span><span>{length.toLocaleString()} / 5,000</span></div>
  </div>
}
