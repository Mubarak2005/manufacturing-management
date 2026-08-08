import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, MailCheck } from 'lucide-react'
import AuthLayout from '../components/layout/AuthLayout'
import api from '../api/client'

const STEPS = ['Email', 'Verify OTP', 'New password']
const RESEND_COOLDOWN = 45

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  const requestOtp = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/forgot-password', { email })
      setStep(1)
      setCooldown(RESEND_COOLDOWN)
    } catch (err) {
      setError(err.response?.data?.detail || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const resendOtp = async () => {
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/forgot-password', { email })
      setCooldown(RESEND_COOLDOWN)
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not resend code')
    } finally {
      setLoading(false)
    }
  }

  const verifyOtp = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/verify-otp', { email, otp })
      setStep(2)
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid OTP')
    } finally {
      setLoading(false)
    }
  }

  const resetPassword = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/auth/reset-password', { email, otp, new_password: newPassword })
      navigate('/login')
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not reset password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We'll walk you through it in a few quick steps">
      <div className="flex items-center gap-2 mb-6">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2 flex-1">
            <div
              className={`h-1.5 rounded-full flex-1 ${i <= step ? 'bg-brand-600' : 'bg-ink-200'}`}
            />
          </div>
        ))}
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
          {error}
        </div>
      )}

      {step === 0 && (
        <form onSubmit={requestOtp} className="space-y-4">
          <div>
            <label className="label">Email address</label>
            <input
              type="email"
              required
              className="input"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? 'Sending OTP…' : 'Send OTP'}
          </button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={verifyOtp} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-brand-50 border border-brand-100 px-3 py-2.5 text-sm text-brand-800">
            <MailCheck size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              If an account exists for <strong>{email}</strong>, a code has been sent — check your inbox.
            </span>
          </div>
          <div>
            <label className="label">Enter 6-digit OTP</label>
            <input
              required
              maxLength={6}
              autoFocus
              className="input tracking-[0.3em] text-center font-mono"
              placeholder="000000"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? 'Verifying…' : 'Verify OTP'}
          </button>
          <div className="text-center text-sm">
            <button
              type="button"
              onClick={resendOtp}
              disabled={cooldown > 0 || loading}
              className="font-medium text-brand-600 hover:text-brand-700 disabled:text-ink-300 disabled:cursor-not-allowed"
            >
              {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={resetPassword} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" />
            OTP verified. Set your new password below.
          </div>
          <div>
            <label className="label">New password</label>
            <input
              type="password"
              required
              minLength={6}
              className="input"
              placeholder="At least 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? 'Updating…' : 'Reset password'}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-ink-500">
        Remembered it?{' '}
        <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
          Back to login
        </Link>
      </p>
    </AuthLayout>
  )
}
