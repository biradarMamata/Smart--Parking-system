import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, AUTH_SESSION_INVALIDATED_EVENT } from '../lib/api'
import { AuthContext } from './auth'


export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('smart-parking-token')))
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    const invalidateSession = () => {
      setUser(null)
      setSessionError('Your session is invalid or has expired. Please sign in again.')
    }
    window.addEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidateSession)
    return () => window.removeEventListener(AUTH_SESSION_INVALIDATED_EVENT, invalidateSession)
  }, [])

  useEffect(() => {
    if (!localStorage.getItem('smart-parking-token')) return
    api.get('/auth/me')
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch((error) => {
        if (error.status !== 401) {
          setSessionError(`Could not restore your saved session: ${error.message}. Please sign in again when the service is available.`)
        }
      })
      .finally(() => setLoading(false))
  }, [])

  const authenticate = useCallback(async (endpoint, credentials) => {
    const result = await api.post(endpoint, credentials)
    localStorage.setItem('smart-parking-token', result.token)
    setUser(result.user)
    setSessionError('')
    return result.user
  }, [])

  const login = useCallback((credentials) => authenticate('/auth/login', credentials), [authenticate])
  const register = useCallback((credentials) => authenticate('/auth/register', credentials), [authenticate])
  const logout = useCallback(() => {
    localStorage.removeItem('smart-parking-token')
    setUser(null)
    setSessionError('')
  }, [])
  const updateUser = useCallback((currentUser) => setUser(currentUser), [])

  const value = useMemo(() => ({
    user, loading, sessionError, login, register, logout, updateUser,
  }), [user, loading, sessionError, login, register, logout, updateUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
