import { createContext, useContext, useState, useCallback } from 'react'
import api from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('erp_user')
    return stored ? JSON.parse(stored) : null
  })
  const [loading, setLoading] = useState(false)

  const persistSession = (token, userData) => {
    localStorage.setItem('erp_token', token)
    localStorage.setItem('erp_user', JSON.stringify(userData))
    setUser(userData)
  }

  const login = useCallback(async (email, password) => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', { email, password })
      persistSession(data.access_token, data.user)
      return { success: true }
    } catch (err) {
      return { success: false, message: err.response?.data?.detail || 'Login failed' }
    } finally {
      setLoading(false)
    }
  }, [])

  // Step 1: submit signup details -> server emails a 6-digit OTP.
  // Nothing is saved to the account database yet.
  const requestSignupOtp = useCallback(async (payload) => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/signup', payload)
      return { success: true, message: data.message }
    } catch (err) {
      return { success: false, message: err.response?.data?.detail || 'Signup failed' }
    } finally {
      setLoading(false)
    }
  }, [])

  // Step 2: submit the OTP that was emailed -> account is created only now,
  // and the response logs the user straight in.
  const verifySignupOtp = useCallback(async (email, otp) => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/verify-signup-otp', { email, otp })
      persistSession(data.access_token, data.user)
      return { success: true }
    } catch (err) {
      return { success: false, message: err.response?.data?.detail || 'Verification failed' }
    } finally {
      setLoading(false)
    }
  }, [])

  const resendSignupOtp = useCallback(async (email) => {
    try {
      const { data } = await api.post('/auth/resend-signup-otp', { email })
      return { success: true, message: data.message }
    } catch (err) {
      return { success: false, message: err.response?.data?.detail || 'Could not resend code' }
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('erp_token')
    localStorage.removeItem('erp_user')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, login, requestSignupOtp, verifySignupOtp, resendSignupOtp, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
