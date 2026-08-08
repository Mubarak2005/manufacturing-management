import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Menu, ChevronDown, LogOut, User, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Header({ onMenuClick, title }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    function handleClick(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <header className="h-16 flex items-center justify-between gap-4 px-4 sm:px-6 border-b border-ink-100 bg-white/80 backdrop-blur sticky top-0 z-20">
      <div className="flex items-center gap-3 min-w-0">
        <button
          className="lg:hidden p-2 -ml-2 rounded-lg text-ink-500 hover:bg-ink-100"
          onClick={onMenuClick}
        >
          <Menu size={20} />
        </button>
        <h2 className="text-sm font-semibold text-ink-800 truncate">{title}</h2>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-2 bg-ink-50 border border-ink-100 rounded-lg px-3 py-1.5 text-ink-400 w-64">
          <Search size={15} />
          <span className="text-sm">Quick search…</span>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-ink-100 transition-colors"
          >
            <div className="h-8 w-8 rounded-full bg-brand-600 text-white flex items-center justify-center text-xs font-semibold">
              {initials}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-sm font-medium text-ink-800">{user?.name}</p>
              <p className="text-[11px] text-ink-500">{user?.role}</p>
            </div>
            <ChevronDown size={15} className="text-ink-400 hidden sm:block" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-48 card py-1 animate-fadeIn">
              <button
                onClick={() => {
                  setMenuOpen(false)
                  navigate('/profile')
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-ink-700 hover:bg-ink-50"
              >
                <User size={15} /> Profile
              </button>
              <button
                onClick={logout}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <LogOut size={15} /> Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
