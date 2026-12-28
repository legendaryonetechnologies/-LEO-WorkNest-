import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Coins, LogOut, Plus, Search, UserX } from 'lucide-react'
import { useWorkNestStore } from '../store/useWorkNestStore'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { formatDateTimeSafe, formatInr } from '../lib/format'

export function CheckInsPage() {
  const [params, setParams] = useSearchParams()
  const checkIns = useWorkNestStore((s) => s.checkIns)
  const reservations = useWorkNestStore((s) => s.reservations)
  const members = useWorkNestStore((s) => s.members)
  const memberships = useWorkNestStore((s) => s.memberships)
  const spaces = useWorkNestStore((s) => s.spaces)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)

  const createWalkInCheckIn = useWorkNestStore((s) => s.createWalkInCheckIn)
  const checkOutRecord = useWorkNestStore((s) => s.checkOutRecord)
  const markCheckInNoShow = useWorkNestStore((s) => s.markCheckInNoShow)
  const applyRedemptionOnce = useWorkNestStore((s) => s.applyRedemptionOnce)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [formError, setFormError] = useState('')

  const [form, setForm] = useState({
    memberId: members[0]?.id ?? '',
    resourceId: spaces.find((s) => !s.archived && s.status !== 'maintenance')?.id ?? '',
    consumedHours: 2,
    redeemCredit: true,
    adjustmentNote: '',
  })

  const highlightedId = params.get('highlight')
  const detailChk = highlightedId ? checkIns.find((c) => c.id === highlightedId) ?? null : null

  const getMemberName = (id: string) => members.find((m) => m.id === id)?.alias ?? 'Unknown'
  const getSpaceLabel = (id: string) => {
    const sp = spaces.find((s) => s.id === id)
    if (!sp) return 'Resource'
    return sp.meetingRoomName ? `${sp.deskId} · ${sp.meetingRoomName}` : sp.deskId
  }
  const getResRef = (id?: string) =>
    id ? reservations.find((r) => r.id === id)?.refCode ?? id : 'Walk-In'

  const filtered = useMemo(() => {
    return checkIns.filter((c) => {
      if (selectedLocationId !== 'all' && c.locationId !== selectedLocationId) return false
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      const q = search.trim().toLowerCase()
      if (q) {
        return (
          c.refCode.toLowerCase().includes(q) ||
          getMemberName(c.memberId).toLowerCase().includes(q) ||
          getSpaceLabel(c.resourceId).toLowerCase().includes(q) ||
          getResRef(c.reservationId).toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [checkIns, selectedLocationId, statusFilter, search, members, spaces, reservations])

  const activeInside = checkIns.filter((c) => c.status === 'checked_in').length
  const totalCreditsRedeemed = checkIns.reduce((s, c) => s + (c.redemptionApplied ? c.consumedCredits : 0), 0)
  const noShows = checkIns.filter((c) => c.noShow).length

  const memberActiveMembership = memberships.find(
    (m) => m.memberId === form.memberId && m.status === 'active',
  )

  const handleWalkIn = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    const res = createWalkInCheckIn({
      memberId: form.memberId,
      membershipId: memberActiveMembership?.id,
      resourceId: form.resourceId,
      consumedHours: Number(form.consumedHours),
      redeemCredit: form.redeemCredit && Boolean(memberActiveMembership),
      adjustmentNote: form.adjustmentNote.trim() || undefined,
    })
    if (!res.ok) {
      setFormError(res.error || 'Walk-in check-in failed.')
      return
    }
    setWalkInOpen(false)
    setForm({ ...form, adjustmentNote: '' })
  }

  const exportHeaders = ['Ref ID', 'Reservation', 'Member', 'Resource', 'Check-In', 'Check-Out', 'Hours', 'Credits Redeemed', 'Redemption Applied', 'No-Show', 'Status']
  const exportRows = filtered.map((c) => [
    c.refCode,
    getResRef(c.reservationId),
    getMemberName(c.memberId),
    getSpaceLabel(c.resourceId),
    formatDateTimeSafe(c.checkInAt),
    formatDateTimeSafe(c.checkOutAt),
    c.consumedHours,
    c.consumedCredits,
    c.redemptionApplied ? 'Yes (Once)' : 'No',
    c.noShow ? 'Yes' : 'No',
    c.status,
  ])

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Check-In &amp; Credits
          </h1>
          <p className="text-xs text-ink-muted">
            Tracks attendance, occupancy, and no-shows with idempotent single-time credit redemption guards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-checkins', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-checkins', 'CheckIns', exportHeaders, exportRows)}
            onPdf={() =>
              downloadPdfTable(
                'leo-worknest-checkins',
                'Check-In & Credits Log',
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
              setWalkInOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Walk-In Check-In
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Currently Checked In</span>
          <div className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">{activeInside}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Credits Redeemed (Once)</span>
          <div className="mt-1 font-display text-2xl font-semibold text-accent tabular-nums">{totalCreditsRedeemed}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">No-Show Records</span>
          <div className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">{noShows}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search check-in, reservation, member…"
            className="w-60 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All Statuses</option>
          <option value="checked_in">Checked In</option>
          <option value="checked_out">Checked Out</option>
          <option value="no_show">No-Show</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No check-in records"
          description="Check in from a reservation or record a walk-in member."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Reservation</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Check-In / Out</th>
                <th className="px-4 py-3">Hours / Credits</th>
                <th className="px-4 py-3">Redemption Guard</th>
                <th className="px-4 py-3">Adjustment Note</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 font-mono text-[11px] font-semibold text-accent">
                    <button type="button" onClick={() => setParams({ highlight: c.id })} className="hover:underline">
                      {c.refCode}
                    </button>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink-muted">{getResRef(c.reservationId)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{getMemberName(c.memberId)}</div>
                    <div className="text-[11px] text-ink-muted">{getSpaceLabel(c.resourceId)}</div>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-ink">
                    <div>In: {formatDateTimeSafe(c.checkInAt)}</div>
                    <div className="text-ink-muted">Out: {formatDateTimeSafe(c.checkOutAt)}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-ink">
                    {c.consumedHours}h · <strong>{c.consumedCredits} cr</strong>
                  </td>
                  <td className="px-4 py-3">
                    {c.redemptionApplied ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Applied Once
                      </span>
                    ) : (
                      <span className="text-[11px] text-ink-muted">Not Redeemed</span>
                    )}
                  </td>
                  <td className="max-w-[180px] truncate px-4 py-3 text-[11px] text-ink-muted">
                    {c.adjustmentNote || '—'}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {c.status === 'checked_in' && (
                        <button
                          type="button"
                          onClick={() => checkOutRecord(c.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[10px] font-semibold text-ink hover:bg-surface-muted"
                          title="Check Out"
                        >
                          <LogOut className="h-3 w-3" /> Out
                        </button>
                      )}
                      {!c.redemptionApplied && c.membershipId && !c.noShow && (
                        <button
                          type="button"
                          onClick={() => applyRedemptionOnce(c.id, 1, 'Manual 1-credit redemption')}
                          className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent hover:opacity-90"
                          title="Redeem 1 credit once"
                        >
                          <Coins className="h-3 w-3" /> Redeem
                        </button>
                      )}
                      {c.status === 'checked_in' && (
                        <button
                          type="button"
                          onClick={() => markCheckInNoShow(c.id, 'Marked no-show from desk queue')}
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Mark No-Show"
                        >
                          <UserX className="h-3.5 w-3.5" />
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

      {/* Walk-In Modal */}
      <Modal
        open={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        title="Record Walk-In Check-In"
        description="Checks in a member immediately and optionally redeems plan credits exactly once."
        size="md"
      >
        <form onSubmit={handleWalkIn} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}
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
              {spaces.filter((s) => !s.archived && s.status !== 'maintenance').map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.deskId}{sp.meetingRoomName ? ` · ${sp.meetingRoomName}` : ''} ({sp.creditCostPerHour} cr/hr · {formatInr(sp.hourlyRateInr)}/hr)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Expected Hours</label>
            <input
              type="number"
              min={0.5}
              max={12}
              step={0.5}
              value={form.consumedHours}
              onChange={(e) => setForm({ ...form, consumedHours: Number(e.target.value) })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <label className="flex items-center gap-2 rounded-lg bg-surface-muted/60 px-3 py-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={form.redeemCredit}
              disabled={!memberActiveMembership}
              onChange={(e) => setForm({ ...form, redeemCredit: e.target.checked })}
              className="accent-accent"
            />
            {memberActiveMembership
              ? `Redeem credits once from ${memberActiveMembership.refCode} (${memberActiveMembership.allowedCredits - memberActiveMembership.usedCredits} left)`
              : 'No active membership found for credit redemption'}
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Adjustment Note</label>
            <input
              type="text"
              value={form.adjustmentNote}
              onChange={(e) => setForm({ ...form, adjustmentNote: e.target.value })}
              placeholder="Optional front-desk note"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWalkInOpen(false)} className="rounded-lg border border-border px-3.5 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white">Check In Now</button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailChk)}
        onClose={() => setParams({})}
        title={detailChk?.refCode ?? ''}
        description={detailChk ? `${getMemberName(detailChk.memberId)} · ${getSpaceLabel(detailChk.resourceId)}` : ''}
        size="md"
      >
        {detailChk && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-muted/60 p-3">
              <div><span className="text-ink-muted">Reservation</span><div className="font-mono font-semibold text-ink">{getResRef(detailChk.reservationId)}</div></div>
              <div><span className="text-ink-muted">Status</span><div className="mt-0.5"><StatusBadge status={detailChk.status} /></div></div>
              <div><span className="text-ink-muted">Check-In</span><div className="font-medium text-ink">{formatDateTimeSafe(detailChk.checkInAt)}</div></div>
              <div><span className="text-ink-muted">Check-Out</span><div className="font-medium text-ink">{formatDateTimeSafe(detailChk.checkOutAt)}</div></div>
              <div><span className="text-ink-muted">Consumed</span><div className="font-semibold text-ink">{detailChk.consumedHours}h / {detailChk.consumedCredits} cr</div></div>
              <div><span className="text-ink-muted">Handled By</span><div className="font-medium text-ink">{detailChk.handledBy}</div></div>
            </div>
            <p className="text-ink-muted">
              <strong>Idempotent Redemption Key:</strong>{' '}
              <span className="font-mono">{detailChk.redemptionKey || 'None'}</span>
            </p>
            {detailChk.adjustmentNote && (
              <p className="text-ink-muted"><strong>Note:</strong> {detailChk.adjustmentNote}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
