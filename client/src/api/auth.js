import { request } from './http'

export function authPost(action, body, cookies = false) {
  return request(`/auth/${action}`, { method: 'POST', body, cookies })
}

export async function getProfile(token) {
  return (await request('/auth/me', { token })).profile
}
