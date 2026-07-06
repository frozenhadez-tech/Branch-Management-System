import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  Building2,
  CalendarRange,
  FileText,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  PenSquare,
  ScrollText,
  Settings,
  Users,
  X,
} from 'lucide-react'
import dayjs from 'dayjs'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import type { Noti } from '../lib/types'
import { cx, Badge } from './ui'
import { fmtDateTime } from '../lib/format'

const ADMIN_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analytics', label: 'Analytics', icon: LineChart },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/summary', label: 'Monthly Summary', icon: CalendarRange },
  { to: '/branches', label: 'Branches', icon: Building2 },
  { to: '/users', label: 'Users', icon: Users },
  { to: '/audit', label: 'Audit Log', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const BRANCH_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/daily-report', label: 'Daily Report', icon: PenSquare },
  { to: '/reports', label: 'My Reports', icon: FileText },
  { to: '/summary', label: 'Monthly Summary', icon: CalendarRange },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-4 py-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-marigold-400 font-display text-lg font-bold text-pine-950">
        ₱
      </div>
      <div className="leading-tight">
        <p className="font-display text-xl font-semibold tracking-tight text-cream">Sentro</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-pine-300">Branch Operations</p>
      </div>
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notiOpen, setNotiOpen] = useState(false)
  const [notis, setNotis] = useState<Noti[]>([])
  const [unread, setUnread] = useState(0)
  const notiRef = useRef<HTMLDivElement>(null)

  const nav = user?.role === 'ADMIN' ? ADMIN_NAV : BRANCH_NAV

  const loadNotis = useCallback(() => {
    api
      .get('/notifications')
      .then((r) => {
        setNotis(r.data.rows)
        setUnread(r.data.unread)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadNotis()
    const t = setInterval(loadNotis, 60_000)
    return () => clearInterval(t)
  }, [loadNotis])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notiRef.current && !notiRef.current.contains(e.target as Node)) setNotiOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const openNoti = (n: Noti) => {
    if (!n.isRead) {
      api.post(`/notifications/${n.id}/read`).catch(() => {})
      setNotis((rows) => rows.map((r) => (r.id === n.id ? { ...r, isRead: true } : r)))
      setUnread((u) => Math.max(0, u - 1))
    }
    setNotiOpen(false)
    if (n.link) navigate(n.link)
  }

  const markAll = () => {
    api.post('/notifications/read-all').catch(() => {})
    setNotis((rows) => rows.map((r) => ({ ...r, isRead: true })))
    setUnread(0)
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-pine-900 to-pine-950">
      <Brand />
      <div className="mx-4 mb-4 rounded-lg border border-pine-700/60 bg-pine-800/50 px-3 py-2">
        <p className="truncate text-sm font-semibold text-cream">{user?.fullName}</p>
        <p className="text-[11px] text-pine-300">
          {user?.role === 'ADMIN' ? 'Main Office · Super Admin' : user?.branchName}
        </p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {nav.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cx(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-pine-800 text-marigold-300'
                  : 'text-pine-200/80 hover:bg-pine-800/60 hover:text-cream',
              )
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
      <button
        onClick={() => {
          logout()
          navigate('/login')
        }}
        className="mx-2 mb-4 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-pine-200/80 transition-colors hover:bg-pine-800/60 hover:text-cream"
      >
        <LogOut size={16} />
        Sign out
      </button>
    </div>
  )

  return (
    <div className="min-h-screen">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{sidebar}</aside>

      {/* mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-pine-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">{sidebar}</aside>
          <button
            className="absolute left-[17rem] top-4 rounded-lg bg-cream/10 p-2 text-cream"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className="lg:pl-60">
        {/* topbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-pine-900/10 bg-cream/85 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-1.5 hover:bg-pine-900/5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={20} className="text-pine-800" />
            </button>
            <p className="text-sm text-inkmuted">
              <span className="hidden sm:inline">Today is </span>
              <span className="font-semibold text-pine-900">{dayjs().format('dddd, MMM D, YYYY')}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5" ref={notiRef}>
            <div className="relative">
              <button
                onClick={() => setNotiOpen((o) => !o)}
                className="relative rounded-lg p-2 text-pine-800 hover:bg-pine-900/5"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-clay-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
              {notiOpen && (
                <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-xl border border-pine-900/10 bg-cream shadow-xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-pine-900/8 px-4 py-2.5">
                    <p className="text-sm font-semibold text-pine-900">Notifications</p>
                    {unread > 0 && (
                      <button onClick={markAll} className="text-xs font-semibold text-pine-600 hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {notis.length === 0 && <p className="px-4 py-8 text-center text-sm text-inkmuted">No notifications yet.</p>}
                    {notis.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => openNoti(n)}
                        className={cx(
                          'block w-full border-b border-pine-900/5 px-4 py-3 text-left transition-colors hover:bg-pine-50',
                          !n.isRead && 'bg-marigold-100/40',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-pine-900">{n.title}</p>
                          {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-marigold-500" />}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-inkmuted">{n.message}</p>
                        <p className="mt-1 text-[10px] uppercase tracking-wide text-inkmuted/70">{fmtDateTime(n.createdAt)}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <Badge tone={user?.role === 'ADMIN' ? 'gold' : 'green'} className="hidden sm:inline-flex">
              {user?.role === 'ADMIN' ? 'Main Office' : user?.branchCode ?? 'Branch'}
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
