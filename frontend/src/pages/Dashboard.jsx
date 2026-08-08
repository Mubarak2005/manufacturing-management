import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  CalendarClock,
  Hourglass,
  CheckCircle2,
  XCircle,
  PackageX,
  Search,
  Eye,
  Wrench,
  Pause,
  Factory,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import api from '../api/client'
import StatCard from '../components/ui/StatCard'
import Badge from '../components/ui/Badge'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'

const STATUS_OPTIONS = ['All', 'Planned', 'In Progress', 'Done', 'Canceled']

const CHART_COLORS = {
  area: '#4f46e5',
  areaFill: 'rgba(79, 70, 229, 0.12)',
  bar: '#10b981',
  grid: '#f1f0f5',
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [kpis, setKpis] = useState(null)
  const [phase2, setPhase2] = useState(null)
  const [mos, setMos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const loadData = async () => {
    setLoading(true)
    setError(false)
    try {
      const [kpiRes, moRes, p2Res] = await Promise.all([
        api.get('/dashboard/kpis'),
        api.get('/manufacturing-orders'),
        api.get('/dashboard/phase2').catch(() => ({ data: null })),
      ])
      setKpis(kpiRes.data)
      setMos(moRes.data)
      setPhase2(p2Res.data)
    } catch (err) {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filtered = useMemo(() => {
    return mos.filter((mo) => {
      const matchesSearch =
        !search ||
        mo.mo_number.toLowerCase().includes(search.toLowerCase()) ||
        mo.product_name?.toLowerCase().includes(search.toLowerCase()) ||
        mo.assignee?.toLowerCase().includes(search.toLowerCase())
      const matchesStatus = statusFilter === 'All' || mo.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [mos, search, statusFilter])

  if (loading) return <Loader label="Loading dashboard…" />
  if (error) return <ErrorState message="Could not load dashboard data. Is the backend running?" />

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Overview of your manufacturing operations" />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <StatCard label="Total MOs" value={kpis.total_mos} icon={ClipboardList} tone="brand" />
        <StatCard label="Planned" value={kpis.planned} icon={CalendarClock} tone="slate" />
        <StatCard label="In Progress" value={kpis.in_progress} icon={Hourglass} tone="amber" />
        <StatCard label="Completed" value={kpis.done} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Canceled" value={kpis.canceled} icon={XCircle} tone="red" />
        <StatCard label="Low Stock" value={kpis.low_stock} icon={PackageX} tone="red" />
      </div>

      {phase2 && (
        <div>
          <h2 className="text-sm font-semibold text-ink-900 mb-3 mt-2">Production (Phase 2)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            <StatCard label="Work Orders" value={phase2.total_work_orders} icon={Wrench} tone="brand" />
            <StatCard label="In Progress" value={phase2.in_progress} icon={Hourglass} tone="amber" />
            <StatCard label="Paused" value={phase2.paused} icon={Pause} tone="red" />
            <StatCard label="Completed" value={phase2.completed} icon={CheckCircle2} tone="emerald" />
            <StatCard label="Today's Output" value={phase2.todays_production.quantity} icon={PackageX} tone="brand" />
            <StatCard label="Work Centers Free" value={phase2.work_centers.filter((w) => w.status === 'Available').length + ' / ' + phase2.work_centers.length} icon={Factory} tone="emerald" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-ink-900 mb-4">Daily Production — Last 7 Days</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={phase2.weekly_production} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART_COLORS.area} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={CHART_COLORS.area} stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 8, border: '1px solid #e6e5ec', fontSize: 12 }}
                      formatter={(v) => [`${v} units`, 'Produced']}
                    />
                    <Area type="monotone" dataKey="quantity" stroke={CHART_COLORS.area} strokeWidth={2} fill="url(#prodGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-ink-900 mb-4">Operator Workload — Work Orders</h3>
              {phase2.operator_workload.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-ink-400">
                  Complete work orders to see operator workload
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={phase2.operator_workload} margin={{ top: 5, right: 10, left: -15, bottom: 0 }}>
                      <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{ borderRadius: 8, border: '1px solid #e6e5ec', fontSize: 12 }}
                        formatter={(v, name) => [v, name]}
                      />
                      <Bar dataKey="completed_work_orders" name="Completed" fill={CHART_COLORS.bar} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="active_work_orders" name="In Progress" fill={CHART_COLORS.area} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-ink-100">
          <h3 className="text-sm font-semibold text-ink-900">Manufacturing Orders</h3>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                className="input pl-8 w-52"
                placeholder="Search MO, product, assignee…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="select w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No manufacturing orders found" message="Try adjusting your search or filters." />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>MO Number</th>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Start Date</th>
                  <th>Deadline</th>
                  <th>Assignee</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((mo) => (
                  <tr key={mo.id}>
                    <td className="font-medium text-ink-900">{mo.mo_number}</td>
                    <td>{mo.product_name}</td>
                    <td>{mo.quantity}</td>
                    <td>{mo.start_date}</td>
                    <td>{mo.deadline}</td>
                    <td>{mo.assignee || '—'}</td>
                    <td>
                      <Badge label={mo.status} />
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => navigate(`/manufacturing-orders/${mo.id}`)}
                        className="btn-ghost !px-2 !py-1.5"
                      >
                        <Eye size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
