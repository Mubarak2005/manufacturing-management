import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, Eye, ClipboardList } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const STATUS_OPTIONS = ['All', 'Planned', 'In Progress', 'Done', 'Canceled']
const STATUSES = ['Planned', 'In Progress', 'Done', 'Canceled']

const emptyForm = {
  product_id: '',
  quantity: 1,
  bom_id: '',
  start_date: '',
  deadline: '',
  assignee: '',
  notes: '',
  status: 'Planned',
}

export default function ManufacturingOrders() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const canEdit = ['Admin', 'Manufacturing Manager'].includes(user?.role)

  const [mos, setMos] = useState([])
  const [products, setProducts] = useState([])
  const [boms, setBoms] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const [moRes, prodRes, bomRes] = await Promise.all([
        api.get('/manufacturing-orders'),
        api.get('/products'),
        api.get('/boms'),
      ])
      setMos(moRes.data)
      setProducts(prodRes.data)
      setBoms(bomRes.data)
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

  const bomsForProduct = (productId) => boms.filter((b) => b.product_id === productId)

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (mo) => {
    setEditingId(mo.id)
    setForm({
      product_id: mo.product_id,
      quantity: mo.quantity,
      bom_id: mo.bom_id,
      start_date: mo.start_date,
      deadline: mo.deadline,
      assignee: mo.assignee || '',
      notes: mo.notes || '',
      status: mo.status,
    })
    setFormError('')
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const payload = { ...form, quantity: Number(form.quantity) }
      if (editingId) {
        await api.put(`/manufacturing-orders/${editingId}`, payload)
      } else {
        await api.post('/manufacturing-orders', payload)
      }
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not save manufacturing order')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/manufacturing-orders/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch {
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const quickStatusChange = async (mo, status) => {
    try {
      await api.put(`/manufacturing-orders/${mo.id}`, { status })
      load()
    } catch {
      /* no-op */
    }
  }

  return (
    <div>
      <PageHeader
        title="Manufacturing Orders"
        subtitle="Plan production and track orders from start to finish"
        actions={
          canEdit && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} /> New Manufacturing Order
            </button>
          )
        }
      />

      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-4 border-b border-ink-100">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input className="input pl-8" placeholder="Search MO, product, assignee…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="select w-full sm:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load manufacturing orders." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No manufacturing orders found" message="Create one to start planning production." />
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
                      {canEdit ? (
                        <select
                          className="select !py-1 !text-xs w-32"
                          value={mo.status}
                          onChange={(e) => quickStatusChange(mo, e.target.value)}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Badge label={mo.status} />
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost !px-2 !py-1.5" onClick={() => navigate(`/manufacturing-orders/${mo.id}`)}>
                          <Eye size={15} />
                        </button>
                        {canEdit && (
                          <>
                            <button className="btn-ghost !px-2 !py-1.5" onClick={() => openEdit(mo)}>
                              <Pencil size={15} />
                            </button>
                            <button
                              className="btn-ghost !px-2 !py-1.5 hover:!bg-red-50 hover:!text-red-600"
                              onClick={() => setDeleteTarget(mo)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Manufacturing Order' : 'New Manufacturing Order'}
        subtitle="Required materials are calculated automatically from the selected BOM"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{formError}</div>}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Product</label>
              <select
                required
                className="select"
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value, bom_id: '' })}
              >
                <option value="">Select product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">BOM</label>
              <select required className="select" value={form.bom_id} onChange={(e) => setForm({ ...form, bom_id: e.target.value })}>
                <option value="">Select BOM…</option>
                {bomsForProduct(form.product_id).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (v{b.version})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Quantity</label>
              <input
                required
                type="number"
                min="1"
                className="input"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Assignee</label>
              <input className="input" value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })} />
            </div>
            <div>
              <label className="label">Start Date</label>
              <input
                required
                type="date"
                className="input"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Deadline</label>
              <input
                required
                type="date"
                className="input"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="label">Notes</label>
              <textarea
                rows={2}
                className="input"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Manufacturing Order'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this manufacturing order?"
        message={`"${deleteTarget?.mo_number}" will be permanently removed. This cannot be undone.`}
      />
    </div>
  )
}
