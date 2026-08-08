import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, MailCheck } from 'lucide-react'
import AuthLayout from '../components/layout/AuthLayout'
import { useAuth } from '../context/AuthContext'

// Admin accounts can't be created through public signup — see backend/app/routers/auth.py
const ROLES = ['Operator', 'Manufacturing Manager', 'Inventory Manager']

const RESEND_COOLDOWN = 45

export default function Signup() {
  const { requestSignupOtp, verifySignupOtp, resendSignupOtp, loading } = useAuth()
  const navigate = useNavigate()

  const [step, setStep] = useState(0) // 0 = details, 1 = verify OTP
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'Operator' })
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  const handleDetailsSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }
    const res = await requestSignupOtp(form)
    if (res.success) {
      setStep(1)
      setCooldown(RESEND_COOLDOWN)
    } else {
      setError(res.message)
    }
  }

  const handleVerifySubmit = async (e) => {
    e.preventDefault()
    setError('')
    const res = await verifySignupOtp(form.email, otp)
    if (res.success) navigate('/dashboard')
    else setError(res.message)
  }

  const handleResend = async () => {
    setError('')
    setInfo('')
    const res = await resendSignupOtp(form.email)
    if (res.success) {
      setInfo(res.message)
      setCooldown(RESEND_COOLDOWN)
    } else {
      setError(res.message)
    }
  }

  return (
    <AuthLayout
      title={step === 0 ? 'Create your account' : 'Verify your email'}
      subtitle={
        step === 0
          ? 'Set up access to the manufacturing workspace'
          : `We sent a 6-digit code to ${form.email}`
      }
    >
      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
          {error}
        </div>
      )}
      {info && (
        <div className="mb-4 flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2.5 text-sm text-emerald-800">
          <MailCheck size={16} className="mt-0.5 flex-shrink-0" />
          {info}
        </div>
      )}

      {step === 0 && (
        <form onSubmit={handleDetailsSubmit} className="space-y-4">
          <div>
            <label className="label">Full name</label>
            <input
              required
              className="input"
              placeholder="Jordan Lee"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              required
              className="input"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <p className="mt-1 text-xs text-ink-400">
              You'll need access to this inbox — we'll email a code to confirm it's really you.
            </p>
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              required
              className="input"
              placeholder="At least 6 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              className="select"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? 'Sending code…' : 'Send verification code'}
          </button>
        </form>
      )}

      {step === 1 && (
        <form onSubmit={handleVerifySubmit} className="space-y-4">
          <div>
            <label className="label">Enter 6-digit code</label>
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
          <button type="submit" className="btn-primary w-full" disabled={loading || otp.length !== 6}>
            {loading ? 'Verifying…' : 'Verify & create account'}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={() => {
                setStep(0)
                setOtp('')
                setError('')
                setInfo('')
              }}
              className="text-ink-500 hover:text-ink-700"
            >
              ← Edit details
            </button>
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0}
              className="font-medium text-brand-600 hover:text-brand-700 disabled:text-ink-300 disabled:cursor-not-allowed"
            >
              {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
            </button>
          </div>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-ink-500">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
          Log in
        </Link>
      </p>
    </AuthLayout>
  )
}
