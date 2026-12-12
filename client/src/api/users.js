import { authorizedRequest } from '../auth/session'

export const listUsers = (options) => authorizedRequest('/admin/users', options)
export const updateUser = (id, body) => authorizedRequest(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body })

export async function readListedUser(user) {
  const search = user.email.slice(0, 100)
  for (let page = 1; page <= 1000; page += 1) {
    const result = await listUsers({ query: { search, page, limit: 100 } })
    const match = result.items.find(({ id }) => id === user.id)
    if (match) return match
    if (page * result.limit >= result.total) return null
  }
  throw new Error('The account could not be verified. Refresh the user list and try again.')
}
