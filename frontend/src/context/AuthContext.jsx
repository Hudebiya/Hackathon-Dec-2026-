import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../api/axios.js'
import { AuthContext } from './auth-context.js'

const TOKEN_KEY = 'token'
const AUTH_METHOD_KEY = 'auth-method'

function toAuthError(error) {
  const backendMessage = error?.response?.data?.message
  const message =
    typeof backendMessage === 'string' && backendMessage
      ? backendMessage
      : error?.message || 'Unable to complete the request. Please try again.'
  return new Error(message)
}

function clearWelcomeFlag() {
  try {
    window.sessionStorage.removeItem('welcomeShown')
  } catch {
    // Session storage can be unavailable in restricted browser contexts.
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => window.localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(window.localStorage.getItem(TOKEN_KEY)))
  const [hasPassword, setHasPassword] = useState(() => window.localStorage.getItem(AUTH_METHOD_KEY) !== 'google')
  const [welcomeTransitionPending, setWelcomeTransitionPending] = useState(false)
  const initialToken = useRef(token)

  useEffect(() => {
    if (!initialToken.current) return undefined
    let active = true

    const restoreUser = async () => {
      try {
        const { data } = await api.get('/auth/me')
        if (!data?.user) throw new Error(data?.message || 'Unable to restore the user session.')
        if (active) {
          setUser(data.user)
        }
      } catch (error) {
        if (active && error?.response?.status === 401) {
          window.localStorage.removeItem(TOKEN_KEY)
          window.localStorage.removeItem(AUTH_METHOD_KEY)
          setToken(null)
          setUser(null)
          setHasPassword(false)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    restoreUser()
    return () => {
      active = false
    }
  }, [])

  const saveSession = useCallback((data) => {
    if (!data?.token || !data?.user) {
      throw new Error('The server returned an invalid authentication response.')
    }
    window.localStorage.setItem(TOKEN_KEY, data.token)
    window.localStorage.setItem(AUTH_METHOD_KEY, 'password')
    setToken(data.token)
    setUser(data.user)
    setHasPassword(true)
    setWelcomeTransitionPending(true)
    return data
  }, [])

  const login = useCallback(async ({ email, password }) => {
    try {
      const { data } = await api.post('/auth/login', { email, password })
      return saveSession(data)
    } catch (error) {
      throw toAuthError(error)
    }
  }, [saveSession])

  const signup = useCallback(async ({ username, email, password, role }) => {
    try {
      const { data } = await api.post('/auth/register', { username, email, password, role })
      return saveSession(data)
    } catch (error) {
      throw toAuthError(error)
    }
  }, [saveSession])

  const loginWithToken = useCallback(async (authToken) => {
    if (!authToken) {
      window.localStorage.removeItem(TOKEN_KEY)
      window.localStorage.removeItem(AUTH_METHOD_KEY)
      setToken(null)
      setUser(null)
      setHasPassword(false)
      setWelcomeTransitionPending(false)
      setLoading(false)
      throw new Error('Authentication token is missing.')
    }

    window.localStorage.setItem(TOKEN_KEY, authToken)
    window.localStorage.setItem(AUTH_METHOD_KEY, 'google')
    setToken(authToken)
    setHasPassword(false)
    setLoading(true)

    try {
      const { data } = await api.get('/auth/me')
      if (!data?.user) throw new Error(data?.message || 'Unable to load the user session.')
      setUser(data.user)
      setWelcomeTransitionPending(true)
      clearWelcomeFlag()
      return data.user
    } catch (error) {
      if (error?.response?.status === 401) {
        window.localStorage.removeItem(TOKEN_KEY)
        window.localStorage.removeItem(AUTH_METHOD_KEY)
        setToken(null)
        setUser(null)
        setHasPassword(false)
      }
      setWelcomeTransitionPending(false)
      throw toAuthError(error)
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    let requestError
    try {
      await api.post('/auth/logout')
    } catch (error) {
      requestError = toAuthError(error)
    } finally {
      window.localStorage.removeItem(TOKEN_KEY)
      window.localStorage.removeItem(AUTH_METHOD_KEY)
      setToken(null)
      setUser(null)
      setHasPassword(false)
      setWelcomeTransitionPending(false)
      setLoading(false)
      clearWelcomeFlag()
    }
    if (requestError) throw requestError
  }, [])

  const completeWelcomeTransition = useCallback(() => {
    setWelcomeTransitionPending(false)
  }, [])

  const updateUser = useCallback((updatedUser) => {
    if (!updatedUser || typeof updatedUser !== 'object') {
      throw new Error('The server returned an invalid user profile.')
    }
    setUser((currentUser) => currentUser ? { ...currentUser, ...updatedUser } : currentUser)
  }, [])

  const value = useMemo(
    () => ({
      user,
      hasPassword,
      token,
      loading,
      welcomeTransitionPending,
      login,
      signup,
      loginWithToken,
      logout,
      updateUser,
      completeWelcomeTransition,
    }),
    [user, hasPassword, token, loading, welcomeTransitionPending, login, signup, loginWithToken, logout, updateUser, completeWelcomeTransition]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
