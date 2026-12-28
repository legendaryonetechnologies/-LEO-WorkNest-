import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  Menu,
  MessageSquareHeart,
  Moon,
  ReceiptIndianRupee,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import { useWorkNestStore } from '../../store/useWorkNestStore'
import { ROLE_META, type RoleId } from '../../domain/types'
import { BrandLogo } from '../ui/BrandLogo'
import { cn, formatDateTimeSafe } from '../../lib/format'
import { ToastContainer } from '../ui/ToastContainer'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  badge?: number
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)

  const activeRole = useWorkNestStore((s) => s.activeRole)
  const setActiveRole = useWorkNestStore((s) => s.setActiveRole)
  const settings = useWorkNestStore((s) => s.settings)
  const toggleTheme = useWorkNestStore((s) => s.toggleTheme)
  const locations = useWorkNestStore((s) => s.locations)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)
  const setSelectedLocationId = useWorkNestStore((s) => s.setSelectedLocationId)
  const notifications = useWorkNestStore((s) => s.notifications)
  const markNotificationRead = useWorkNestStore((s) => s.markNotificationRead)
  const markAllNotificationsRead = useWorkNestStore((s) => s.markAllNotificationsRead)

  const spaces = useWorkNestStore((s) => s.spaces)
  const members = useWorkNestStore((s) => s.members)
  const memberships = useWorkNestStore((s) => s.memberships)
  const reservations = useWorkNestStore((s) => s.reservations)
  const checkIns = useWorkNestStore((s) => s.checkIns)
  const facilityRequests = useWorkNestStore((s) => s.facilityRequests)
  const invoices = useWorkNestStore((s) => s.invoices)

  const unreadCount = notifications.filter((n) => !n.read).length
  const pendingResCount = reservations.filter((r) => !r.archived && r.status === 'pending').length
  const openTicketsCount = facilityRequests.filter(
    (r) => !r.archived && (r.status === 'open' || r.status === 'in_progress'),
  ).length

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      }
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
        setRoleOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const navGroups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Overview',
      items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      title: 'Workspace Operations',
      items: [
        { to: '/spaces', label: 'Locations & Layout', icon: Building2 },
        { to: '/memberships', label: 'Memberships & Passes', icon: CreditCard },
        {
          to: '/reservations',
          label: 'Reservations',
          icon: CalendarClock,
          badge: pendingResCount || undefined,
        },
        { to: '/check-ins', label: 'Check-In & Credits', icon: CheckCircle2 },
        {
          to: '/community',
          label: 'Community & Facility',
          icon: MessageSquareHeart,
          badge: openTicketsCount || undefined,
        },
      ],
    },
    {
      title: 'Finance & Control',
      items: [
        { to: '/billing', label: 'Billing & Accounts', icon: ReceiptIndianRupee },
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
        { to: '/settings', label: 'Settings & Data', icon: Settings },
      ],
    },
  ]

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const out: Array<{ id: string; type: string; title: string; subtitle: string; to: string }> = []

    spaces.forEach((sp) => {
      if (
        sp.refCode.toLowerCase().includes(q) ||
        sp.deskId.toLowerCase().includes(q) ||
        (sp.meetingRoomName || '').toLowerCase().includes(q) ||
        sp.seatType.toLowerCase().includes(q)
      ) {
        out.push({
          id: sp.id,
          type: 'Space',
          title: sp.meetingRoomName ? `${sp.deskId} · ${sp.meetingRoomName}` : sp.deskId,
          subtitle: `${sp.refCode} · ${sp.floor} · ${sp.seatType}`,
          to: `/spaces?highlight=${sp.id}`,
        })
      }
    })
    memberships.forEach((m) => {
      const mbr = members.find((x) => x.id === m.memberId)
      if (
        m.refCode.toLowerCase().includes(q) ||
        m.planNameSnapshot.toLowerCase().includes(q) ||
        (mbr?.alias || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: m.id,
          type: 'Membership',
          title: `${m.refCode} · ${mbr?.alias ?? 'Member'}`,
          subtitle: `${m.planNameSnapshot} · ${m.status}`,
          to: `/memberships?highlight=${m.id}`,
        })
      }
    })
    reservations.forEach((r) => {
      const sp = spaces.find((x) => x.id === r.resourceId)
      const mbr = members.find((x) => x.id === r.memberId)
      if (
        r.refCode.toLowerCase().includes(q) ||
        (sp?.deskId || '').toLowerCase().includes(q) ||
        (mbr?.alias || '').toLowerCase().includes(q) ||
        (r.purpose || '').toLowerCase().includes(q)
      ) {
        out.push({
          id: r.id,
          type: 'Reservation',
          title: `${r.refCode} · ${sp?.deskId ?? 'Resource'}`,
          subtitle: `${mbr?.alias ?? 'Member'} · ${r.date} ${r.startTime}–${r.endTime}`,
          to: `/reservations?highlight=${r.id}`,
        })
      }
    })
    checkIns.forEach((c) => {
      const mbr = members.find((x) => x.id === c.memberId)
      if (c.refCode.toLowerCase().includes(q) || (mbr?.alias || '').toLowerCase().includes(q)) {
        out.push({
          id: c.id,
          type: 'Check-In',
          title: `${c.refCode} · ${mbr?.alias ?? 'Member'}`,
          subtitle: `${c.status} · ${c.consumedCredits} credits`,
          to: `/check-ins?highlight=${c.id}`,
        })
      }
    })
    facilityRequests.forEach((f) => {
      if (
        f.refCode.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.assignedStaff.toLowerCase().includes(q)
      ) {
        out.push({
          id: f.id,
          type: 'Request',
          title: `${f.refCode} · ${f.title}`,
          subtitle: `${f.category.replace('_', ' ')} · ${f.status}`,
          to: `/community?highlight=${f.id}`,
        })
      }
    })
    invoices.forEach((inv) => {
      const mbr = members.find((x) => x.id === inv.memberId)
      if (inv.refCode.toLowerCase().includes(q) || (mbr?.alias || '').toLowerCase().includes(q)) {
        out.push({
          id: inv.id,
          type: 'Invoice',
          title: `${inv.refCode} · ${mbr?.alias ?? 'Member'}`,
          subtitle: `₹${inv.totalInr.toLocaleString('en-IN')} · ${inv.status}`,
          to: `/billing?highlight=${inv.id}`,
        })
      }
    })

    return out.slice(0, 14)
  }, [searchQuery, spaces, members, memberships, reservations, checkIns, facilityRequests, invoices])

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-border px-3.5',
          collapsed && !isMobile ? 'justify-center' : 'justify-between',
        )}
      >
        <NavLink to="/" className="flex min-w-0 items-center gap-2.5">
          <BrandLogo compact={collapsed && !isMobile} />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="truncate font-display text-[15px] font-bold tracking-tight text-ink">
                {settings.businessName}
              </div>
              <div className="truncate text-[10px] font-medium uppercase tracking-wider text-accent">
                Workspace OS · Demo
              </div>
            </div>
          )}
        </NavLink>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3" aria-label="Primary navigation">
        {navGroups.map((group) => (
          <div key={group.title} className="mb-4 last:mb-0">
            {(!collapsed || isMobile) && (
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                {group.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                          isActive
                            ? 'bg-accent text-white shadow-sm'
                            : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                          collapsed && !isMobile && 'justify-center px-0',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.badge !== undefined && (
                            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="shrink-0 border-t border-border p-2.5">
        {(!collapsed || isMobile) && (
          <div className="mb-2 rounded-lg bg-surface-muted px-2.5 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-accent">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Simulated Demo Mode
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">
              Local browser storage only. No external servers or real payments.
            </p>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 px-1">
          {(!collapsed || isMobile) && (
            <a
              href="https://www.legendaryone.in"
              target="_blank"
              rel="noreferrer"
              className="truncate text-[10px] text-ink-muted hover:text-accent"
            >
              Powered by Legendary One
            </a>
          )}
          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="ml-auto rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border bg-surface transition-[width] duration-200 lg:block no-print',
          collapsed ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false)
          }}
        >
          <div className="fixed inset-0 bg-graphite-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-[264px] border-r border-border bg-surface shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur lg:px-6 no-print">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-ink-muted hover:bg-surface-muted hover:text-ink lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex w-44 items-center gap-2 rounded-lg border border-border bg-surface-muted/70 px-3 py-1.5 text-left text-xs text-ink-muted transition hover:border-border-strong hover:text-ink sm:w-64 md:w-72"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 truncate">Search desks, members, invoices…</span>
              <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                Ctrl K
              </kbd>
            </button>

            <select
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              aria-label="Filter by location"
              className="hidden rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none md:block"
            >
              <option value="all">All Locations ({locations.length})</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.city})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-border bg-surface p-2 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
              title={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle color theme"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v)
                  setRoleOpen(false)
                }}
                className="relative rounded-lg border border-border bg-surface p-2 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-surface shadow-xl">
                  <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-ink">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-border">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id)
                          setNotifOpen(false)
                          navigate(n.linkTo)
                        }}
                        className={cn(
                          'flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition hover:bg-surface-muted',
                          !n.read && 'bg-accent-soft/40',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">{n.title}</span>
                          {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                        </div>
                        <span className="text-[11px] text-ink-muted">{n.message}</span>
                        <span className="text-[10px] text-ink-muted/80">
                          {formatDateTimeSafe(n.timestamp)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Role switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoleOpen((v) => !v)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-left transition hover:bg-surface-muted"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-white">
                  {ROLE_META[activeRole].demoName
                    .split(' ')
                    .map((s) => s[0])
                    .join('')}
                </span>
                <div className="hidden sm:block">
                  <div className="text-xs font-semibold leading-tight text-ink">
                    {ROLE_META[activeRole].demoName}
                  </div>
                  <div className="text-[10px] leading-tight text-ink-muted">
                    {ROLE_META[activeRole].shortLabel} (Demo)
                  </div>
                </div>
              </button>

              {roleOpen && (
                <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-xl border border-border bg-surface shadow-xl">
                  <div className="border-b border-border px-3.5 py-2.5">
                    <div className="text-xs font-semibold text-ink">Switch Demo Role</div>
                    <div className="text-[10px] text-ink-muted">
                      Simulated frontend permissions only
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {(Object.keys(ROLE_META) as RoleId[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setActiveRole(r)
                          setRoleOpen(false)
                        }}
                        className={cn(
                          'flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition hover:bg-surface-muted',
                          activeRole === r && 'bg-accent-soft/60',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-ink">
                            {ROLE_META[r].label}
                          </span>
                          {activeRole === r && (
                            <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-white">
                              Active
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-ink-muted">
                          {ROLE_META[r].description}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-graphite-950/50 px-4 pt-20 backdrop-blur-[2px] no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false)
          }}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-2xl">
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 text-ink-muted" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ref ID, desk, member alias, room, or ticket…"
                className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {searchQuery.trim() === '' ? (
                <div className="px-4 py-8 text-center text-xs text-ink-muted">
                  Type to search across all persisted spaces, memberships, reservations, check-ins, requests, and invoices.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-ink-muted">
                  No records match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {searchResults.map((res) => (
                    <li key={`${res.type}-${res.id}`}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(res.to)
                          setSearchOpen(false)
                          setSearchQuery('')
                        }}
                        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface-muted"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">
                            {res.title}
                          </div>
                          <div className="truncate text-[11px] text-ink-muted">
                            {res.subtitle}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                          {res.type}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  )
}
