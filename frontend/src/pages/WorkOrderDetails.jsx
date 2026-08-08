import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Clock,
  Factory,
  User,
  Target,
  ListChecks,
  ClipboardCheck,
} from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import { Loader, ErrorState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

function formatDuration(min) {
  if (!min && min !== 0) return '—'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function fmtTime(iso) {
  if (!iso) return '—'
  return new Date(iso + (iso.endsWith('Z') ? '' : 'Z')).toLocaleString()
}

export default function WorkOrderDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const canManage = ['Admin', 'Manufacturing Manager'].includes(user?.role)
  const isOperator = user?.role === 'Operator'

  const [wo, setWo] = useState(null)
  const [mo, setMo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [completeForm, setCompleteForm] = useState({ quantity_produced: '', quantity_rejected: '', notes: '' })
  const [completeModal, setCompleteModal] = useState(false)
  const [formError, setFormError] = useState('')

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const woRes = await api.get(`/work-orders/${id}`)
      setWo(woRes.data)
      try {
        const moRes = await api.get(`/manufacturing-orders/${woRes.data.mo_id}`)
        setMo(moRes.data)
      } catch {
        /* ignore */
      }
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [id])

  useEffect(() => {
    if (!wo || wo.status !== 'In Progress') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [wo?.status])

  const elapsedLive = useMemo(() => {
    if (!wo || wo.status !== 'In Progress' || !wo.started_at) return null
    let ms = now - new Date(wo.started_at).getTime()
    for (const w of wo.paused_windows || []) {
      if (!w.resumed_at) continue
      ms -= new Date(w.resumed_at).getTime() - new Date(w.paused_at).getTime()
    }
    return Math.max(0, ms)
  }, [wo, now])

  const totalPausedMs = useMemo(() => {
    if (!wo) return 0
    return (wo.paused_windows || []).reduce((acc, w) => {
      if (w.resumed_at) acc += new Date(w.resumed_at).getTime() - new Date(w.paused_at).getTime()
      return acc
    }, 0)
  }, [wo])

  if (loading) return <Loader />
  if (error || !wo) return <ErrorState message="Could not load this work order." />

  const isMyWo = isOperator && wo.operator_id === user?.id
  const effectiveCompleteQty = Number(completeForm.quantity_produced) || 0
  const effectiveRejectQty = Number(completeForm.quantity_rejected) || 0

  const canAct = (action) => {
    if (isOperator && !isMyWo) return false
    if (action === 'start' && !['Pending', 'Paused'].includes(wo.status)) return false
    if (action === 'pause' && wo.status !== 'In Progress') return false
    if (action === 'resume' && wo.status !== 'Paused') return false
    if (action === 'complete' && !['In Progress', 'Paused'].includes(wo.status)) return false
    return true
  }

  const doAction = async (action) => {
    setBusy(true)
    setFormError('')
    try {
      if (action === 'complete') {
        await api.post(`/work-orders/${wo.id}/complete`, {
          quantity_produced: effectiveCompleteQty,
          quantity_rejected: effectiveRejectQty,
          notes: completeForm.notes || undefined,
        })
        setCompleteModal(false)
      } else {
        await api.post(`/work-orders/${wo.id}/${action}`)
      }
      load()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not complete this action')
    } finally {
      setBusy(false)
    }
  }

  const openComplete = () => {
    setCompleteForm({
      quantity_produced: String(wo.quantity_produced ?? ''),
      quantity_rejected: String(wo.quantity_rejected ?? ''),
      notes: wo.notes || '',
    })
    setFormError('')
    setCompleteModal(true)
  }

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <button className="btn-ghost !px-2 !py-1.5 -ml-2" onClick={() => navigate('/work-orders')}>
              <ArrowLeft size={16} />
            </button>
            Work Order {wo.wo_number}
          </span>
        }
        subtitle={`${mo?.product_name || wo.product_name} · ${wo.operation_name} · ${mo?.mo_number || ''}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status + timer */}
          <div className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Badge label={wo.status} />
                <span className="text-sm text-ink-500">MO {wo.mo_number}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {canAct('start') && (
                  <button className="btn-primary" disabled={busy} onClick={() => doAction('start')}>
                    <Play size={15} /> Start
                  </button>
                )}
                {canAct('pause') && (
                  <button className="btn-secondary" disabled={busy} onClick={() => doAction('pause')}>
                    <Pause size={15} /> Pause
                  </button>
                )}
                {canAct('resume') && (
                  <button className="btn-primary" disabled={busy} onClick={() => doAction('resume')}>
                    <RotateCcw size={15} /> Resume
                  </button>
                )}
                {canAct('complete') && (
                  <button className="btn-emerald" disabled={busy} onClick={openComplete}>
                    <CheckCircle2 size={15} /> Complete
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-ink-50 p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  <Clock size={12} /> Elapsed Time
                </p>
                <p className="mt-1.5 text-xl font-bold text-ink-900 tabular-nums">
                  {elapsedLive ? `${Math.floor(elapsedLive / 3600000)}:${String(Math.floor((elapsedLive % 3600000) / 60000)).padStart(2, '0')}:${String(Math.floor((elapsedLive % 60000) / 1000)).padStart(2, '0')}` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-ink-50 p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  <Target size={12} /> Planned Duration
                </p>
                <p className="mt-1.5 text-xl font-bold text-ink-900">{formatDuration(wo.planned_duration_minutes)}</p>
              </div>
              <div className="rounded-xl bg-ink-50 p-4 col-span-2 sm:col-span-1">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  <ListChecks size={12} /> Actual Duration
                </p>
                <p className="mt-1.5 text-xl font-bold text-ink-900">{formatDuration(wo.actual_duration_minutes)}</p>
                {totalPausedMs > 0 && (
                  <p className="mt-1 text-xs text-ink-500">
                    ({Math.round(totalPausedMs / 60000)} min paused, excluded)
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Production output */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-ink-900 mb-4">Production Output</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Quantity Produced</p>
                <p className="mt-1.5 text-2xl font-bold text-emerald-800">{wo.quantity_produced ?? 0}</p>
              </div>
              <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">Quantity Rejected</p>
                <p className="mt-1.5 text-2xl font-bold text-red-700">{wo.quantity_rejected ?? 0}</p>
              </div>
            </div>
            {wo.notes && (
              <div className="mt-4 rounded-lg bg-ink-50 border border-ink-100 px-4 py-3 text-sm text-ink-600">
                <span className="font-semibold text-ink-800">Notes: </span>
                {wo.notes}
              </div>
            )}
          </div>

          {/* Pause history */}
          {(wo.paused_windows || []).length > 0 && (
            <div className="card p-6">
              <h3 className="text-sm font-semibold text-ink-900 mb-3">Pause History</h3>
              <div className="space-y-2">
                {wo.paused_windows.map((w, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <Pause size={14} className="text-amber-600" />
                    <span className="text-ink-500">{fmtTime(w.paused_at)}</span>
                    <span className="text-ink-300">→</span>
                    <span className="text-ink-500">{w.resumed_at ? fmtTime(w.resumed_at) : 'not yet resumed'}</span>
                    {w.resumed_at && (
                      <span className="text-xs text-ink-400">
                        ({Math.round((new Date(w.resumed_at).getTime() - new Date(w.paused_at).getTime()) / 60000)} min)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="card p-6 space-y-4">
            <h3 className="text-sm font-semibold text-ink-900">Details</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2.5 text-ink-600">
                <ClipboardCheck size={15} className="text-ink-400" />
                <span>Operation <b className="text-ink-900">{wo.operation_name}</b> (#{wo.operation_sequence})</span>
              </div>
              <div className="flex items-center gap-2.5 text-ink-600">
                <Factory size={15} className="text-ink-400" />
                <span>{wo.work_center_name || 'No work center assigned'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-ink-600">
                <User size={15} className="text-ink-400" />
                <span>{wo.operator_name || 'No operator assigned'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-ink-600">
                <Clock size={15} className="text-ink-400" />
                <span>Started {fmtTime(wo.started_at)}</span>
              </div>
              <div className="flex items-center gap-2.5 text-ink-600">
                <Clock size={15} className="text-ink-400" />
                <span>Ended {fmtTime(wo.ended_at)}</span>
              </div>
            </div>
            {mo && (
              <div className="pt-3 border-t border-ink-100">
                <button
                  className="w-full btn-ghost !justify-center"
                  onClick={() => navigate(`/manufacturing-orders/${mo.id}`)}
                >
                  View Manufacturing Order {mo.mo_number}
                </button>
              </div>
            )}
          </div>

          {/* MO order sequence */}
          {mo && (
            <div className="card p-6">
              <h3 className="text-sm font-semibold text-ink-900 mb-3">MO Sequence</h3>
              <div className="space-y-2">
                {(mo.operations || []).map((op) => (
                  <div
                    key={op.sequence}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                      op.name === wo.operation_name ? 'border-brand-200 bg-brand-50 text-brand-800' : 'border-ink-100 text-ink-500'
                    }`}
                  >
                    <span className="text-xs font-mono w-5">{op.sequence}</span>
                    <span className="font-medium">{op.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Complete modal */}
      {completeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="fixed inset-0 bg-ink-950/50 backdrop-blur-[2px]" onClick={() => setCompleteModal(false)} />
          <div className="relative w-full max-w-md card p-6 animate-slideUp" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-ink-900">Complete Work Order {wo.wo_number}</h3>
            <p className="text-sm text-ink-500 mt-1">Record the output of this operation.</p>
            {formError && (
              <div className="mt-3 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{formError}</div>
            )}
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Quantity Produced</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={completeForm.quantity_produced}
                    onChange={(e) => setCompleteForm({ ...completeForm, quantity_produced: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Quantity Rejected</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={completeForm.quantity_rejected}
                    onChange={(e) => setCompleteForm({ ...completeForm, quantity_rejected: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">Notes</label>
                <textarea rows={2} className="input" value={completeForm.notes} onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })} />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setCompleteModal(false)} disabled={busy}>
                Cancel
              </button>
              <button className="btn-primary" disabled={busy} onClick={() => doAction('complete')}>
                {busy ? 'Completing…' : 'Complete Work Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
