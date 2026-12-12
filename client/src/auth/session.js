import { authPost, getProfile } from '../api/auth'
import { request } from '../api/http'

const markerKey = 'incidenthub-session'
const lockName = 'incidenthub-auth'
const signedOut = { status: 'signed-out', profile: null }
let snapshot = { status: 'loading', profile: null }
let token
let identity
let generation = 0
let refresh
let profileCheck
const listeners = new Set()

function publish(next) {
  snapshot = next
  for (const listener of listeners) listener()
}

function clear() {
  generation += 1
  token = undefined
  identity = undefined
  publish(signedOut)
}

function readMarker() {
  const raw = localStorage.getItem(markerKey)
  return raw ? JSON.parse(raw) : null
}

function writeMarker(marker) {
  const raw = JSON.stringify(marker)
  localStorage.setItem(markerKey, raw)
  if (localStorage.getItem(markerKey) !== raw) throw new Error('Session storage is unavailable.')
}

function browserLock(work) {
  return navigator.locks?.request
    ? navigator.locks.request(lockName, () => work(true))
    : work(false)
}

function accept(credentials, nextIdentity) {
  token = credentials.accessToken
  identity = nextIdentity
  publish({ status: 'signed-in', profile: credentials.profile })
}

export async function changeSession(action, body) {
  clear()
  const current = generation
  return browserLock(async (locked) => {
    if (current !== generation) throw new Error('The session changed. Please try again.')
    const nextIdentity = crypto.randomUUID()
    let reliable = locked
    try {
      writeMarker({ state: 'pending', identity: nextIdentity })
    } catch {
      reliable = false
    }
    const data = await authPost(action, body, true)
    if (action === 'login' && reliable) {
      try {
        writeMarker({ state: 'ready', identity: nextIdentity, rotation: crypto.randomUUID() })
      } catch {
        reliable = false
      }
    }
    if (current !== generation) return
    if (action === 'login') accept(data, reliable ? nextIdentity : undefined)
  })
}

function refreshSession(restoring = false, rejectedToken = token) {
  if (refresh) return refresh
  const current = generation
  refresh = browserLock(async (locked) => {
    if (current !== generation) return false
    if (!restoring && token && token !== rejectedToken) return true
    if (!locked || (!restoring && !identity)) return false
    const marker = readMarker()
    if (marker?.state !== 'ready' || (!restoring && marker.identity !== identity)) return false
    writeMarker({ ...marker, state: 'pending' })
    const data = await authPost('refresh', undefined, true)
    const profile = await getProfile(data.accessToken)
    writeMarker({ state: 'ready', identity: marker.identity, rotation: crypto.randomUUID() })
    if (current !== generation) return false
    accept({ ...data, profile }, marker.identity)
    return true
  }).catch(() => false).then((success) => {
    if (!success && current === generation) clear()
    return success
  }).finally(() => { refresh = undefined })
  return refresh
}

async function inspectMarker() {
  if (!identity) return
  const expected = identity
  try {
    let marker = readMarker()
    if (marker?.identity === expected && marker.state === 'pending') {
      marker = await browserLock(() => readMarker())
    }
    if (marker?.identity === expected && marker.state === 'ready') return
  } catch {
    // Require explicit sign-in if the marker cannot be read.
  }
  if (identity === expected) clear()
}

export function revalidateProfile() {
  if (!token || profileCheck) return profileCheck
  const current = generation
  profileCheck = authorizedRequest('/auth/me').then(({ profile }) => {
    if (current === generation) publish({ status: 'signed-in', profile })
  }).catch(() => {}).finally(() => { profileCheck = undefined })
  return profileCheck
}

export async function authorizedRequest(path, options = {}) {
  await inspectMarker()
  if (!token) throw new Error('Sign in to continue.')
  const current = generation
  const sentToken = token
  try {
    const data = await request(path, { ...options, token: sentToken, cookies: false })
    await inspectMarker()
    if (current !== generation) throw new Error('The session changed.')
    return data
  } catch (error) {
    if (current !== generation) throw error
    if (error.status === 403 && path !== '/auth/me') void revalidateProfile()
    if (error.status === 401 && (!options.method || options.method === 'GET') && !options.signal?.aborted) {
      if (await refreshSession(false, sentToken) && current === generation) {
        const retryToken = token
        try {
          const data = await request(path, { ...options, token: retryToken, cookies: false })
          await inspectMarker()
          if (current === generation) return data
        } catch (retryError) {
          if (retryError.status === 401 && current === generation && token === retryToken) clear()
          throw retryError
        }
      }
    } else if (error.status === 401) {
      void revalidateProfile()
    }
    throw error
  }
}

async function onReturn() {
  if (document.visibilityState !== 'visible') return
  await inspectMarker()
  void revalidateProfile()
}

let initialized = false
export const session = {
  getSnapshot: () => snapshot,
  subscribe(listener) {
    listeners.add(listener)
    if (!initialized) {
      initialized = true
      window.addEventListener('storage', (event) => {
        if (event.key === markerKey || event.key === null) void inspectMarker()
      })
      document.addEventListener('visibilitychange', onReturn)
      window.addEventListener('focus', onReturn)
      void refreshSession(true)
    }
    return () => listeners.delete(listener)
  },
}
