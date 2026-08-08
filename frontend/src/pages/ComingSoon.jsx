import { Construction } from 'lucide-react'
import { PageHeader } from '../components/ui/States'

export default function ComingSoon({ title }) {
  return (
    <div>
      <PageHeader title={title} subtitle="This module arrives in a later phase of the roadmap." />
      <div className="card flex flex-col items-center justify-center text-center py-20 px-6">
        <div className="h-14 w-14 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
          <Construction size={26} />
        </div>
        <h3 className="text-base font-semibold text-ink-900">{title} is coming soon</h3>
        <p className="text-sm text-ink-500 mt-1.5 max-w-sm">
          {title === 'Reports'
            ? 'Automated analytics, exports, and dashboards are planned for Phase 3.'
            : 'Work order execution, timers, and operator tracking are planned for Phase 2.'}
        </p>
      </div>
    </div>
  )
}
