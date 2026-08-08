import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  Play,
  Pause,
  CheckCircle2,
  ListChecks,
  Users,
  Factory,
  X,
} from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const WO_STATUSES = ['All', 'Pending', 'In Progress', 'Paused', 'Completed']
const ACTIONS = ['Pending', 'In Progress', 'Paused', 'Completed']

function formatDuration(min) {
  if (!min && min !== 0) return '—'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export default function WorkOrders() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const canManage = ['Admin', 'Manufacturing Manager'].includes(user?.role)
  const isOperator = user?.role === 'Operator'

  const [wos, setWos] = useState([])
  const [mos, setMos] = useState([])
  const [operators, setOperators] = useState([])
  const [allUsers, setAllUsers] = useState([])
  const [workCenters, setWorkCenters] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [operatorFilter, setOperatorFilter] = useState('')
  const [wcFilter, setWcFilter] = useState('')
  const [assigningWo, setAssigningWo] = useState(null)
  const [assignForm, setAssignForm] = useState({ operator_id: '', work_center_id: '' })
  const [assigning, setAssigning] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [generateModal, setGenerateModal] = useState(false)
  const [generateTarget, setGenerateTarget] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [actionLoading, setActionLoading] = useState(null)

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const [woRes, moRes, userRes, wcRes] = await Promise.all([
        api.get('/work-orders'),
        api.get('/manufacturing-orders'),
        api.get('/auth/users').catch(() => ({ data: [] })),
        api.get('/work-centers'),
      ])
      setWos(woRes.data)
      setMos(moRes.data)
      setWorkCenters(wcRes.data)
      // /auth/users is admin-only; if unavailable, build operator list from WO assignments and known names
      setAllUsers(userRes?.data || [])
      let ops = []
      const seen = new Map()
      if (userRes?.data?.length) {
        for (const u of userRes.data) if (u.role === 'Operator') seen.set(u.id, u)
      }
      for (const w of woRes.data) {
        if (w.operator_id && w.operator_name && !seen.has(w.operator_id)) {
          seen.set(w.operator_id, { id: w.operator_id, name: w.operator_name })
        }
      }
      if (isOperator && user?.id) {
        seen.set(user.id, { id: user.id, name: user.name })
      }
      setOperators([...seen.values()])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(() => {
    return wos.filter((wo) => {
      const q = search.toLowerCase()
      const matchesSearch =
        !q ||
        wo.wo_number.toLowerCase().includes(q) ||
        wo.mo_number?.toLowerCase().includes(q) ||
        wo.product_name?.toLowerCase().includes(q) ||
        wo.operation_name?.toLowerCase().includes(q) ||
        wo.operator_name?.toLowerCase().includes(q)
      const matchesStatus = statusFilter === 'All' || wo.status === statusFilter
      const matchesOperator = !operatorFilter || wo.operator_id === operatorFilter
      const matchesWc = !wcFilter || wo.work_center_id === wcFilter
      return matchesSearch && matchesStatus && matchesOperator && matchesWc
    })
  }, [wos, search, statusFilter, operatorFilter, wcFilter])

  const canAct = (wo, action) => {
    // Operators may only act on work orders assigned to them
    if (isOperator && wo.operator_id !== user?.id) return false
    if (action === 'start' && !['Pending', 'Paused'].includes(wo.status)) return false
    if (action === 'pause' && wo.status !== 'In Progress') return false
    if (action === 'resume' && wo.status !== 'Paused') return false
    if (action === 'complete' && !['In Progress', 'Paused'].includes(wo.status)) return false
    return true
  }

  const doAction = async (wo, action) => {
    setActionLoading(wo.id)
    try {
      await api.post(`/work-orders/${wo.id}/${action}`)
      load()
    } finally {
      setActionLoading(null)
    }
  }

  const openAssign = (wo) => {
    setAssigningWo(wo)
    setAssignForm({ operator_id: wo.operator_id || '', work_center_id: wo.work_center_id || '' })
  }

  const submitAssign = async (e) => {
    e.preventDefault()
    setAssigning(true)
    try {
      await api.post(`/work-orders/${assigningWo.id}/assign`, {
        operator_id: assignForm.operator_id || undefined,
        work_center_id: assignForm.work_center_id || undefined,
      })
      setAssigningWo(null)
      load()
    } finally {
      setAssigning(false)
    }
  }

  const openGenerate = (mo) => {
    setGenerateTarget(mo)
    setGenError('')
    setGenerateModal(true)
  }

  const submitGenerate = async () => {
    setGenerating(true)
    setGenError('')
    try {
      await api.post(`/work-orders/generate/${generateTarget.id}`)
      setGenerateModal(false)
      load()
    } catch (err) {
      setGenError(err.response?.data?.detail || 'Could not generate work orders')
    } finally {
      setGenerating(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/work-orders/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } finally {
      setDeleting(false)
    }
  }

  // Work orders whose MOs have no generated WOs yet (Pending/Planned/In Progress MOs)
  const generatedMoIds = useMemo(() => new Set(wos.map((w) => w.mo_id)), [wos])
  const generateableMos = useMemo(
    () =>
      mos.filter(
        (mo) =>
          !generatedMoIds.has(mo.id) &&
          !['Done', 'Canceled'].includes(mo.status) &&
          (mo.operations || []).length > 0,
      ),
    [mos, generatedMoIds],
  )

  return (
    <div>
      <PageHeader
        title="Work Orders"
        subtitle="Execute manufacturing operations — start, pause, and complete work with timers and output tracking"
        actions={
          canManage && (
            <button className="btn-primary" onClick={() => setGenerateModal(true)}>
              <Plus size={16} /> Generate Work Orders
            </button>
          )
        }
      />

      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-4 border-b border-ink-100">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              className="input pl-8"
              placeholder="Search WO, MO, product, operation, operator…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            {WO_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Statuses' : s}
              </option>
            ))}
          </select>
          <select
            className="select w-full sm:w-40"
            value={operatorFilter}
            onChange={(e) => setOperatorFilter(e.target.value)}
          >
            <option value="">All Operators</option>
            {operators.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <select className="select w-full sm:w-44" value={wcFilter} onChange={(e) => setWcFilter(e.target.value)}>
            <option value="">All Work Centers</option>
            {workCenters.map((wc) => (
              <option key={wc.id} value={wc.id}>
                {wc.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load work orders." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No work orders found"
            message={wos.length === 0 ? 'Generate work orders from a manufacturing order to start tracking production.' : 'Try adjusting your filters.'}
            action={
              wos.length === 0 && canManage && generateableMos.length > 0 ? (
                <button className="btn-primary" onClick={() => setGenerateModal(true)}>
                  <Plus size={16} /> Generate Work Orders
                </button>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>WO Number</th>
                  <th>MO</th>
                  <th>Product</th>
                  <th>Operation</th>
                  <th>Assigned</th>
                  <th>Work Center</th>
                  <th>Produced</th>
                  <th>Planned / Actual</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((wo) => (
                  <tr key={wo.id}>
                    <td className="font-medium text-ink-900">{wo.wo_number}</td>
                    <td>{wo.mo_number}</td>
                    <td>{wo.product_name}</td>
                    <td className="text-ink-900">{wo.operation_name}</td>
                    <td>{wo.operator_name || <span className="text-ink-400">—</span>}</td>
                    <td>{wo.work_center_name || <span className="text-ink-400">—</span>}</td>
                    <td>
                      <span className="text-ink-900">{wo.quantity_produced ?? 0}</span>
                      {wo.quantity_rejected > 0 && (
                        <span className="text-red-600 text-xs ml-1">({wo.quantity_rejected} rej.)</span>
                      )}
                    </td>
                    <td className="text-xs">
                      <span>{formatDuration(wo.planned_duration_minutes)}</span>
                      <span className="text-ink-400"> / </span>
                      <span className={wo.actual_duration_minutes ? 'text-ink-900' : 'text-ink-400'}>
                        {formatDuration(wo.actual_duration_minutes)}
                      </span>
                    </td>
                    <td><Badge label={wo.status} /></td>
                    <td>
                      <div className="flex justify-end gap-1">
                        {canAct(wo, 'start') && (
                          <button
                            className="btn-ghost !px-2 !py-1.5 text-emerald-700"
                            title="Start"
                            disabled={actionLoading === wo.id}
                            onClick={() => doAction(wo, 'start')}
                          >
                            <Play size={15} />
                          </button>
                        )}
                        {canAct(wo, 'pause') && (
                          <button
                            className="btn-ghost !px-2 !py-1.5 text-amber-700"
                            title="Pause"
                            disabled={actionLoading === wo.id}
                            onClick={() => doAction(wo, 'pause')}
                          >
                            <Pause size={15} />
                          </button>
                        )}
                        {canAct(wo, 'resume') && (
                          <button
                            className="btn-ghost !px-2 !py-1.5 text-emerald-700"
                            title="Resume"
                            disabled={actionLoading === wo.id}
                            onClick={() => doAction(wo, 'resume')}
                          >
                            <Play size={15} />
                          </button>
                        )}
                        {canAct(wo, 'complete') && (
                          <button
                            className="btn-ghost !px-2 !py-1.5 text-emerald-700"
                            title="Complete"
                            disabled={actionLoading === wo.id}
                            onClick={() => doAction(wo, 'complete')}
                          >
                            <CheckCircle2 size={15} />
                          </button>
                        )}
                        <button className="btn-ghost !px-2 !py-1.5" title="Details" onClick={() => navigate(`/work-orders/${wo.id}`)}>
                          <Eye size={15} />
                        </button>
                        {canManage && wo.status !== 'Completed' && wo.status !== 'In Progress' && (
                          <>
                            <button className="btn-ghost !px-2 !py-1.5" title="Assign" onClick={() => openAssign(wo)}>
                              <Users size={15} />
                            </button>
                            <button
                              className="btn-ghost !px-2 !py-1.5 hover:!bg-red-50 hover:!text-red-600"
                              title="Delete"
                              onClick={() => setDeleteTarget(wo)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generate modal */}
      <Modal
        open={generateModal}
        onClose={() => setGenerateModal(false)}
        title="Generate Work Orders"
        subtitle="One work order is created per operation in the MO's BOM"
      >
        {genError && <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700 mb-4">{genError}</div>}
        {generateableMos.length === 0 ? (
          <div className="py-8 text-center text-sm text-ink-500">
            <ListChecks size={28} className="mx-auto text-ink-400 mb-2" />
            No manufacturing orders need work orders right now. WOs are generated once per MO from its BOM operations.
          </div>
        ) : (
          <div className="space-y-2">
            {generateableMos.map((mo) => (
              <button
                key={mo.id}
                className="w-full flex items-center justify-between gap-3 rounded-lg border border-ink-100 px-4 py-3 text-left hover:bg-ink-50 hover:border-brand-200 transition-colors disabled:opacity-60"
                disabled={generating}
                onClick={() => {
                  setGenerateTarget(mo)
                  setGenerating(true)
                  setGenError('')
                  api
                    .post(`/work-orders/generate/${mo.id}`)
                    .then(() => {
                      setGenerateModal(false)
                      load()
                    })
                    .catch((err) => setGenError(err.response?.data?.detail || 'Could not generate work orders'))
                    .finally(() => setGenerating(false))
                }}
              >
                <span className="flex items-center gap-3">
                  <span className="h-9 w-9 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                    <ListChecks size={17} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink-900">{mo.mo_number}</span>
                    <span className="block text-xs text-ink-500">{mo.product_name} · {mo.quantity} units</span>
                  </span>
                </span>
                <span className="text-xs text-ink-500">
                  {(mo.operations || []).length} operation{(mo.operations || []).length !== 1 ? 's' : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Assign modal */}
      <Modal
        open={!!assigningWo}
        onClose={() => setAssigningWo(null)}
        title={`Assign Work Order ${assigningWo?.wo_number}`}
        subtitle="Choose who performs the work and where"
      >
        <form onSubmit={submitAssign} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Operator</label>
              <select
                className="select"
                value={assignForm.operator_id}
                onChange={(e) => setAssignForm({ ...assignForm, operator_id: e.target.value })}
              >
                <option value="">Unassigned…</option>
                {(allUsers.length ? allUsers : operators).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.role === 'Operator' ? 'Operator' : o.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Work Center</label>
              <select
                className="select"
                value={assignForm.work_center_id}
                onChange={(e) => setAssignForm({ ...assignForm, work_center_id: e.target.value })}
              >
                <option value="">Unassigned…</option>
                {workCenters.map((wc) => (
                  <option key={wc.id} value={wc.id}>
                    {wc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setAssigningWo(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={assigning}>
              {assigning ? 'Saving…' : 'Save Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this work order?"
        message={`"${deleteTarget?.wo_number}" will be permanently removed. This cannot be undone.`}
      />
    </div>
  )
}
