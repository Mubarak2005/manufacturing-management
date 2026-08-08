import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Boxes, ArrowDownCircle, ArrowUpCircle, Settings2 } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const emptyForm = { product_id: '', movement_type: 'Stock In', quantity: 1, reference: '', notes: '' }

export default function StockLedger() {
  const { user } = useAuth()
  const canEdit = ['Admin', 'Inventory Manager', 'Manufacturing Manager'].includes(user?.role)

  const [tab, setTab] = useState('current')
  const [current, setCurrent] = useState([])
  const [movements, setMovements] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const [curRes, movRes, prodRes] = await Promise.all([
        api.get('/stock/current'),
        api.get('/stock/movements'),
        api.get('/products'),
      ])
      setCurrent(curRes.data)
      setMovements(movRes.data)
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

  const filteredCurrent = useMemo(
    () => current.filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase())),
    [current, search],
  )
  const filteredMovements = useMemo(
    () => movements.filter((m) => !search || m.product_name?.toLowerCase().includes(search.toLowerCase())),
    [movements, search],
  )

  const openCreate = () => {
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      await api.post('/stock/movements', { ...form, quantity: Number(form.quantity) })
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not record stock movement')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Stock Ledger"
        subtitle="Track current inventory levels and manual stock movements"
        actions={
          canEdit && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} /> Record Movement
            </button>
          )
        }
      />

      <div className="flex items-center gap-1 mb-4 bg-ink-100 rounded-lg p-1 w-fit">
        <TabButton active={tab === 'current'} onClick={() => setTab('current')}>
          Current Stock
        </TabButton>
        <TabButton active={tab === 'movements'} onClick={() => setTab('movements')}>
          Movements
        </TabButton>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 p-4 border-b border-ink-100">
          <div className="relative flex-1 max-w-sm">
            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input className="input pl-8" placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load stock data." />
        ) : tab === 'current' ? (
          filteredCurrent.length === 0 ? (
            <EmptyState icon={Boxes} title="No products found" />
          ) : (
            <div className="table-wrap border-0 rounded-none">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Available Quantity</th>
                    <th>Unit</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCurrent.map((c) => (
                    <tr key={c.product_id}>
                      <td className="font-medium text-ink-900">{c.name}</td>
                      <td className="font-mono text-xs text-ink-500">{c.sku}</td>
                      <td>{c.available_quantity}</td>
                      <td>{c.unit}</td>
                      <td>
                        <Badge label={c.low_stock ? 'Low Stock' : 'In Stock'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredMovements.length === 0 ? (
          <EmptyState icon={Boxes} title="No stock movements recorded yet" />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Movement Type</th>
                  <th>Quantity</th>
                  <th>Reference</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td>{new Date(m.date).toLocaleString()}</td>
                    <td className="font-medium text-ink-900">{m.product_name}</td>
                    <td>
                      <Badge label={m.movement_type} />
                    </td>
                    <td>{m.quantity}</td>
                    <td className="text-ink-500">{m.reference || '—'}</td>
                    <td className="font-medium">{m.balance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Stock Movement" subtitle="Manual entry — stock is not consumed automatically in Phase 1">
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{formError}</div>}

          <div>
            <label className="label">Movement Type</label>
            <div className="grid grid-cols-3 gap-2">
              <MovementOption
                icon={ArrowUpCircle}
                label="Stock In"
                active={form.movement_type === 'Stock In'}
                onClick={() => setForm({ ...form, movement_type: 'Stock In' })}
              />
              <MovementOption
                icon={ArrowDownCircle}
                label="Stock Out"
                active={form.movement_type === 'Stock Out'}
                onClick={() => setForm({ ...form, movement_type: 'Stock Out' })}
              />
              <MovementOption
                icon={Settings2}
                label="Adjustment"
                active={form.movement_type === 'Adjustment'}
                onClick={() => setForm({ ...form, movement_type: 'Adjustment' })}
              />
            </div>
          </div>

          <div>
            <label className="label">Product</label>
            <select required className="select" value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}>
              <option value="">Select product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">{form.movement_type === 'Adjustment' ? 'New Balance' : 'Quantity'}</label>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              className="input"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </div>

          <div>
            <label className="label">Reference (optional)</label>
            <input className="input" placeholder="PO number, MO number…" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>

          <div>
            <label className="label">Notes (optional)</label>
            <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Record Movement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function TabButton({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
        active ? 'bg-white text-ink-900 shadow-card' : 'text-ink-500 hover:text-ink-700'
      }`}
    >
      {children}
    </button>
  )
}

function MovementOption({ icon: Icon, label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1.5 rounded-lg border px-3 py-3 text-xs font-medium transition-colors ${
        active ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-ink-200 text-ink-500 hover:bg-ink-50'
      }`}
    >
      <Icon size={18} />
      {label}
    </button>
  )
}
