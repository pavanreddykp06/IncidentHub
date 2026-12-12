import { request } from './http'

export const submitGuestIncident = (body) => request('/public/incidents', { method: 'POST', body })
export const trackGuestIncident = (body, signal) => request('/public/incidents/track', { method: 'POST', body, signal })
