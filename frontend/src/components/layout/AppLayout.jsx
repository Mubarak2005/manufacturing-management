import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'

const TITLES = {
  '/dashboard': 'Dashboard',
  '/manufacturing-orders': 'Manufacturing Orders',
  '/products': 'Products',
  '/bom': 'Bill of Materials',
  '/stock-ledger': 'Stock Ledger',
  '/profile': 'Profile',
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  const title =
    TITLES[location.pathname] ||
    (location.pathname.startsWith('/manufacturing-orders/') ? 'Manufacturing Order Details' : 'FlowForge')

  return (
    <div className="flex h-screen overflow-hidden bg-ink-50">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onMenuClick={() => setSidebarOpen(true)} title={title} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
