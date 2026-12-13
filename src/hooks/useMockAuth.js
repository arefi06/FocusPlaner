import { useCallback, useState } from 'react'
import {
  clearDemoSession,
  createDemoSession,
  loadDemoSession,
  saveDemoSession,
} from '../mockAuth'

export function useMockAuth() {
  const [user, setUser] = useState(() => loadDemoSession())

  const signIn = useCallback((profile) => {
    const session = createDemoSession(profile)
    const persisted = saveDemoSession(session)
    setUser(session)
    return { persisted }
  }, [])

  const signOut = useCallback(() => {
    clearDemoSession()
    setUser(null)
  }, [])

  return { user, signIn, signOut }
}
