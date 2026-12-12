import { Link } from 'react-router-dom'
import { Activity, AlertTriangle, CheckCircle2, ClipboardList, Plus, UserRoundMinus } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dashboardSummary } from '../api/incidents'
import { useAuth } from '../auth/use-auth'
import { useResource } from '../hooks/use-resource'
import { IncidentRows, Resource } from '../ui/Data'

const tones = {
  Open: '#2563eb', Investigating: '#b45309', 'In Progress': '#4f46e5',
  Resolved: '#15803d', Closed: '#64748b', Low: '#64748b', Medium: '#2563eb',
  High: '#b45309', Critical: '#be123c',
}

function Chart({ title, rows, trend = false, semantic = false }) {
  const ChartType = trend ? LineChart : BarChart
  return <section className={`panel stack dashboard-chart${trend ? ' dashboard-trend' : ''}`}>
    <h2>{title}</h2>
    {rows.length ? <>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          <ChartType data={rows} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} minTickGap={12} tickFormatter={(label) => trend ? label.slice(5) : label.length > 12 ? `${label.slice(0, 11)}…` : label} />
            <YAxis allowDecimals={false} width={36} tick={{ fontSize: 12, fill: '#475569' }} />
            <Tooltip />
            {trend ? <Line dataKey="count" name="Incidents" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
              : <Bar dataKey="count" name="Incidents" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                {semantic && rows.map(({ label }) => <Cell key={label} fill={tones[label] ?? '#2563eb'} />)}
              </Bar>}
          </ChartType>
        </ResponsiveContainer>
      </div>
      {trend && !rows.some(({ count }) => count > 0) && <p>No incidents were created in this period.</p>}
      <details><summary>View values<span className="sr-only"> for {title}</span></summary><ul className="value-list">{rows.map(({ label, count }) => <li key={label}>{label} <strong>{count}</strong></li>)}</ul></details>
    </> : <p>No incident data is available for this view.</p>}
  </section>
}

const counts = (values) => Object.entries(values).map(([label, count]) => ({ label, count }))

function Metrics({ data }) {
  const metrics = [
    ['Total incidents', data.total, ClipboardList],
    ['In Progress', data.status['In Progress'], Activity],
    ['Resolved', data.status.Resolved, CheckCircle2],
    ['Critical', data.critical, AlertTriangle],
    ...(data.unassigned === undefined ? [] : [['Unassigned', data.unassigned, UserRoundMinus]]),
  ]
  return <dl className="metric-grid">
    {metrics.map(([label, count, Icon]) => <div className={'panel metric' + (label === 'Total incidents' ? ' metric-primary' : '')} key={label}>
      <dt><span className="feature-icon" style={{ color: tones[label] }}><Icon size={17} aria-hidden="true" /></span>{label}</dt>
      <dd>{count}</dd>
    </div>)}
  </dl>
}

export default function Dashboard() {
  const { profile } = useAuth()
  const resource = useResource((signal) => dashboardSummary({ signal }), JSON.stringify([profile.id, profile.role]))
  return <div className="stack dashboard-page">
    <header className="page-heading"><div><h1>Dashboard</h1><p>Current activity across the incidents you can access.</p></div><Link className="button" to="/app/incidents/new"><Plus size={18} aria-hidden="true" /> Report an incident</Link></header>
    <Resource resource={resource}>{(data) => <>
      <Metrics data={data} />
      <div className="chart-grid">
        <Chart title="Incidents created over 30 days (UTC)" rows={data.trend.map(({ date, count }) => ({ label: date, count }))} trend />
        <Chart title="Incidents by status" rows={counts(data.distributions.status)} semantic />
        <Chart title="Incidents by severity" rows={counts(data.distributions.severity)} semantic />
        <section className="panel dashboard-chart category-chart"><h2>Incidents by category</h2>
          {data.distributions.category.length ? <ul className="category-values">{data.distributions.category.map(({ category, count }) =>
            <li key={category}><div><span>{category}</span><strong>{count}</strong></div>
              <meter aria-label={category} min={0} max={data.total || 1} value={count} /></li>)}</ul> : <p>No categories to display yet.</p>}
        </section>
      </div>
      <section className="stack"><div className="page-heading"><h2>Recent incidents</h2><Link to="/app/incidents">View all incidents</Link></div><IncidentRows items={data.recent} /></section>
    </>}</Resource>
  </div>
}
