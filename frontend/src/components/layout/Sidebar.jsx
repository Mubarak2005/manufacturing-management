import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  ListTree,
  Boxes,
  Wrench,
  Factory,
  BarChart3,
  Lock,
  Layers3,
  Users,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

// Role-based access per Phase 2 spec: Admin full access; Manufacturing Manager production;
// Inventory Manager stock; Operator only dashboard, work orders, and own profile.
function visibleFor(role, roles) {
  return !roles || roles.includes(role)
}

function navFor(role) {
  const show = (roles) => visibleFor(role, roles)
  return [
    { section: null, items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
    {
      section: 'Manufacturing',
      items: [
        { to: '/manufacturing-orders', label: 'Manufacturing Orders', icon: ClipboardList, roles: ['Admin', 'Manufacturing Manager'] },
        { to: '/work-orders', label: 'Work Orders', icon: Wrench, roles: ['Admin', 'Manufacturing Manager', 'Operator'] },
      ],
    },
    {
      section: 'Master Data',
      items: [
        { to: '/products', label: 'Products', icon: Package, roles: ['Admin', 'Manufacturing Manager', 'Inventory Manager'] },
        { to: '/bom', label: 'BOM', icon: ListTree, roles: ['Admin', 'Manufacturing Manager'] },
        { to: '/stock-ledger', label: 'Stock Ledger', icon: Boxes, roles: ['Admin', 'Inventory Manager', 'Manufacturing Manager'] },
        { to: '/operators', label: 'Operators', icon: Users, roles: ['Admin', 'Manufacturing Manager'] },
        { to: '/work-centers', label: 'Work Centers', icon: Factory, roles: ['Admin', 'Manufacturing Manager'] },
      ],
    },
    {
      section: null,
      items: [{ to: '/reports', label: 'Reports', icon: BarChart3, comingSoon: true, roles: ['Admin', 'Manufacturing Manager'] }],
    },
  ]
}

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth()
  return (
    <>
      {open && <div className="fixed inset-0 bg-ink-950/40 z-30 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-ink-950 text-ink-100 flex flex-col transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-white/10 flex-shrink-0">
          <div className="h-8 w-8 rounded-lg bg-brand-500 flex items-center justify-center">
            <Layers3 size={18} className="text-white" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold text-white tracking-tight">FlowForge</p>
            <p className="text-[11px] text-ink-400 -mt-0.5">Manufacturing MRP</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {navFor(user?.role).map((group, idx) => (
            <div key={idx}>
              {group.section && (
                <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  {group.section}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.filter((item) => visibleFor(user?.role, item.roles)).map((item) => {
                  const Icon = item.icon
                  if (item.comingSoon) {
                    return (
                      <div
                        key={item.to}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm text-ink-500 cursor-not-allowed"
                        title="Coming in a future phase"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon size={17} />
                          {item.label}
                        </span>
                        <Lock size={12} />
                      </div>
                    )
                  }
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-brand-600 text-white shadow-sm'
                            : 'text-ink-300 hover:bg-white/5 hover:text-white'
                        }`
                      }
                    >
                      <Icon size={17} />
                      {item.label}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10">
          <p className="px-3 py-2 text-[11px] text-ink-500">Phase 2 · Work Orders & Production</p>
        </div>
      </aside>
    </>
  )
}
