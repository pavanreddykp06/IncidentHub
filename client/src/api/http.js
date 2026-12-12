const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function request(path, { method = 'GET', body, query, token, signal, cookies = false } = {}) {
  const url = new URL(base + path, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value != null && value !== '') url.searchParams.set(key, value)
  }
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  if (method === 'POST' && path.startsWith('/auth/')) headers['X-CSRF-Protection'] = '1'
  const response = await fetch(url, {
    method, headers, signal, credentials: cookies ? 'include' : 'omit',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return
  const data = response.headers.get('Content-Type')?.includes('application/json')
    ? await response.json()
    : null
  if (!response.ok) {
    throw new ApiError(response.status, data?.error?.code, data?.error?.message ?? 'The request could not be completed.')
  }
  if (data === null) throw new Error('The service returned an unexpected response.')
  return data
}
