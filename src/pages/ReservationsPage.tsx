import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, CalendarDays, Check, List, Plus, Search, X } from 'lucide-react'
import { useWorkNestStore } from '../store/useWorkNestStore'
import { calculateDurationHours, calculateReservationQuote, findConflictingReservation } from '../domain/rules'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { cn, formatDateSafe, formatInr, todayIso } from '../lib/format'

export function ReservationsPage() {
  const [params, setParams] = useSearchParams()
  const reservations = useWorkNestStore((s) => s.reservations)
  const spaces = useWorkNestStore((s) => s.spaces)
  const members = useWorkNestStore((s) => s.members)
  const memberships = useWorkNestStore((s) => s.memberships)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)
  const createReservation = useWorkNestStore((s) => s.createReservation)
  const updateReservationStatus = useWorkNestStore((s) => s.updateReservationStatus)
  const checkInFromReservation = useWorkNestStore((s) => s.checkInFromReservation)

  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [calendarDate, setCalendarDate] = useState(todayIso())

  const [createOpen, setCreateOpen] = useState(params.get('new') === '1')
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({
    memberId: params.get('memberId') || members[0]?.id || '',
    resourceId: params.get('resourceId') || spaces.find((s) => !s.archived && s.status !== 'maintenance')?.id || '',
    date: todayIso(),
    startTime: '10:00',
    endTime: '12:00',
    guestCount: 1,
    bookingMode: 'plan_credit' as 'plan_credit' | 'paid_booking',
    purpose: '',
  })

  const highlightedId = params.get('highlight')
  const detailRes = highlightedId ? reservations.find((r) => r.id === highlightedId) ?? null : null

  const getMemberName = (id: string) => members.find((m) => m.id === id)?.alias ?? 'Unknown'
  const getSpace = (id: string) => spaces.find((s) => s.id === id)
  const getSpaceLabel = (id: string) => {
    const sp = getSpace(id)
    if (!sp) return 'Resource'
    return sp.meetingRoomName ? `${sp.deskId} · ${sp.meetingRoomName}` : sp.deskId
  }

  const memberActiveMembership = useMemo(
    () => memberships.find((m) => m.memberId === form.memberId && m.status === 'active'),
    [memberships, form.memberId],
  )

  const selectedSpace = getSpace(form.resourceId)
  const previewDuration = calculateDurationHours(form.startTime, form.endTime)
  const previewQuote = selectedSpace
    ? calculateReservationQuote(selectedSpace, previewDuration, form.bookingMode)
    : { estimatedChargeInr: 0, estimatedCredits: 0 }
  const liveConflict = selectedSpace
    ? findConflictingReservation(reservations, {
        resourceId: selectedSpace.id,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
      })
    : undefined

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (r.archived) return false
      if (selectedLocationId !== 'all' && r.locationId !== selectedLocationId) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      const q = search.trim().toLowerCase()
      if (q) {
        return (
          r.refCode.toLowerCase().includes(q) ||
          getMemberName(r.memberId).toLowerCase().includes(q) ||
          getSpaceLabel(r.resourceId).toLowerCase().includes(q) ||
          (r.purpose || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [reservations, selectedLocationId, statusFilter, search, members, spaces])

  const dayReservations = useMemo(
    () =>
      reservations.filter(
        (r) =>
          !r.archived &&
          (selectedLocationId === 'all' || r.locationId === selectedLocationId) &&
          r.date === calendarDate &&
          r.status !== 'cancelled',
      ),
    [reservations, selectedLocationId, calendarDate],
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    const res = createReservation({
      memberId: form.memberId,
      membershipId: form.bookingMode === 'plan_credit' ? memberActiveMembership?.id : undefined,
      resourceId: form.resourceId,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      guestCount: Number(form.guestCount),
      bookingMode: form.bookingMode,
      purpose: form.purpose.trim() || undefined,
    })
    if (!res.ok) {
      setFormError(res.error || 'Could not create reservation.')
      return
    }
    setCreateOpen(false)
    setParams({})
  }

  const exportHeaders = ['Ref ID', 'Member', 'Resource', 'Date', 'Start', 'End', 'Hours', 'Guests', 'Mode', 'Charge/Credits', 'Status']
  const exportRows = filtered.map((r) => [
    r.refCode,
    getMemberName(r.memberId),
    getSpaceLabel(r.resourceId),
    r.date,
    r.startTime,
    r.endTime,
    r.durationHours,
    r.guestCount,
    r.bookingMode,
    r.bookingMode === 'plan_credit' ? `${r.estimatedCredits} cr` : r.estimatedChargeInr,
    r.status,
  ])

  const hoursSlots = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00']

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Desk &amp; Meeting Reservations
          </h1>
          <p className="text-xs text-ink-muted">
            Enforces real-time overlap prevention, resource capacity limits, and live plan-credit vs paid booking quotes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-reservations', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-reservations', 'Reservations', exportHeaders, exportRows)}
            onPdf={() =>
              downloadPdfTable(
                'leo-worknest-reservations',
                'Desk & Meeting Reservations',
                `Filtered records: ${filtered.length}`,
                exportHeaders,
                exportRows,
                settings,
              )
            }
          />
          <button
            type="button"
            onClick={() => {
              setFormError('')
              setCreateOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            New Reservation
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, member, room…"
              className="w-52 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="checked_in">Checked In</option>
            <option value="completed">Completed</option>
            <option value="no_show">No Show</option>
            <option value="cancelled">Cancelled</option>
          </select>
          {viewMode === 'calendar' && (
            <input
              type="date"
              value={calendarDate}
              onChange={(e) => setCalendarDate(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
            />
          )}
        </div>
        <div className="flex items-center rounded-lg border border-border bg-surface-muted p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
              viewMode === 'table' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted',
            )}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
              viewMode === 'calendar' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted',
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Day Timeline
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[160px_repeat(13,1fr)] border-b border-border bg-surface-muted/70 text-[10px] font-semibold text-ink-muted">
              <div className="px-3 py-2.5">Resource ({calendarDate})</div>
              {hoursSlots.map((h) => (
                <div key={h} className="border-l border-border px-1 py-2.5 text-center font-mono">
                  {h.slice(0, 2)}
                </div>
              ))}
            </div>
            <div className="divide-y divide-border">
              {spaces
                .filter((s) => !s.archived && (selectedLocationId === 'all' || s.locationId === selectedLocationId))
                .map((sp) => {
                  const resForSpace = dayReservations.filter((r) => r.resourceId === sp.id)
                  return (
                    <div key={sp.id} className="grid grid-cols-[160px_repeat(13,1fr)] items-center">
                      <div className="px-3 py-2.5 text-xs">
                        <div className="font-mono font-semibold text-ink">{sp.deskId}</div>
                        <div className="truncate text-[10px] text-ink-muted">
                          {sp.meetingRoomName || sp.seatType}
                        </div>
                      </div>
                      <div className="relative col-span-13 h-12 border-l border-border">
                        {resForSpace.map((r) => {
                          const startH = Number(r.startTime.split(':')[0]) + Number(r.startTime.split(':')[1]) / 60
                          const endH = Number(r.endTime.split(':')[0]) + Number(r.endTime.split(':')[1]) / 60
                          const leftPct = Math.max(0, ((startH - 8) / 13) * 100)
                          const widthPct = Math.min(100 - leftPct, Math.max(6, ((endH - startH) / 13) * 100))
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setParams({ highlight: r.id })}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={cn(
                                'absolute top-1.5 bottom-1.5 truncate rounded-md px-2 text-left text-[10px] font-semibold text-white shadow-sm',
                                r.status === 'pending'
                                  ? 'bg-amber-600'
                                  : r.status === 'checked_in'
                                    ? 'bg-forest-700'
                                    : 'bg-sky-700',
                              )}
                              title={`${r.refCode} · ${getMemberName(r.memberId)} (${r.startTime}–${r.endTime})`}
                            >
                              {getMemberName(r.memberId)} · {r.startTime}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No reservations match"
          description="Create a new reservation or adjust your status/search filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">Dur.</th>
                <th className="px-4 py-3">Guests</th>
                <th className="px-4 py-3">Mode / Quote</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 font-mono text-[11px] font-semibold text-accent">
                    <button type="button" onClick={() => setParams({ highlight: r.id })} className="hover:underline">
                      {r.refCode}
                    </button>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">{getMemberName(r.memberId)}</td>
                  <td className="px-4 py-3 text-ink">{getSpaceLabel(r.resourceId)}</td>
                  <td className="px-4 py-3 text-[11px] text-ink">
                    {formatDateSafe(r.date)} · {r.startTime}–{r.endTime}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-ink-muted">{r.durationHours}h</td>
                  <td className="px-4 py-3 tabular-nums text-ink-muted">{r.guestCount}</td>
                  <td className="px-4 py-3 font-medium text-ink">
                    {r.bookingMode === 'plan_credit'
                      ? `${r.estimatedCredits} cr (Plan)`
                      : formatInr(r.estimatedChargeInr)}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {r.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updateReservationStatus(r.id, 'confirmed')}
                          className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400"
                          title="Approve reservation"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {r.status === 'confirmed' && !r.checkInId && (
                        <button
                          type="button"
                          onClick={() => checkInFromReservation(r.id)}
                          className="rounded bg-accent px-2 py-1 text-[10px] font-semibold text-white hover:bg-accent-hover"
                        >
                          Check In
                        </button>
                      )}
                      {(r.status === 'pending' || r.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => updateReservationStatus(r.id, 'cancelled', 'Cancelled by desk')}
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Cancel reservation"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Reservation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Book Desk or Meeting Room"
        description="Live overlap detection prevents double-booking the same resource."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Member *</label>
              <select
                value={form.memberId}
                onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.alias} ({m.companyName})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Desk / Room *</label>
              <select
                value={form.resourceId}
                onChange={(e) => setForm({ ...form, resourceId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {spaces.filter((s) => !s.archived).map((sp) => (
                  <option key={sp.id} value={sp.id} disabled={sp.status === 'maintenance'}>
                    {sp.deskId}{sp.meetingRoomName ? ` — ${sp.meetingRoomName}` : ''} (cap {sp.capacity}, {sp.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Start *</label>
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">End *</label>
                <input
                  type="time"
                  required
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Guest Count (max {selectedSpace?.capacity ?? 1})
              </label>
              <input
                type="number"
                min={1}
                max={selectedSpace?.capacity ?? 50}
                value={form.guestCount}
                onChange={(e) => setForm({ ...form, guestCount: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Booking Mode</label>
              <select
                value={form.bookingMode}
                onChange={(e) =>
                  setForm({ ...form, bookingMode: e.target.value as 'plan_credit' | 'paid_booking' })
                }
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="plan_credit">Use Plan Credits</option>
                <option value="paid_booking">Paid Booking (INR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Purpose / Note</label>
            <input
              type="text"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              placeholder="e.g. Client workshop, sprint planning"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>

          {liveConflict && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              <strong>Overlap Detected:</strong> Conflicts with {liveConflict.refCode} ({liveConflict.startTime}–{liveConflict.endTime}). Please pick another slot or room.
            </div>
          )}

          <div className="rounded-lg border border-accent/25 bg-accent-soft/50 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Duration: <strong>{previewDuration} hrs</strong> · Active Plan:{' '}
                <strong>{memberActiveMembership ? `${memberActiveMembership.refCode} (${memberActiveMembership.allowedCredits - memberActiveMembership.usedCredits} cr left)` : 'None'}</strong>
              </span>
              <span className="font-display text-sm font-bold text-accent">
                {form.bookingMode === 'plan_credit'
                  ? `${previewQuote.estimatedCredits} credits`
                  : formatInr(previewQuote.estimatedChargeInr)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(liveConflict)}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
            >
              Confirm Reservation
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRes)}
        onClose={() => setParams({})}
        title={detailRes?.refCode ?? ''}
        description={detailRes ? `${getSpaceLabel(detailRes.resourceId)} · ${getMemberName(detailRes.memberId)}` : ''}
        size="md"
        footer={
          detailRes && (
            <>
              {detailRes.status === 'confirmed' && !detailRes.checkInId && (
                <button
                  type="button"
                  onClick={() => {
                    checkInFromReservation(detailRes.id)
                    setParams({})
                  }}
                  className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Check In Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setParams({})}
                className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium"
              >
                Close
              </button>
            </>
          )
        }
      >
        {detailRes && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-muted/60 p-3">
              <div><span className="text-ink-muted">Date</span><div className="font-semibold text-ink">{detailRes.date}</div></div>
              <div><span className="text-ink-muted">Time</span><div className="font-semibold text-ink">{detailRes.startTime}–{detailRes.endTime} ({detailRes.durationHours}h)</div></div>
              <div><span className="text-ink-muted">Guests</span><div className="font-semibold text-ink">{detailRes.guestCount}</div></div>
              <div><span className="text-ink-muted">Status</span><div className="mt-0.5"><StatusBadge status={detailRes.status} /></div></div>
              <div><span className="text-ink-muted">Rate Snapshot</span><div className="font-semibold text-ink">{formatInr(detailRes.rateSnapshotInr)}/hr</div></div>
              <div><span className="text-ink-muted">Estimate</span><div className="font-semibold text-ink">{detailRes.bookingMode === 'plan_credit' ? `${detailRes.estimatedCredits} credits` : formatInr(detailRes.estimatedChargeInr)}</div></div>
            </div>
            {detailRes.purpose && (
              <p className="text-ink-muted"><strong>Purpose:</strong> {detailRes.purpose}</p>
            )}
            {detailRes.cancellationReason && (
              <p className="text-rose-700"><strong>Cancellation reason:</strong> {detailRes.cancellationReason}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
