import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Pencil, Trash2, Eye, Package } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const TYPES = ['Raw Material', 'Semi-Finished', 'Finished Good']
const STATUSES = ['Active', 'Inactive']

const emptyForm = {
  name: '',
  sku: '',
  type: 'Raw Material',
  unit: '',
  category: '',
  sales_price: 0,
  cost_price: 0,
  current_stock: 0,
  minimum_stock: 0,
  status: 'Active',
}

export default function Products() {
  const { user } = useAuth()
  const canEdit = ['Admin', 'Manufacturing Manager', 'Inventory Manager'].includes(user?.role)

  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  const [modalOpen, setModalOpen] = useState(false)
  const [viewProduct, setViewProduct] = useState(null)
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
      const { data } = await api.get('/products')
      setProducts(data)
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
    return products.filter((p) => {
      const matchesSearch =
        !search ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase())
      const matchesType = typeFilter === 'All' || p.type === typeFilter
      const matchesStatus = statusFilter === 'All' || p.status === statusFilter
      return matchesSearch && matchesType && matchesStatus
    })
  }, [products, search, typeFilter, statusFilter])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (p) => {
    setEditingId(p.id)
    setForm({
      name: p.name,
      sku: p.sku,
      type: p.type,
      unit: p.unit,
      category: p.category,
      sales_price: p.sales_price,
      cost_price: p.cost_price,
      current_stock: p.current_stock,
      minimum_stock: p.minimum_stock,
      status: p.status,
    })
    setFormError('')
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const payload = {
        ...form,
        sales_price: Number(form.sales_price),
        cost_price: Number(form.cost_price),
        current_stock: Number(form.current_stock),
        minimum_stock: Number(form.minimum_stock),
      }
      if (editingId) {
        await api.put(`/products/${editingId}`, payload)
      } else {
        await api.post('/products', payload)
      }
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not save product')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/products/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage raw materials, semi-finished, and finished goods"
        actions={
          canEdit && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} /> New Product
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
              placeholder="Search by name or SKU…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select w-full sm:w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="All">All Types</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select className="select w-full sm:w-36" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="All">All Status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load products." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products found"
            message="Try adjusting your search or filters, or add a new product."
          />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>SKU</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Unit</th>
                  <th>Sales Price</th>
                  <th>Cost Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium text-ink-900">{p.name}</td>
                    <td className="font-mono text-xs text-ink-500">{p.sku}</td>
                    <td>{p.type}</td>
                    <td>{p.category}</td>
                    <td>{p.unit}</td>
                    <td>₹{p.sales_price.toLocaleString()}</td>
                    <td>₹{p.cost_price.toLocaleString()}</td>
                    <td>
                      <span className={p.current_stock <= p.minimum_stock ? 'text-red-600 font-medium' : ''}>
                        {p.current_stock}
                      </span>
                      <span className="text-ink-400"> / min {p.minimum_stock}</span>
                    </td>
                    <td>
                      <Badge label={p.status} />
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost !px-2 !py-1.5" onClick={() => setViewProduct(p)}>
                          <Eye size={15} />
                        </button>
                        {canEdit && (
                          <>
                            <button className="btn-ghost !px-2 !py-1.5" onClick={() => openEdit(p)}>
                              <Pencil size={15} />
                            </button>
                            <button
                              className="btn-ghost !px-2 !py-1.5 hover:!bg-red-50 hover:!text-red-600"
                              onClick={() => setDeleteTarget(p)}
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
        title={editingId ? 'Edit Product' : 'New Product'}
        subtitle={editingId ? 'Update product details' : 'Add a new raw material or finished good'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="label">Product Name</label>
              <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">SKU</label>
              <input required className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </div>
            <div>
              <label className="label">Type</label>
              <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Unit</label>
              <input required className="input" placeholder="pcs, kg, box…" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </div>
            <div>
              <label className="label">Category</label>
              <input required className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <label className="label">Sales Price</label>
              <input type="number" min="0" step="0.01" className="input" value={form.sales_price} onChange={(e) => setForm({ ...form, sales_price: e.target.value })} />
            </div>
            <div>
              <label className="label">Cost Price</label>
              <input type="number" min="0" step="0.01" className="input" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
            </div>
            <div>
              <label className="label">Current Stock</label>
              <input type="number" min="0" step="0.01" className="input" value={form.current_stock} onChange={(e) => setForm({ ...form, current_stock: e.target.value })} />
            </div>
            <div>
              <label className="label">Minimum Stock</label>
              <input type="number" min="0" step="0.01" className="input" value={form.minimum_stock} onChange={(e) => setForm({ ...form, minimum_stock: e.target.value })} />
            </div>
            <div className="col-span-2">
              <label className="label">Status</label>
              <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!viewProduct} onClose={() => setViewProduct(null)} title={viewProduct?.name} subtitle={viewProduct?.sku}>
        {viewProduct && (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <Detail label="Type" value={viewProduct.type} />
            <Detail label="Category" value={viewProduct.category} />
            <Detail label="Unit" value={viewProduct.unit} />
            <Detail label="Status" value={<Badge label={viewProduct.status} />} />
            <Detail label="Sales Price" value={`₹${viewProduct.sales_price.toLocaleString()}`} />
            <Detail label="Cost Price" value={`₹${viewProduct.cost_price.toLocaleString()}`} />
            <Detail label="Current Stock" value={viewProduct.current_stock} />
            <Detail label="Minimum Stock" value={viewProduct.minimum_stock} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this product?"
        message={`"${deleteTarget?.name}" will be permanently removed. This cannot be undone.`}
      />
    </div>
  )
}

function Detail({ label, value }) {
  return (
    <div>
      <p className="text-xs text-ink-500 mb-1">{label}</p>
      <p className="font-medium text-ink-900">{value}</p>
    </div>
  )
}
