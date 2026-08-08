import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, User, Play, CheckCircle2, Clock, Package } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

export default function Operators() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'Admin'
  const isOperator = user?.role === 'Operator'

  const [users, setUsers] = useState([])
  const [wos, setWos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const [userRes, woRes] = await Promise.all([
        isAdmin
          ? api.get('/auth/users').catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        api.get('/work-orders'),
      ])
      setUsers(userRes.data || [])
      setWos(woRes.data)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const ops = useMemo(() => {
    if (isAdmin) return users.filter((u) => u.role === 'Operator')
    if (isOperator && user) return [{ id: user.id, name: user.name, email: user.email, role: 'Operator' }]
    // Manager/Inventory Manager: build operator list from WO assignments
    const seen = new Map()
    for (const w of wos) {
      if (w.operator_id && w.operator_name && !seen.has(w.operator_id)) {
        seen.set(w.operator_id, { id: w.operator_id, name: w.operator_name })
      }
    }
    return [...seen.values()]
  }, [isAdmin, isOperator, users, wos, user])

  const workload = useMemo(() => {
    const stats = new Map()
    for (const op of ops) {
      stats.set(op.id, {
        active: 0,
        paused: 0,
        completed: 0,
        produced: 0,
        rejected: 0,
        lastWo: null,
      })
    }
    for (const w of wos) {
      const s = stats.get(w.operator_id)
      if (!s) continue
      if (w.status === 'In Progress') s.active += 1
      else if (w.status === 'Paused') s.paused += 1
      else if (w.status === 'Completed') {
        s.completed += 1
        s.produced += w.quantity_produced || 0
        s.rejected += w.quantity_rejected || 0
      }
      if (!s.lastWo || w.updated_at > s.lastWo) s.lastWo = w.updated_at
    }
    return stats
  }, [ops, wos])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return ops.filter((o) => !q || o.name.toLowerCase().includes(q) || o.email?.toLowerCase().includes(q))
  }, [ops, search])

  if (loading) return <Loader />
  if (error) return <ErrorState message="Could not load operators." />

  return (
    <div>
      <PageHeader
        title="Operators"
        subtitle={
          isOperator
            ? 'Your production workspace — execute your assigned work orders'
            : 'Track operator assignments and production performance'
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <input
            className="input pl-8"
            placeholder="Search operators…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={User} title="No operators found" message="Assign work orders to see operator performance appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((op) => {
            const s = workload.get(op.id) || { active: 0, paused: 0, completed: 0, produced: 0, rejected: 0 }
            const myWos = wos.filter((w) => w.operator_id === op.id)
            const total = myWos.length
            const progress = total > 0 ? Math.round(((s.completed || 0) / total) * 100) : 0
            return (
              <div key={op.id} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0">
                      <User size={20} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-ink-900">{op.name}</h3>
                      {op.email && <p className="text-xs text-ink-500">{op.email}</p>}
                    </div>
                  </div>
                  <Badge label="Operator" />
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-ink-50 py-2.5">
                    <p className="text-lg font-bold text-ink-900">{total}</p>
                    <p className="text-[10px] uppercase tracking-wide text-ink-500">Assigned</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 py-2.5">
                    <p className="text-lg font-bold text-amber-800">{(s.active || 0) + (s.paused || 0)}</p>
                    <p className="text-[10px] uppercase tracking-wide text-amber-700">Active</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 py-2.5">
                    <p className="text-lg font-bold text-emerald-800">{s.completed || 0}</p>
                    <p className="text-[10px] uppercase tracking-wide text-emerald-700">Done</p>
                  </div>
                  <div className="rounded-lg bg-brand-50 py-2.5">
                    <p className="text-lg font-bold text-brand-700">{s.produced || 0}</p>
                    <p className="text-[10px] uppercase tracking-wide text-brand-600">Produced</p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="text-[11px] text-ink-500 mt-1.5">{progress}% of assigned work orders completed</p>
                </div>

                <div className="mt-3 pt-3 border-t border-ink-100 flex items-center justify-between text-xs text-ink-500">
                  <span className="flex items-center gap-1">
                    <Package size={12} /> {s.rejected || 0} rejected
                  </span>
                  {(isAdmin || isOperator) && (
                    <button
                      className="font-medium text-brand-600 hover:text-brand-700 flex items-center gap-1"
                      onClick={() => navigate('/work-orders')}
                    >
                      {isOperator ? 'My Work Orders' : 'View Work Orders'}
                      <Clock size={12} />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {!isAdmin && ops.length > 0 && (
        <div className="mt-6 flex items-center gap-2 rounded-lg bg-brand-50 border border-brand-100 px-4 py-3 text-sm text-brand-800">
          <Play size={16} />
          <span>
            Assign an operator to a work order from the <b>Work Orders</b> page to see their stats here. Operators can
            only see themselves; admins see all operators.
          </span>
        </div>
      )}
    </div>
  )
}
