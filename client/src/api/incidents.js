import { authorizedRequest } from '../auth/session'

export const dashboardSummary = (options) => authorizedRequest('/dashboard/summary', options)
export const activeEngineers = (options) => authorizedRequest('/admin/users/engineers', options)
export const listIncidents = (options) => authorizedRequest('/incidents', options)
export const createIncident = (body) => authorizedRequest('/incidents', { method: 'POST', body })

export function incidentRequest(reference, resource = '', options) {
  return authorizedRequest(`/incidents/${encodeURIComponent(reference)}${resource}`, options)
}
