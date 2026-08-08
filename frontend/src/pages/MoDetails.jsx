import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Calculator, Clock, User, Calendar, FileText, Wrench } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import { Loader, ErrorState } from '../components/ui/States'

export default function MoDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [mo, setMo] = useState(null)
  const [progress, setProgress] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      setError(false)
      try {
        const { data } = await api.get(`/manufacturing-orders/${id}`)
        setMo(data)
        try {
          const p = await api.get(`/mo-progress/${id}`)
          setProgress(p.data)
        } catch {
          /* progress endpoint may be unavailable */
        }
      } catch {
        setError(true)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  if (loading) return <Loader label="Loading manufacturing order…" />
  if (error || !mo) return <ErrorState message="Could not load this manufacturing order." />

  const totalOpMinutes = mo.operations.reduce((sum, o) => sum + o.duration_minutes, 0)

  return (
    <div>
      <button onClick={() => navigate('/manufacturing-orders')} className="btn-ghost !px-2 !py-1.5 mb-4 -ml-2">
        <ArrowLeft size={15} /> Back to Manufacturing Orders
      </button>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-ink-900 tracking-tight">{mo.mo_number}</h1>
            <Badge label={mo.status} />
          </div>
          <p className="text-sm text-ink-500 mt-1">
            {mo.product_name} · Quantity {mo.quantity}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <InfoCard icon={Calendar} label="Start Date" value={mo.start_date} />
        <InfoCard icon={Calendar} label="Deadline" value={mo.deadline} />
        <InfoCard icon={User} label="Assignee" value={mo.assignee || '—'} />
        <InfoCard icon={Clock} label="Total Operation Time" value={`${totalOpMinutes} min`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="card">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-ink-100">
              <Calculator size={16} className="text-brand-600" />
              <h3 className="text-sm font-semibold text-ink-900">Required Materials</h3>
              <span className="text-xs text-ink-400 ml-auto">Auto-calculated: BOM qty × {mo.quantity} units</span>
            </div>
            <div className="table-wrap border-0 rounded-none">
              <table>
                <thead>
                  <tr>
                    <th>Material</th>
                    <th>Per Unit</th>
                    <th>×</th>
                    <th>MO Qty</th>
                    <th>=</th>
                    <th>Required</th>
                  </tr>
                </thead>
                <tbody>
                  {mo.required_materials.map((m, i) => (
                    <tr key={i}>
                      <td className="font-medium text-ink-900">{m.product_name}</td>
                      <td className="text-ink-500">{m.per_unit_quantity}</td>
                      <td className="text-ink-300">×</td>
                      <td className="text-ink-500">{mo.quantity}</td>
                      <td className="text-ink-300">=</td>
                      <td className="font-semibold text-brand-700">
                        {m.required_quantity} {m.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-ink-100">
              <Clock size={16} className="text-brand-600" />
              <h3 className="text-sm font-semibold text-ink-900">Planned Operations</h3>
              <span className="text-xs text-ink-400 ml-auto">Display only in Phase 1</span>
            </div>
            <div className="table-wrap border-0 rounded-none">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Operation</th>
                    <th>Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {mo.operations.map((o, i) => (
                    <tr key={i}>
                      <td className="text-ink-400">{i + 1}</td>
                      <td className="font-medium text-ink-900">{o.name}</td>
                      <td>{o.duration_minutes} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {progress && (
            <div className="card">
              <div className="flex items-center gap-2 px-5 py-4 border-b border-ink-100">
                <Wrench size={16} className="text-emerald-600" />
                <h3 className="text-sm font-semibold text-ink-900">Production Progress</h3>
                <Badge label={progress.progress >= 100 ? 'Complete' : `${Math.round(progress.progress)}%`} dot />
              </div>
              <div className="px-5 py-4 space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <div className="flex-1 h-2 rounded-full bg-ink-100 overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(100, progress.progress)}%` }} />
                  </div>
                  <span className="text-ink-500 w-16 text-right tabular-nums">{Math.round(progress.progress)}%</span>
                </div>
                <p className="text-xs text-ink-500">
                  {progress.completed_operations}/{progress.total_operations} operations complete
                </p>
                <div className="space-y-2">
                  {progress.steps.map((step, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg border border-ink-100 px-3.5 py-2.5">
                      <span className="text-xs font-mono text-ink-400 w-5">{i + 1}</span>
                      <span className="text-sm font-medium text-ink-900 flex-1">{step.operation}</span>
                      <div className="flex items-center gap-2">
                        <Badge label={step.status} />
                        {step.operator && <span className="text-xs text-ink-500">@ {step.operator}</span>}
                        {step.quantity_produced != null && (
                          <span className="text-xs text-ink-400">{step.quantity_produced} produced</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <Link to="/work-orders" className="block text-xs font-medium text-brand-600 hover:text-brand-700 pt-1">
                  View work orders →
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-ink-900 mb-4">Order Summary</h3>
            <dl className="space-y-3 text-sm">
              <Row label="Product" value={mo.product_name} />
              <Row label="Quantity" value={mo.quantity} />
              <Row label="Status" value={<Badge label={mo.status} />} />
              <Row label="Start Date" value={mo.start_date} />
              <Row label="Deadline" value={mo.deadline} />
              <Row label="Assignee" value={mo.assignee || '—'} />
            </dl>
          </div>

          {mo.notes && (
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-2">
                <FileText size={15} className="text-ink-400" />
                <h3 className="text-sm font-semibold text-ink-900">Notes</h3>
              </div>
              <p className="text-sm text-ink-600 leading-relaxed">{mo.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function InfoCard({ icon: Icon, label, value }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-1.5 text-ink-400 mb-1.5">
        <Icon size={13} />
        <span className="text-xs">{label}</span>
      </div>
      <p className="text-sm font-semibold text-ink-900">{value}</p>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-ink-500">{label}</dt>
      <dd className="font-medium text-ink-900">{value}</dd>
    </div>
  )
}
