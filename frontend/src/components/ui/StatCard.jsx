export default function StatCard({ label, value, icon: Icon, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    slate: 'bg-ink-100 text-ink-600',
  }
  return (
    <div className="card p-4 flex items-center gap-3.5">
      <div className={`h-11 w-11 rounded-xl flex items-center justify-center flex-shrink-0 ${tones[tone]}`}>
        <Icon size={20} />
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-bold text-ink-900 leading-none">{value}</p>
        <p className="text-xs text-ink-500 mt-1.5 truncate">{label}</p>
      </div>
    </div>
  )
}
