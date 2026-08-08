import { useAuth } from '../context/AuthContext'
import { PageHeader } from '../components/ui/States'
import { Mail, Shield, Calendar } from 'lucide-react'

export default function Profile() {
  const { user } = useAuth()
  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div>
      <PageHeader title="Profile" subtitle="Your account details" />
      <div className="card p-6 max-w-lg">
        <div className="flex items-center gap-4 pb-6 border-b border-ink-100">
          <div className="h-16 w-16 rounded-full bg-brand-600 text-white flex items-center justify-center text-xl font-semibold">
            {initials}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-ink-900">{user?.name}</h3>
            <p className="text-sm text-ink-500">{user?.role}</p>
          </div>
        </div>
        <div className="pt-5 space-y-4">
          <div className="flex items-center gap-3 text-sm">
            <Mail size={16} className="text-ink-400" />
            <span className="text-ink-500">Email</span>
            <span className="ml-auto font-medium text-ink-800">{user?.email}</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Shield size={16} className="text-ink-400" />
            <span className="text-ink-500">Role</span>
            <span className="ml-auto font-medium text-ink-800">{user?.role}</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Calendar size={16} className="text-ink-400" />
            <span className="text-ink-500">Member since</span>
            <span className="ml-auto font-medium text-ink-800">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
