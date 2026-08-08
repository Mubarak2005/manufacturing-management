import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Pencil, Trash2, Factory } from 'lucide-react'
import api from '../api/client'
import Badge from '../components/ui/Badge'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { Loader, ErrorState, EmptyState, PageHeader } from '../components/ui/States'
import { useAuth } from '../context/AuthContext'

const emptyForm = {
  name: '',
  code: '',
  type: '',
  status: 'Available',
  description: '',
}

const TYPES = ['Assembly', 'Machining', 'Painting', 'Packing', 'Testing', 'Welding', 'Fabrication', 'Other']
const STATUSES = ['Available', 'Busy', 'Maintenance', 'Offline']

export default function WorkCenters() {
  const { user } = useAuth()
  const canEdit = ['Admin', 'Manufacturing Manager'].includes(user?.role)

  const [wcs, setWcs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await api.get('/work-centers')
      setWcs(res.data)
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
    const q = search.toLowerCase()
    return wcs.filter(
      (wc) =>
        !q ||
        wc.name.toLowerCase().includes(q) ||
        wc.code.toLowerCase().includes(q) ||
        wc.type.toLowerCase().includes(q),
    )
  }, [wcs, search])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (wc) => {
    setEditingId(wc.id)
    setForm({
      name: wc.name,
      code: wc.code,
      type: wc.type || '',
      status: wc.status || 'Available',
      description: wc.description || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      if (editingId) {
        await api.put(`/work-centers/${editingId}`, form)
      } else {
        await api.post('/work-centers', form)
      }
      setModalOpen(false)
      load()
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not save work center')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    setDeleteError('')
    try {
      await api.delete(`/work-centers/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setDeleteError(err.response?.data?.detail || 'Could not delete this work center')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Work Centers"
        subtitle="Manage production areas — assembly lines, booths, and stations where work happens"
        actions={
          canEdit && (
            <button className="btn-primary" onClick={openCreate}>
              <Plus size={16} /> New Work Center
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
              placeholder="Search work centers by name, code, or type…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <Loader />
        ) : error ? (
          <ErrorState message="Could not load work centers." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Factory}
            title="No work centers yet"
            message={wcs.length === 0 ? 'Create your first work center to assign work orders to a physical location.' : 'Try adjusting your search.'}
            action={
              wcs.length === 0 && canEdit ? (
                <button className="btn-primary" onClick={openCreate}>
                  <Plus size={16} /> New Work Center
                </button>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap border-0 rounded-none">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Description</th>
                  {canEdit && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((wc) => (
                  <tr key={wc.id}>
                    <td className="font-mono text-xs text-ink-700">{wc.code}</td>
                    <td className="font-medium text-ink-900">{wc.name}</td>
                    <td>{wc.type || '—'}</td>
                    <td><Badge label={wc.status || 'Available'} /></td>
                    <td className="text-ink-500 max-w-64 truncate">{wc.description || '—'}</td>
                    {canEdit && (
                      <td>
                        <div className="flex justify-end gap-1">
                          <button className="btn-ghost !px-2 !py-1.5" onClick={() => openEdit(wc)}>
                            <Pencil size={15} />
                          </button>
                          <button
                            className="btn-ghost !px-2 !py-1.5 hover:!bg-red-50 hover:!text-red-600"
                            onClick={() => {
                              setDeleteTarget(wc)
                              setDeleteError('')
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    )}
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
        title={editingId ? 'Edit Work Center' : 'New Work Center'}
        subtitle="Give each area a short code and set its current availability"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{formError}</div>}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Code *</label>
              <input
                required
                className="input"
                placeholder="e.g. WC-ASM-01"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              />
            </div>
            <div>
              <label className="label">Name *</label>
              <input
                required
                className="input"
                placeholder="e.g. Assembly Line 1"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Type</label>
              <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="">Select type…</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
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
              <label className="label">Description</label>
              <textarea
                rows={2}
                className="input"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Work Center'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this work center?"
        message={`"${deleteTarget?.name}" will be permanently removed. Work centers with assigned work orders cannot be deleted.`}
      >
        {deleteError && <div className="mt-3 rounded-lg bg-red-50 border border-red-100 px-3 py-2.5 text-sm text-red-700">{deleteError}</div>}
      </ConfirmDialog>
    </div>
  )
}
