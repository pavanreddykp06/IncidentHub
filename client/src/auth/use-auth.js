import { useSyncExternalStore } from 'react'
import { session } from './session'

export function useAuth() {
  return useSyncExternalStore(session.subscribe, session.getSnapshot)
}
