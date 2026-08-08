import { Layers3, CheckCircle2 } from 'lucide-react'

const POINTS = [
  'Plan production with structured Manufacturing Orders',
  'Auto-calculate raw material needs from your BOMs',
  'Track stock movements across your entire shop floor',
]

export default function AuthLayout({ children, title, subtitle }) {
  return (
    <div className="min-h-screen flex bg-ink-50">
      <div className="hidden lg:flex lg:w-[44%] bg-ink-950 text-white flex-col justify-between p-10 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="relative flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-brand-500 flex items-center justify-center">
            <Layers3 size={20} className="text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight">FlowForge MRP</span>
        </div>

        <div className="relative">
          <h1 className="text-3xl font-bold leading-tight tracking-tight mb-4">
            From order to output,
            <br />
            all in one flow.
          </h1>
          <p className="text-ink-400 text-sm mb-8 max-w-sm">
            A single, connected system for planning production, managing materials, and keeping
            every order on schedule.
          </p>
          <ul className="space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-ink-300">
                <CheckCircle2 size={17} className="text-brand-400 flex-shrink-0 mt-0.5" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-ink-600">Phase 1 · Foundation & Production Planning</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2.5 mb-8 justify-center">
            <div className="h-9 w-9 rounded-lg bg-brand-600 flex items-center justify-center">
              <Layers3 size={20} className="text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-ink-900">FlowForge MRP</span>
          </div>
          <h2 className="text-xl font-semibold text-ink-900 tracking-tight">{title}</h2>
          {subtitle && <p className="text-sm text-ink-500 mt-1.5 mb-6">{subtitle}</p>}
          {!subtitle && <div className="mb-6" />}
          {children}
        </div>
      </div>
    </div>
  )
}
