import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import toast from 'react-hot-toast'
import { listUsers, readListedUser, updateUser } from '../api/users'
import { revalidateProfile } from '../auth/session'
import { useAuth } from '../auth/use-auth'
import { useResource } from '../hooks/use-resource'
import { Avatar, ErrorNotice, Field } from '../ui/Common'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Badge, EmptyState, Pagination, Resource, SelectField } from '../ui/Data'

const roles = ['Admin', 'Engineer', 'Reporter']
const states = [{ id: 'true', name: 'Active' }, { id: 'false', name: 'Inactive' }]

function RoleEditor({ user, busy, onChange }) {
  const [role, setRole] = useState(user.role)
  return <form className="actions" onSubmit={event => {
    event.preventDefault()
    if (role !== user.role) onChange(user, { role })
  }}>
    <SelectField label={`Role for ${user.name}`} name="role" value={role} onChange={event => setRole(event.target.value)} options={roles} />
    <button className="button secondary" disabled={busy || role === user.role}>Save role</button>
  </form>
}

function UserRows({ items, self, busy, onChange }) {
  if (!items.length) return <EmptyState title="No users found" message="Try another name or email, or reset the filters." />
  return <div className="data-table"><table className="user-table" role="table" aria-label="User accounts">
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Account</th><th scope="col" role="columnheader">Role</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Actions</th></tr></thead>
    <tbody role="rowgroup">{items.map((user) => <tr key={user.id} role="row">
      <td role="cell"><div className="user-identity"><Avatar name={user.name} />
        <div><strong>{user.name}</strong><small>{user.email}</small></div></div></td>
      <td role="cell" data-label="Role"><Badge value={user.role} /></td>
      <td role="cell" data-label="Status"><Badge value={user.active ? 'Active' : 'Inactive'} /></td>
      <td role="cell" className="user-actions">{user.id === self ? <small>Your account</small> : <div className="actions">
        <RoleEditor key={user.updatedAt} user={user} busy={busy} onChange={onChange} />
        <button className={user.active ? 'button caution' : 'button secondary'} disabled={busy} onClick={() => onChange(user, { active: !user.active })}>{user.active ? 'Deactivate' : 'Activate'}</button>
      </div>}</td>
    </tr>)}</tbody>
  </table></div>
}

function Users({ profile }) {
  const [filters, setFilters] = useState({})
  const [page, setPage] = useState(1)
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const query = { ...filters, page }
  const users = useResource((signal) => listUsers({ query, signal }), JSON.stringify([profile.id, query]))

  async function confirm() {
    const { user, changes } = pending
    setPending(null)
    setError(null)
    setBusy(true)
    let dispatched = false
    try {
      const current = await readListedUser(user)
      if (!current) throw new Error('This account could not be found. The list has been refreshed.')
      if (current.updatedAt !== user.updatedAt || current.role !== user.role || current.active !== user.active) {
        throw new Error('This account changed. Review the refreshed values before trying again.')
      }
      dispatched = true
      const updated = await updateUser(user.id, changes)
      const verified = await readListedUser(updated)
      if (!verified || Object.entries(changes).some(([field, value]) => verified[field] !== value)) {
        throw new Error('The requested values could not be verified. Review the refreshed account before trying again.')
      }
      toast.success('Account updated.')
    } catch (failure) {
      if (failure.status === 401 || failure.status === 403 || failure.code === 'SELF_PROTECTED') await revalidateProfile()
      if (dispatched && (!failure.status || failure.status >= 500)) {
        const latest = await readListedUser(user).catch(() => null)
        if (latest && Object.entries(changes).every(([field, value]) => latest[field] === value)) {
          toast.success('The account now matches the requested values.')
        } else {
          setError(new Error('The update could not be confirmed. Review the refreshed account before trying again.'))
        }
      } else {
        setError(failure)
      }
    } finally {
      users.reload()
      setBusy(false)
    }
  }

  const confirmation = pending?.changes.role
    ? `Change ${pending.user.name}’s role to ${pending.changes.role}?`
    : pending && `${pending.changes.active ? 'Activate' : 'Deactivate'} ${pending.user.name}’s account?`

  return <div className="stack">
    <header className="page-heading"><div><h1>Users</h1><p>Manage account roles and access.</p></div></header>
    <form className="panel filters user-filters" aria-label="Filter users" onSubmit={(event) => {
      event.preventDefault()
      const values = [...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()])
      setFilters(Object.fromEntries(values))
      setPage(1)
    }} onReset={() => { setFilters({}); setPage(1) }}>
      <Field label="Search name or email" name="search" maxLength={100} placeholder="Name or email" icon={<Search size={18} aria-hidden="true" />} />
      <SelectField label="Role" name="role" blank="Any role" options={roles} />
      <SelectField label="Account status" name="active" blank="Any status" options={states} />
      <div className="actions"><button className="button">Apply filters</button><button type="reset" className="button secondary">Reset</button></div>
    </form>
    {Object.values(filters).some(Boolean) && <ul className="actions applied-filters" aria-label="Applied user filters">
      {filters.search && <li>Search · {filters.search}</li>}{filters.role && <li>Role · {filters.role}</li>}
      {filters.active && <li>{filters.active === 'true' ? 'Active accounts' : 'Inactive accounts'}</li>}
    </ul>}
    <ErrorNotice error={error} />
    <Resource resource={users}>{(data) => <>
      <p role="status">{data.total} {data.total === 1 ? 'account' : 'accounts'}</p>
      <UserRows items={data.items} self={profile.id} busy={busy} onChange={(user, changes) => setPending({ user, changes })} />
      <Pagination data={data} onPage={setPage} />
    </>}</Resource>
    {pending && <ConfirmDialog title="Confirm account change" message={confirmation}
      confirmLabel={pending.changes.role ? 'Change role' : pending.changes.active ? 'Activate account' : 'Deactivate account'}
      onClose={() => setPending(null)} onConfirm={() => void confirm()} />}
  </div>
}

export function AdminUsers() {
  const { profile } = useAuth()
  if (profile?.role !== 'Admin') return <Navigate to="/unauthorized" replace />
  return <Users profile={profile} />
}
