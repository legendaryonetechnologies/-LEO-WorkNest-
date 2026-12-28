import { useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  Archive,
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { addDays, format } from 'date-fns'
import { useWorkNestStore } from '../store/useWorkNestStore'
import type { Membership } from '../domain/types'
import { isExpiringWithinDays } from '../domain/rules'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { formatDateSafe, formatDateTimeSafe, formatInr, todayIso } from '../lib/format'

export function MembershipsPage() {
  const [params, setParams] = useSearchParams()
  const memberships = useWorkNestStore((s) => s.memberships)
  const members = useWorkNestStore((s) => s.members)
  const planTemplates = useWorkNestStore((s) => s.planTemplates)
  const locations = useWorkNestStore((s) => s.locations)
  const spaces = useWorkNestStore((s) => s.spaces)
  const reservations = useWorkNestStore((s) => s.reservations)
  const invoices = useWorkNestStore((s) => s.invoices)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)

  const createMember = useWorkNestStore((s) => s.createMember)
  const createMembership = useWorkNestStore((s) => s.createMembership)
  const updateMembership = useWorkNestStore((s) => s.updateMembership)
  const renewMembership = useWorkNestStore((s) => s.renewMembership)
  const adjustMembershipCredits = useWorkNestStore((s) => s.adjustMembershipCredits)
  const toggleArchiveMembership = useWorkNestStore((s) => s.toggleArchiveMembership)

  const [tab, setTab] = useState<'memberships' | 'plans'>('memberships')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState(params.get('filter') === 'expiring' ? 'expiring' : 'all')
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1')
  const [formError, setFormError] = useState('')

  const [newMemberMode, setNewMemberMode] = useState(false)
  const [newMemberAlias, setNewMemberAlias] = useState('')
  const [newMemberCompany, setNewMemberCompany] = useState('')

  const [form, setForm] = useState({
    memberId: members[0]?.id ?? '',
    planId: planTemplates[2]?.id ?? planTemplates[0]?.id ?? '',
    locationId: selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id ?? ''),
    startDate: todayIso(),
    endDate: format(addDays(new Date(), 30), 'yyyy-MM-dd'),
    assignedDeskId: '',
    autoRenew: true,
    generateInvoice: true,
    notes: '',
  })

  const [adjustTarget, setAdjustTarget] = useState<Membership | null>(null)
  const [adjustDelta, setAdjustDelta] = useState(5)
  const [adjustNote, setAdjustNote] = useState('')
  const [renewTarget, setRenewTarget] = useState<Membership | null>(null)
  const [renewDate, setRenewDate] = useState(format(addDays(new Date(), 45), 'yyyy-MM-dd'))

  const highlightedId = params.get('highlight')
  const detailMembership = highlightedId ? memberships.find((m) => m.id === highlightedId) ?? null : null

  const getMember = (id: string) => members.find((m) => m.id === id)
  const getLocName = (id: string) => locations.find((l) => l.id === id)?.name ?? 'Location'

  const filtered = useMemo(() => {
    return memberships.filter((m) => {
      if (selectedLocationId !== 'all' && m.locationId !== selectedLocationId) return false
      if (statusFilter === 'expiring') {
        if (m.status !== 'active' || !isExpiringWithinDays(m.endDate, settings.expiryWarningDays)) {
          return false
        }
      } else if (statusFilter !== 'all' && m.status !== statusFilter) {
        return false
      }
      const q = search.trim().toLowerCase()
      if (q) {
        const mbr = getMember(m.memberId)
        return (
          m.refCode.toLowerCase().includes(q) ||
          m.planNameSnapshot.toLowerCase().includes(q) ||
          (mbr?.alias || '').toLowerCase().includes(q) ||
          (mbr?.companyName || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [memberships, members, selectedLocationId, statusFilter, search, settings.expiryWarningDays])

  const selectedPlan = planTemplates.find((p) => p.id === form.planId)

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    let memberId = form.memberId
    if (newMemberMode) {
      const mRes = createMember({
        alias: newMemberAlias.trim(),
        companyName: newMemberCompany.trim() || 'Independent Member (Demo)',
        contactEmail: `${newMemberAlias.toLowerCase().replace(/[^a-z]/g, '') || 'member'}@demo-worknest.in`,
        contactPhone: '+91 98400 00999',
        locationId: form.locationId,
        idVerificationLabel: 'Demo ID Noted (Unverified)',
      })
      if (!mRes.ok || !mRes.data) {
        setFormError(mRes.error || 'Could not create member.')
        return
      }
      memberId = mRes.data.id
    }

    const res = createMembership({
      memberId,
      planId: form.planId,
      locationId: form.locationId,
      startDate: form.startDate,
      endDate: form.endDate,
      assignedDeskId: form.assignedDeskId || undefined,
      autoRenew: form.autoRenew,
      generateInvoice: form.generateInvoice,
      notes: form.notes || undefined,
    })
    if (!res.ok) {
      setFormError(res.error || 'Failed to create membership.')
      return
    }
    setCreateOpen(false)
    setNewMemberMode(false)
    setNewMemberAlias('')
    setNewMemberCompany('')
  }

  const exportHeaders = ['Ref Code', 'Member Alias', 'Plan', 'Credits Used/Allowed', 'Start', 'End', 'Price (INR)', 'Cycle', 'Status']
  const exportRows = filtered.map((m) => [
    m.refCode,
    getMember(m.memberId)?.alias ?? 'Unknown',
    m.planNameSnapshot,
    `${m.usedCredits}/${m.allowedCredits}`,
    m.startDate,
    m.endDate,
    m.priceInr,
    m.billingCycle,
    m.status,
  ])

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Memberships &amp; Passes
          </h1>
          <p className="text-xs text-ink-muted">
            Configure coworking plans, track credits/hours, manage renewals, freeze rules, and credit usage ledgers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-memberships', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-memberships', 'Memberships', exportHeaders, exportRows)}
            onPdf={() =>
              downloadPdfTable(
                'leo-worknest-memberships',
                'Memberships & Passes',
                `Filtered records: ${filtered.length}`,
                exportHeaders,
                exportRows,
                settings,
              )
            }
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            New Membership
          </button>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface-muted p-0.5">
            <button
              type="button"
              onClick={() => setTab('memberships')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                tab === 'memberships' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
              }`}
            >
              Active Subscriptions ({memberships.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                tab === 'plans' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'
              }`}
            >
              Plan Templates ({planTemplates.length})
            </button>
          </div>
        </div>

        {tab === 'memberships' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member, ref, plan…"
                className="w-52 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="expiring">Expiring Soon ({settings.expiryWarningDays}d)</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="frozen">Frozen</option>
              <option value="expired">Expired</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        )}
      </div>

      {tab === 'plans' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {planTemplates.map((plan) => (
            <div key={plan.id} className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold uppercase text-accent">
                      {plan.code}
                    </span>
                    <h3 className="font-display text-base font-semibold text-ink">{plan.name}</h3>
                  </div>
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-muted">
                    {plan.billingCycle}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">{plan.description}</p>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-display text-2xl font-bold text-ink">{formatInr(plan.priceInr)}</span>
                  <span className="text-xs text-ink-muted">/ {plan.billingCycle}</span>
                </div>
                <ul className="mt-3 space-y-1 text-xs text-ink-muted">
                  <li>Included Credits: <strong className="text-ink">{plan.includedCredits}</strong></li>
                  <li>Included Hours: <strong className="text-ink">{plan.includedHours} hrs</strong></li>
                  <li>Demo Deposit: <strong className="text-ink">{formatInr(plan.depositInr)}</strong></li>
                  <li>Freeze Rule: <span className="text-ink">{plan.freezeRule}</span></li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForm({ ...form, planId: plan.id })
                  setCreateOpen(true)
                }}
                className="mt-4 w-full rounded-lg border border-accent bg-accent-soft py-2 text-xs font-semibold text-accent transition hover:bg-accent hover:text-white"
              >
                Assign This Plan
              </button>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No memberships found"
          description="Create a new membership or adjust your active filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Member Alias</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Credits Used / Total</th>
                <th className="px-4 py-3">Start → End</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Cycle</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((m) => {
                const mbr = getMember(m.memberId)
                const pct = m.allowedCredits > 0 ? Math.min(100, Math.round((m.usedCredits / m.allowedCredits) * 100)) : 0
                const expiring = m.status === 'active' && isExpiringWithinDays(m.endDate, settings.expiryWarningDays)
                return (
                  <tr key={m.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-accent">
                      <button type="button" onClick={() => setParams({ highlight: m.id })} className="hover:underline">
                        {m.refCode}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{mbr?.alias ?? 'Member'}</div>
                      <div className="text-[11px] text-ink-muted">{mbr?.companyName}</div>
                    </td>
                    <td className="px-4 py-3 text-ink">{m.planNameSnapshot}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className={`h-full rounded-full ${pct > 85 ? 'bg-amber-500' : 'bg-accent'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-[11px] text-ink">
                          {m.usedCredits}/{m.allowedCredits}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <div className="text-ink">{formatDateSafe(m.startDate)} → {formatDateSafe(m.endDate)}</div>
                      {expiring && <span className="text-[10px] font-semibold text-amber-600">Expiring soon</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium text-ink">{formatInr(m.priceInr)}</td>
                    <td className="px-4 py-3 capitalize text-ink-muted">{m.billingCycle}</td>
                    <td className="px-4 py-3"><StatusBadge status={m.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenewTarget(m)
                            setRenewDate(format(addDays(new Date(m.endDate), 30), 'yyyy-MM-dd'))
                          }}
                          className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Renew plan"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(m)
                            setAdjustDelta(5)
                            setAdjustNote('')
                          }}
                          className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Adjust credits"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleArchiveMembership(m.id)}
                          className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Archive / Restore"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Membership Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Sign Fictional Membership / Pass"
        description="Assigns a plan snapshot, grants initial credits to the ledger, and optionally posts a draft/posted demo invoice."
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg bg-surface-muted/70 px-3 py-2 text-xs">
            <span className="font-medium text-ink">Member Selection</span>
            <button
              type="button"
              onClick={() => setNewMemberMode((v) => !v)}
              className="font-semibold text-accent hover:underline"
            >
              {newMemberMode ? 'Select existing member' : '+ Quick add demo member'}
            </button>
          </div>

          {newMemberMode ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Member Alias *</label>
                <input
                  type="text"
                  required
                  value={newMemberAlias}
                  onChange={(e) => setNewMemberAlias(e.target.value)}
                  placeholder="e.g. Suresh Raman"
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Company / Team Name</label>
                <input
                  type="text"
                  value={newMemberCompany}
                  onChange={(e) => setNewMemberCompany(e.target.value)}
                  placeholder="e.g. Coromandel AI (Demo)"
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Member Alias *</label>
              <select
                value={form.memberId}
                onChange={(e) => setForm({ ...form, memberId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.alias} — {m.companyName} ({m.refCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Plan Template *</label>
              <select
                value={form.planId}
                onChange={(e) => setForm({ ...form, planId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {planTemplates.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatInr(p.priceInr)} ({p.includedCredits} cr)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Primary Location *</label>
              <select
                value={form.locationId}
                onChange={(e) => setForm({ ...form, locationId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Start Date *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">End Date *</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Assigned Desk (optional)</label>
              <select
                value={form.assignedDeskId}
                onChange={(e) => setForm({ ...form, assignedDeskId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">None (Floating / Pass)</option>
                {spaces.filter((s) => !s.archived && s.resourceType === 'desk').map((sp) => (
                  <option key={sp.id} value={sp.id}>{sp.deskId} · {sp.seatType} ({sp.floor})</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-center gap-2 pt-4">
              <label className="inline-flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={form.generateInvoice}
                  onChange={(e) => setForm({ ...form, generateInvoice: e.target.checked })}
                  className="accent-accent"
                />
                Auto-post demo invoice in Billing
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={form.autoRenew}
                  onChange={(e) => setForm({ ...form, autoRenew: e.target.checked })}
                  className="accent-accent"
                />
                Flag for auto-renewal reminder
              </label>
            </div>
          </div>

          {selectedPlan && (
            <div className="rounded-lg border border-accent/25 bg-accent-soft/50 p-3 text-xs">
              <div className="font-semibold text-accent">Plan Snapshot: {selectedPlan.name}</div>
              <div className="mt-1 flex flex-wrap gap-4 text-ink-muted">
                <span>Price: <strong className="text-ink">{formatInr(selectedPlan.priceInr)}</strong></span>
                <span>Deposit: <strong className="text-ink">{formatInr(selectedPlan.depositInr)}</strong></span>
                <span>Credits: <strong className="text-ink">{selectedPlan.includedCredits}</strong></span>
                <span>Freeze: <span className="text-ink">{selectedPlan.freezeRule}</span></span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Activate Membership
            </button>
          </div>
        </form>
      </Modal>

      {/* Renew Modal */}
      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title={`Renew ${renewTarget?.refCode ?? ''}`}
        description="Extends end date and grants a fresh cycle of plan credits in the usage ledger."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setRenewTarget(null)} className="rounded-lg border border-border px-3 py-2 text-xs">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!renewTarget) return
                const res = renewMembership(renewTarget.id, renewDate)
                if (res.ok) setRenewTarget(null)
              }}
              className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              Confirm Renewal
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-ink-muted">
            Current end date: <strong className="text-ink">{renewTarget?.endDate}</strong>
          </p>
          <div>
            <label className="mb-1 block font-medium text-ink">New End Date</label>
            <input
              type="date"
              value={renewDate}
              onChange={(e) => setRenewDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
        </div>
      </Modal>

      {/* Adjust Credits Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Credits — ${adjustTarget?.refCode ?? ''}`}
        description="Posts an explicit entry into the membership credit ledger."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-lg border border-border px-3 py-2 text-xs">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!adjustTarget) return
                const res = adjustMembershipCredits(adjustTarget.id, Number(adjustDelta), 0, adjustNote || 'Manual demo adjustment')
                if (res.ok) setAdjustTarget(null)
              }}
              className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              Apply Adjustment
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-ink">Credit Delta (positive or negative)</label>
            <input
              type="number"
              value={adjustDelta}
              onChange={(e) => setAdjustDelta(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink">Adjustment Note</label>
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder="Reason for manual credit grant/deduction"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailMembership)}
        onClose={() => setParams({})}
        title={detailMembership ? `${detailMembership.refCode} · ${getMember(detailMembership.memberId)?.alias ?? ''}` : ''}
        description={detailMembership ? `${detailMembership.planNameSnapshot} · ${getLocName(detailMembership.locationId)}` : ''}
        size="lg"
        footer={
          detailMembership && (
            <>
              <button
                type="button"
                onClick={() =>
                  updateMembership(
                    detailMembership.id,
                    { status: detailMembership.status === 'frozen' ? 'active' : 'frozen' },
                    detailMembership.status === 'frozen' ? 'Unfroze membership' : 'Froze membership',
                  )
                }
                className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                {detailMembership.status === 'frozen' ? 'Unfreeze Plan' : 'Freeze Plan'}
              </button>
              <Link
                to={`/reservations?new=1&memberId=${detailMembership.memberId}`}
                className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
              >
                Reserve Slot
              </Link>
            </>
          )
        }
      >
        {detailMembership && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-muted/60 p-3 sm:grid-cols-4">
              <div><span className="text-ink-muted">Status</span><div className="mt-0.5"><StatusBadge status={detailMembership.status} /></div></div>
              <div><span className="text-ink-muted">Credits Remaining</span><div className="font-semibold text-ink">{detailMembership.allowedCredits - detailMembership.usedCredits} / {detailMembership.allowedCredits}</div></div>
              <div><span className="text-ink-muted">Price</span><div className="font-semibold text-ink">{formatInr(detailMembership.priceInr)}</div></div>
              <div><span className="text-ink-muted">Validity</span><div className="font-medium text-ink">{detailMembership.startDate} → {detailMembership.endDate}</div></div>
            </div>

            <div>
              <h3 className="mb-1.5 font-semibold text-ink">Credit Usage Ledger</h3>
              {detailMembership.creditLedger.length === 0 ? (
                <p className="text-ink-muted">No ledger movements recorded yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {detailMembership.creditLedger.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-medium text-ink">{entry.note}</span>
                        <div className="text-[10px] text-ink-muted">{entry.actorName} · {formatDateTimeSafe(entry.timestamp)}</div>
                      </div>
                      <span className={`font-mono font-semibold ${entry.deltaCredits >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {entry.deltaCredits >= 0 ? '+' : ''}{entry.deltaCredits} cr
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <h3 className="mb-1.5 font-semibold text-ink">Linked Reservations</h3>
                {reservations.filter((r) => r.membershipId === detailMembership.id).length === 0 ? (
                  <p className="text-ink-muted">None linked.</p>
                ) : (
                  <ul className="space-y-1">
                    {reservations.filter((r) => r.membershipId === detailMembership.id).map((r) => (
                      <li key={r.id} className="flex items-center justify-between rounded bg-surface-muted/50 px-2.5 py-1.5">
                        <span className="font-mono text-[11px]">{r.refCode} ({r.date})</span>
                        <StatusBadge status={r.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="mb-1.5 font-semibold text-ink">Linked Invoices</h3>
                {invoices.filter((i) => i.membershipId === detailMembership.id).length === 0 ? (
                  <p className="text-ink-muted">None linked.</p>
                ) : (
                  <ul className="space-y-1">
                    {invoices.filter((i) => i.membershipId === detailMembership.id).map((i) => (
                      <li key={i.id} className="flex items-center justify-between rounded bg-surface-muted/50 px-2.5 py-1.5">
                        <span className="font-mono text-[11px]">{i.refCode} · {formatInr(i.totalInr)}</span>
                        <StatusBadge status={i.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
