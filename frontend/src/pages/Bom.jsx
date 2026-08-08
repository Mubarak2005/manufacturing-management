import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Pencil, Trash2, Eye, ListTree, X } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const emptyForm = { product_id: '', name: '', version: '1.0', components: [], operations: [], status: 'Active', notes: '' }

export default function Bom() {
  const { user } = useAuth()
  const canEdit = ['Admin', 'Manufacturing Manager'].includes(user?.role)

  const [boms, setBoms] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [viewBom, setViewBom] = useState(null)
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
      const [bomRes, prodRes] = await Promise.all([api.get('/boms'), api.get('/products')])
      setBoms(bomRes.data)
      setProducts(prodRes.data)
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
    return boms.filter(
      (b) =>
        !search ||
        b.name.toLowerCase().includes(search.toLowerCase()) ||
        b.product_name?.toLowerCase().includes(search.toLowerCase()),
    )
  }, [boms, search])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (b) => {
    setEditingId(b.id)
    setForm({
      product_id: b.product_id,
      name: b.name,
      version: b.version,
      components: b.components.map((c) => ({ ...c })),
      operations: b.operations.map((o) => ({ ...o })),
      status: b.status,
      notes: b.notes || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  const addComponent = () => {
    setForm({ ...form, components: [...form.components, { product_id: '', quantity: 1 }] })
  }
  const updateComponent = (idx, field, value) => {
    const next = [...form.components]
    next[idx] = { ...next[idx], [field]: value }
    setForm({ ...form, components: next })
  }
  const removeComponent = (idx) => {
    setForm({ ...form, components: form.components.filter((_, i) => i !== idx) })
  }

  const addOperation = () => {
    setForm({
      ...form,
      operations: [...form.operations, { name: '', duration_minutes: 10, sequence: form.operations.length + 1 }],
    })
  }
  const updateOperation = (idx, field, value) => {
    const next = [...form.operations]
    next[idx] = { ...next[idx], [field]: value }
    setForm({ ...form, operations: next })
  }
  const removeOperation = (idx) => {
    setForm({ ...form, operations: form.operations.filter((_, i) => i !== idx) })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      if (form.components.some((c) => !c.product_id || !c.quantity)) {
        throw new Error('Every component needs a product and quantity greater than 0')
      }
      const payload = {
        ...form,
        components: form.components.map((c) => ({ product_id: c.product_id, quantity: Number(c.quantity) })),
        operations: form.operations.map((o, i) => ({
          name: o.name,
          duration_minutes: Number(o.duration_minutes),
          sequence: i + 1,
        })),
      }
      if (editingId) {
        await api.put(`/boms/${editingId}`, payload)
      } else {
        await api.post('/boms', payload)
      }
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.message || err.response?.data?.detail || 'Could not save BOM')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/boms/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch {
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Bill of Materials"
        subtitle="Define components and operations required to build one unit of a product"
        actions={
          canEdit && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} /> New BOM
            </button>
          )
        }
      />

      <div className="card">
        <div className="flex items-center gap-2 p-4 border-b border-ink-100">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input className="input pl-8" placeholder="Search BOM or product…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load BOMs." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={ListTree} title="No BOMs found" message="Create a BOM to define what goes into a product." />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>BOM Name</th>
                  <th>Product</th>
                  <th>Version</th>
                  <th>Components</th>
                  <th>Operations</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium text-ink-900">{b.name}</td>
                    <td>{b.product_name}</td>
                    <td>{b.version}</td>
                    <td>{b.components.length} items</td>
                    <td>{b.operations.length} steps</td>
                    <td>
                      <Badge label={b.status} />
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost !px-2 !py-1.5" onClick={() => setViewBom(b)}>
                          <Eye size={15} />
                        </button>
                        {canEdit && (
                          <>
                            <button className="btn-ghost !px-2 !py-1.5" onClick={() => openEdit(b)}>
                              <Pencil size={15} />
                            </button>
                            <button
                              className="btn-ghost !px-2 !py-1.5 hover:!bg-red-50 hover:!text-red-600"
                              onClick={() => setDeleteTarget(b)}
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
        title={editingId ? 'Edit BOM' : 'New BOM'}
        subtitle="Materials and operations required to build one unit"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{formError}</div>}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="label">BOM Name</label>
              <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Product</label>
              <select
                required
                className="select"
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
              >
                <option value="">Select product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Version</label>
              <input className="input" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Components (per 1 unit)</label>
              <button type="button" className="btn-ghost !text-brand-600 !px-2 !py-1 text-xs" onClick={addComponent}>
                <Plus size={14} /> Add component
              </button>
            </div>
            <div className="space-y-2">
              {form.components.length === 0 && <p className="text-xs text-ink-400">No components added yet.</p>}
              {form.components.map((c, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    required
                    className="select flex-1"
                    value={c.product_id}
                    onChange={(e) => updateComponent(idx, 'product_id', e.target.value)}
                  >
                    <option value="">Select product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    className="input w-28"
                    placeholder="Qty"
                    value={c.quantity}
                    onChange={(e) => updateComponent(idx, 'quantity', e.target.value)}
                  />
                  <button type="button" className="btn-ghost !px-2 !py-2 hover:!bg-red-50 hover:!text-red-600" onClick={() => removeComponent(idx)}>
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="label mb-0">Operations</label>
              <button type="button" className="btn-ghost !text-brand-600 !px-2 !py-1 text-xs" onClick={addOperation}>
                <Plus size={14} /> Add operation
              </button>
            </div>
            <div className="space-y-2">
              {form.operations.length === 0 && <p className="text-xs text-ink-400">No operations added yet.</p>}
              {form.operations.map((o, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs text-ink-400 w-5">{idx + 1}.</span>
                  <input
                    required
                    className="input flex-1"
                    placeholder="Operation name (e.g. Assembly)"
                    value={o.name}
                    onChange={(e) => updateOperation(idx, 'name', e.target.value)}
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    className="input w-32"
                    placeholder="Minutes"
                    value={o.duration_minutes}
                    onChange={(e) => updateOperation(idx, 'duration_minutes', e.target.value)}
                  />
                  <button type="button" className="btn-ghost !px-2 !py-2 hover:!bg-red-50 hover:!text-red-600" onClick={() => removeOperation(idx)}>
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Status</label>
              <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="label">Notes</label>
              <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create BOM'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!viewBom} onClose={() => setViewBom(null)} title={viewBom?.name} subtitle={`${viewBom?.product_name} · v${viewBom?.version}`} size="lg">
        {viewBom && (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 mb-2">Components (per unit)</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Quantity</th>
                      <th>Unit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewBom.components.map((c, i) => (
                      <tr key={i}>
                        <td>{c.product_name}</td>
                        <td>{c.quantity}</td>
                        <td>{c.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 mb-2">Operations</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Operation</th>
                      <th>Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewBom.operations.map((o, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{o.name}</td>
                        <td>{o.duration_minutes} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {viewBom.notes && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 mb-1">Notes</p>
                <p className="text-sm text-ink-700">{viewBom.notes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this BOM?"
        message={`"${deleteTarget?.name}" will be permanently removed. This cannot be undone.`}
      />
    </div>
  )
}
