const STYLES = {
  Planned: 'bg-slate-100 text-slate-700',
  'In Progress': 'bg-amber-100 text-amber-800',
  Done: 'bg-emerald-100 text-emerald-800',
  Canceled: 'bg-red-100 text-red-700',
  Active: 'bg-emerald-100 text-emerald-800',
  Inactive: 'bg-slate-100 text-slate-600',
  'Low Stock': 'bg-red-100 text-red-700',
  'In Stock': 'bg-emerald-100 text-emerald-800',
  'Stock In': 'bg-emerald-100 text-emerald-800',
  'Stock Out': 'bg-red-100 text-red-700',
  Adjustment: 'bg-brand-100 text-brand-800',
}

const DOT = {
  Planned: 'bg-slate-500',
  'In Progress': 'bg-amber-500',
  Done: 'bg-emerald-500',
  Canceled: 'bg-red-500',
  Active: 'bg-emerald-500',
  Inactive: 'bg-slate-400',
  'Low Stock': 'bg-red-500',
  'In Stock': 'bg-emerald-500',
  'Stock In': 'bg-emerald-500',
  'Stock Out': 'bg-red-500',
  Adjustment: 'bg-brand-500',
}

export default function Badge({ label, dot = true }) {
  const style = STYLES[label] || 'bg-ink-100 text-ink-700'
  const dotStyle = DOT[label] || 'bg-ink-400'
  return (
    <span className={`badge ${style}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />}
      {label}
    </span>
  )
}
