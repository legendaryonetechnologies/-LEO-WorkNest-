import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Plus,
  ReceiptIndianRupee,
  Users,
  Wrench,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkNestStore } from '../store/useWorkNestStore'
import { StatCard } from '../components/ui/StatCard'
import { StatusBadge } from '../components/ui/StatusBadge'
import { isExpiringWithinDays } from '../domain/rules'
import { cn, formatDateTimeSafe, formatInr, todayIso } from '../lib/format'

const PIE_COLORS = ['#1b4e38', '#40916c', '#d97706', '#94a3b8', '#c2410c']

export function DashboardPage() {
  const navigate = useNavigate()
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)
  const settings = useWorkNestStore((s) => s.settings)
  const spaces = useWorkNestStore((s) => s.spaces)
  const members = useWorkNestStore((s) => s.members)
  const memberships = useWorkNestStore((s) => s.memberships)
  const reservations = useWorkNestStore((s) => s.reservations)
  const facilityRequests = useWorkNestStore((s) => s.facilityRequests)
  const invoices = useWorkNestStore((s) => s.invoices)
  const auditLog = useWorkNestStore((s) => s.auditLog)
  const checkInFromReservation = useWorkNestStore((s) => s.checkInFromReservation)
  const updateReservationStatus = useWorkNestStore((s) => s.updateReservationStatus)

  const matchLoc = (locId: string) =>
    selectedLocationId === 'all' || locId === selectedLocationId

  const metrics = useMemo(() => {
    const activeSpaces = spaces.filter((s) => !s.archived && matchLoc(s.locationId))
    const totalSeats = activeSpaces.reduce((sum, s) => sum + s.capacity, 0)
    const occupiedSpaces = activeSpaces.filter((s) => s.status === 'occupied')
    const occupiedUnits = occupiedSpaces.length
    const availableSpaces = activeSpaces.filter((s) => s.status === 'available')
    const reservedSpaces = activeSpaces.filter((s) => s.status === 'reserved')
    const maintSpaces = activeSpaces.filter((s) => s.status === 'maintenance')
    const occupancyPct = activeSpaces.length
      ? Math.round(((occupiedUnits + reservedSpaces.length) / activeSpaces.length) * 100)
      : 0

    const today = todayIso()
    const todayBookings = reservations.filter(
      (r) =>
        !r.archived &&
        matchLoc(r.locationId) &&
        r.date === today &&
        r.status !== 'cancelled',
    )
    const meetingSpaceIds = new Set(
      activeSpaces
        .filter((s) => s.resourceType === 'meeting_room' || s.resourceType === 'event_space')
        .map((s) => s.id),
    )
    const todayMeetings = todayBookings.filter((r) => meetingSpaceIds.has(r.resourceId))

    const locMemberships = memberships.filter((m) => !m.archived && matchLoc(m.locationId))
    const activeMemberships = locMemberships.filter((m) => m.status === 'active')
    const expiringSoon = activeMemberships.filter((m) =>
      isExpiringWithinDays(m.endDate, settings.expiryWarningDays),
    )

    const locInvoices = invoices.filter(
      (i) => !i.archived && matchLoc(i.locationId) && i.status !== 'voided' && i.status !== 'reversed',
    )
    const revenueCollected = locInvoices.reduce((s, i) => s + (i.paidInr - i.refundedInr), 0)
    const revenueOutstanding = locInvoices.reduce((s, i) => s + i.balanceInr, 0)
    const overdueInvoices = locInvoices.filter((i) => i.status === 'overdue')

    const pendingApprovals = reservations.filter(
      (r) => !r.archived && matchLoc(r.locationId) && r.status === 'pending',
    )
    const openTickets = facilityRequests.filter(
      (f) =>
        !f.archived &&
        matchLoc(f.locationId) &&
        f.category === 'maintenance_ticket' &&
        (f.status === 'open' || f.status === 'in_progress'),
    )

    // Chart: Zone occupancy
    const zoneMap = new Map<string, { zone: string; occupied: number; available: number; other: number }>()
    for (const sp of activeSpaces) {
      const entry = zoneMap.get(sp.zone) ?? { zone: sp.zone, occupied: 0, available: 0, other: 0 }
      if (sp.status === 'occupied') entry.occupied += 1
      else if (sp.status === 'available') entry.available += 1
      else entry.other += 1
      zoneMap.set(sp.zone, entry)
    }

    // Chart: Membership status breakdown
    const statusMap = new Map<string, number>()
    for (const m of locMemberships) {
      statusMap.set(m.status, (statusMap.get(m.status) ?? 0) + 1)
    }
    const membershipChart = Array.from(statusMap.entries()).map(([name, value]) => ({
      name: name.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
    }))

    return {
      activeSpaces,
      totalSeats,
      availableSeats: availableSpaces.reduce((s, sp) => s + sp.capacity, 0),
      availableUnits: availableSpaces.length,
      occupiedUnits,
      reservedUnits: reservedSpaces.length,
      maintUnits: maintSpaces.length,
      occupancyPct,
      todayBookings,
      todayMeetings,
      activeMemberships,
      expiringSoon,
      revenueCollected,
      revenueOutstanding,
      overdueInvoices,
      pendingApprovals,
      openTickets,
      zoneChart: Array.from(zoneMap.values()),
      membershipChart,
    }
  }, [
    spaces,
    reservations,
    memberships,
    invoices,
    facilityRequests,
    selectedLocationId,
    settings.expiryWarningDays,
  ])

  const getMemberName = (id: string) => members.find((m) => m.id === id)?.alias ?? 'Unknown'
  const getSpaceLabel = (id: string) => {
    const sp = spaces.find((s) => s.id === id)
    if (!sp) return 'Resource'
    return sp.meetingRoomName ? `${sp.deskId} · ${sp.meetingRoomName}` : sp.deskId
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Operations Overview
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Live desk occupancy, room bookings, membership expiries, and billing snapshot — derived from persisted local data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/memberships?new=1"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:bg-surface-muted"
          >
            <CreditCard className="h-3.5 w-3.5" />
            New Membership
          </Link>
          <Link
            to="/reservations?new=1"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Book Desk / Room
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Desk Occupancy"
          value={`${metrics.occupancyPct}%`}
          subtext={`${metrics.occupiedUnits} occupied · ${metrics.reservedUnits} reserved`}
          icon={Building2}
          to="/spaces"
          tone="forest"
        />
        <StatCard
          label="Available Seats"
          value={metrics.availableSeats}
          subtext={`${metrics.availableUnits} open units of ${metrics.activeSpaces.length}`}
          icon={CheckCircle2}
          to="/spaces?status=available"
        />
        <StatCard
          label="Meeting Bookings"
          value={metrics.todayMeetings.length}
          subtext={`${metrics.todayBookings.length} total reservations today`}
          icon={CalendarClock}
          to="/reservations"
        />
        <StatCard
          label="Active Memberships"
          value={metrics.activeMemberships.length}
          subtext={`${members.length} demo members on file`}
          icon={Users}
          to="/memberships"
          tone="forest"
        />
        <StatCard
          label="Expiring Soon"
          value={metrics.expiringSoon.length}
          subtext={`Within next ${settings.expiryWarningDays} days`}
          icon={AlertTriangle}
          to="/memberships?filter=expiring"
          tone={metrics.expiringSoon.length > 0 ? 'amber' : 'default'}
        />
        <StatCard
          label="Revenue Collected"
          value={formatInr(metrics.revenueCollected)}
          subtext={`${formatInr(metrics.revenueOutstanding)} outstanding`}
          icon={ReceiptIndianRupee}
          to="/billing"
          tone="forest"
        />
      </div>

      {/* Floor Plan Snapshot + Today's Queue */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Floor Plan Snapshot */}
        <section className="rounded-xl border border-border bg-surface p-4 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Floor Plan Capacity Grid
              </h2>
              <p className="text-[11px] text-ink-muted">
                Click any desk or room tile to inspect, block for maintenance, or create a booking.
              </p>
            </div>
            <Link
              to="/spaces"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Open full layout <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-forest-700" /> Occupied
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Reserved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" /> Maintenance
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {metrics.activeSpaces.map((sp) => {
              const tileStyle =
                sp.status === 'available'
                  ? 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-400 dark:border-emerald-900 dark:bg-emerald-950/40'
                  : sp.status === 'occupied'
                    ? 'border-forest-300 bg-forest-100/80 hover:border-forest-500 dark:border-forest-700 dark:bg-forest-900/50'
                    : sp.status === 'reserved'
                      ? 'border-sky-200 bg-sky-50/80 hover:border-sky-400 dark:border-sky-900 dark:bg-sky-950/40'
                      : 'border-orange-200 bg-orange-50/80 hover:border-orange-400 dark:border-orange-900 dark:bg-orange-950/40'
              const dotColor =
                sp.status === 'available'
                  ? 'bg-emerald-500'
                  : sp.status === 'occupied'
                    ? 'bg-forest-700 dark:bg-emerald-400'
                    : sp.status === 'reserved'
                      ? 'bg-sky-500'
                      : 'bg-orange-500'

              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => navigate(`/spaces?highlight=${sp.id}`)}
                  className={cn(
                    'flex flex-col rounded-lg border p-2.5 text-left transition',
                    tileStyle,
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-semibold text-ink">{sp.deskId}</span>
                    <span className={cn('h-2 w-2 rounded-full', dotColor)} />
                  </div>
                  <div className="mt-1 truncate text-[11px] font-medium text-ink">
                    {sp.meetingRoomName || sp.seatType}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-ink-muted">
                    <span>{sp.floor}</span>
                    <span>{sp.capacity} seat{sp.capacity > 1 ? 's' : ''}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* Today's Reservations & Quick Check-In Queue */}
        <section className="flex flex-col rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Today&apos;s Front Desk Queue
              </h2>
              <p className="text-[11px] text-ink-muted">{todayIso()}</p>
            </div>
            <Link
              to="/check-ins"
              className="text-xs font-medium text-accent hover:underline"
            >
              Check-In Desk
            </Link>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto">
            {metrics.todayBookings.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-3 py-8 text-center text-xs text-ink-muted">
                No desk or room bookings scheduled for today.
              </div>
            ) : (
              metrics.todayBookings.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-border bg-surface-muted/40 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-ink">
                        {getSpaceLabel(r.resourceId)}
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {getMemberName(r.memberId)} · {r.startTime}–{r.endTime}
                      </div>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-ink-muted">{r.refCode}</span>
                    {r.status === 'confirmed' && !r.checkInId && (
                      <button
                        type="button"
                        onClick={() => checkInFromReservation(r.id)}
                        className="rounded-md bg-accent px-2 py-1 text-[11px] font-semibold text-white hover:bg-accent-hover"
                      >
                        Check In
                      </button>
                    )}
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateReservationStatus(r.id, 'confirmed')}
                        className="rounded-md border border-accent bg-accent-soft px-2 py-1 text-[11px] font-semibold text-accent hover:opacity-90"
                      >
                        Approve
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-surface p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Capacity by Zone
              </h2>
              <p className="text-[11px] text-ink-muted">
                Active desks and rooms grouped by zone across selected locations
              </p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-accent hover:underline">
              Full Analytics
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.zoneChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--wn-border)" />
                <XAxis dataKey="zone" tick={{ fontSize: 11, fill: 'var(--wn-ink-muted)' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--wn-ink-muted)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--wn-surface)',
                    borderColor: 'var(--wn-border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="occupied" stackId="a" name="Occupied" fill="#1b4e38" radius={[0, 0, 0, 0]} />
                <Bar dataKey="available" stackId="a" name="Available" fill="#559c77" />
                <Bar dataKey="other" stackId="a" name="Reserved / Maint." fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3">
            <h2 className="font-display text-sm font-semibold text-ink">
              Membership Status Mix
            </h2>
            <p className="text-[11px] text-ink-muted">Active, expiring, frozen, and draft plans</p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metrics.membershipChart}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {metrics.membershipChart.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--wn-surface)',
                    borderColor: 'var(--wn-border)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
            {metrics.membershipChart.map((entry, idx) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                {entry.name} ({entry.value})
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Exceptions & Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Exceptions & Attention Required */}
        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="font-display text-sm font-semibold text-ink">
            Exceptions &amp; Attention Queue
          </h2>
          <p className="mb-3 text-[11px] text-ink-muted">
            Expiring plans, overdue invoices, maintenance blocks, and pending approvals
          </p>
          <div className="space-y-2">
            {metrics.expiringSoon.slice(0, 3).map((m) => (
              <Link
                key={m.id}
                to={`/memberships?highlight=${m.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs hover:bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span className="truncate font-medium text-ink">
                    {m.refCode} · {getMemberName(m.memberId)} expires {m.endDate}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Renew
                </span>
              </Link>
            ))}
            {metrics.overdueInvoices.slice(0, 2).map((inv) => (
              <Link
                key={inv.id}
                to={`/billing?highlight=${inv.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs hover:bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ReceiptIndianRupee className="h-4 w-4 shrink-0 text-rose-600" />
                  <span className="truncate font-medium text-ink">
                    {inv.refCode} overdue · {formatInr(inv.balanceInr)} due
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  Collect
                </span>
              </Link>
            ))}
            {metrics.openTickets.slice(0, 2).map((t) => (
              <Link
                key={t.id}
                to={`/community?highlight=${t.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-orange-200 bg-orange-50/50 px-3 py-2 text-xs hover:bg-orange-50 dark:border-orange-900 dark:bg-orange-950/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Wrench className="h-4 w-4 shrink-0 text-orange-600" />
                  <span className="truncate font-medium text-ink">
                    {t.refCode} · {t.title}
                  </span>
                </div>
                <StatusBadge status={t.priority} />
              </Link>
            ))}
            {metrics.pendingApprovals.slice(0, 2).map((r) => (
              <Link
                key={r.id}
                to={`/reservations?highlight=${r.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/50 px-3 py-2 text-xs hover:bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock className="h-4 w-4 shrink-0 text-sky-600" />
                  <span className="truncate font-medium text-ink">
                    Pending: {r.refCode} · {getSpaceLabel(r.resourceId)} ({r.date})
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  Review
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Recent Activity Feed */}
        <section className="rounded-xl border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">Recent Activity</h2>
              <p className="text-[11px] text-ink-muted">Audited local actions across all modules</p>
            </div>
            <Link to="/settings" className="text-xs font-medium text-accent hover:underline">
              Full Log
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {auditLog.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold text-accent">
                      {a.entityRef}
                    </span>
                    <span className="text-[11px] text-ink-muted">{a.actorName}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink">{a.summary}</p>
                </div>
                <span className="shrink-0 text-[10px] text-ink-muted">
                  {formatDateTimeSafe(a.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
