import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  IndianRupee,
  Plus,
  Printer,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
} from 'lucide-react'
import { addDays, format } from 'date-fns'
import { useWorkNestStore } from '../store/useWorkNestStore'
import type { InvoiceRecord, PaymentMethod } from '../domain/types'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { BrandLogo } from '../components/ui/BrandLogo'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { formatDateSafe, formatDateTimeSafe, formatInr } from '../lib/format'

export function BillingPage() {
  const [params, setParams] = useSearchParams()
  const invoices = useWorkNestStore((s) => s.invoices)
  const members = useWorkNestStore((s) => s.members)
  const locations = useWorkNestStore((s) => s.locations)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)

  const createInvoice = useWorkNestStore((s) => s.createInvoice)
  const recordPayment = useWorkNestStore((s) => s.recordPayment)
  const recordRefund = useWorkNestStore((s) => s.recordRefund)
  const settleDeposit = useWorkNestStore((s) => s.settleDeposit)
  const updateInvoiceStatus = useWorkNestStore((s) => s.updateInvoiceStatus)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [payTarget, setPayTarget] = useState<InvoiceRecord | null>(null)
  const [payAmount, setPayAmount] = useState(0)
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI (Demo)')
  const [payNote, setPayNote] = useState('')
  const [refundTarget, setRefundTarget] = useState<InvoiceRecord | null>(null)
  const [refundAmount, setRefundAmount] = useState(0)
  const [refundReason, setRefundReason] = useState('')

  const [form, setForm] = useState({
    memberId: members[0]?.id ?? '',
    locationId: selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id ?? ''),
    dueDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
    planChargeInr: 9500,
    bookingChargeInr: 0,
    discountInr: 0,
    depositInr: 0,
    status: 'posted' as 'draft' | 'posted',
    notes: '',
  })

  const highlightedId = params.get('highlight')
  const detailInv = highlightedId ? invoices.find((i) => i.id === highlightedId) ?? null : null

  const getMember = (id: string) => members.find((m) => m.id === id)

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (selectedLocationId !== 'all' && inv.locationId !== selectedLocationId) return false
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false
      const q = search.trim().toLowerCase()
      if (q) {
        return (
          inv.refCode.toLowerCase().includes(q) ||
          (getMember(inv.memberId)?.alias || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [invoices, selectedLocationId, statusFilter, search, members])

  const summary = useMemo(() => {
    const valid = filtered.filter((i) => i.status !== 'voided' && i.status !== 'reversed')
    return {
      billed: valid.reduce((s, i) => s + i.totalInr, 0),
      collected: valid.reduce((s, i) => s + (i.paidInr - i.refundedInr), 0),
      outstanding: valid.reduce((s, i) => s + i.balanceInr, 0),
      depositsHeld: valid.reduce((s, i) => s + (i.depositInr - i.depositSettledInr), 0),
    }
  }, [filtered])

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    const res = createInvoice({
      memberId: form.memberId,
      locationId: form.locationId,
      dueDate: form.dueDate,
      planChargeInr: Number(form.planChargeInr),
      bookingChargeInr: Number(form.bookingChargeInr),
      discountInr: Number(form.discountInr),
      depositInr: Number(form.depositInr),
      status: form.status,
      notes: form.notes || undefined,
    })
    if (res.ok) setCreateOpen(false)
  }

  const exportHeaders = ['Invoice Ref', 'Member', 'Issue Date', 'Due Date', 'Plan', 'Booking', 'Discount', 'Deposit', 'Total (INR)', 'Paid', 'Balance', 'Status']
  const exportRows = filtered.map((i) => [
    i.refCode,
    getMember(i.memberId)?.alias ?? 'Member',
    i.issueDate,
    i.dueDate,
    i.planChargeInr,
    i.bookingChargeInr,
    i.discountInr,
    i.depositInr,
    i.totalInr,
    i.paidInr,
    i.balanceInr,
    i.status,
  ])

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Billing &amp; Accounts
          </h1>
          <p className="text-xs text-ink-muted">
            Demo invoices, booking charges, discounts, deposits, local payments, and refund records (INR). No live payment gateway.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-invoices', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-invoices', 'Invoices', exportHeaders, exportRows)}
            onPdf={() =>
              downloadPdfTable(
                'leo-worknest-invoices',
                'Billing & Invoices Ledger',
                `Filtered records: ${filtered.length} · Currency: INR (Demo)`,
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
            New Invoice
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 no-print">
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Total Billed</span>
          <div className="mt-1 font-display text-xl font-semibold text-ink tabular-nums">{formatInr(summary.billed)}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Net Collected (Demo)</span>
          <div className="mt-1 font-display text-xl font-semibold text-accent tabular-nums">{formatInr(summary.collected)}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Outstanding Balance</span>
          <div className="mt-1 font-display text-xl font-semibold text-rose-700 dark:text-rose-400 tabular-nums">{formatInr(summary.outstanding)}</div>
        </div>
        <div className="rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-[11px] font-medium text-ink-muted">Deposits Held</span>
          <div className="mt-1 font-display text-xl font-semibold text-ink tabular-nums">{formatInr(summary.depositsHeld)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 no-print">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice ref or member…"
            className="w-56 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="posted">Posted</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="voided">Voided</option>
          <option value="reversed">Reversed</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={ReceiptIndianRupee}
          title="No invoices found"
          description="Create a new invoice or adjust your status filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface no-print">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Invoice ID</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Plan / Booking</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Deposit</th>
                <th className="px-4 py-3">Total (incl. tax)</th>
                <th className="px-4 py-3">Paid / Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 font-mono text-[11px] font-semibold text-accent">
                    <button type="button" onClick={() => setParams({ highlight: inv.id })} className="hover:underline">
                      {inv.refCode}
                    </button>
                    <div className="font-sans text-[10px] font-normal text-ink-muted">Due {formatDateSafe(inv.dueDate)}</div>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">{getMember(inv.memberId)?.alias ?? 'Member'}</td>
                  <td className="px-4 py-3 tabular-nums text-[11px]">
                    <div className="text-ink">Plan: {formatInr(inv.planChargeInr)}</div>
                    <div className="text-ink-muted">Book: {formatInr(inv.bookingChargeInr)}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-ink-muted">{formatInr(inv.discountInr)}</td>
                  <td className="px-4 py-3 tabular-nums text-ink-muted">
                    {formatInr(inv.depositInr - inv.depositSettledInr)}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-semibold text-ink">{formatInr(inv.totalInr)}</td>
                  <td className="px-4 py-3 tabular-nums text-[11px]">
                    <div className="text-emerald-700 dark:text-emerald-400">Paid: {formatInr(inv.paidInr)}</div>
                    <div className="text-rose-700 dark:text-rose-400">Bal: {formatInr(inv.balanceInr)}</div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {inv.balanceInr > 0 && inv.status !== 'voided' && inv.status !== 'reversed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(inv)
                            setPayAmount(inv.balanceInr)
                            setPayNote('')
                          }}
                          className="inline-flex items-center gap-1 rounded bg-accent px-2 py-1 text-[10px] font-semibold text-white hover:bg-accent-hover"
                        >
                          <IndianRupee className="h-3 w-3" /> Pay
                        </button>
                      )}
                      {inv.paidInr - inv.refundedInr > 0 && inv.status !== 'reversed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTarget(inv)
                            setRefundAmount(inv.paidInr - inv.refundedInr)
                            setRefundReason('')
                          }}
                          className="rounded p-1.5 text-amber-700 hover:bg-amber-50"
                          title="Record refund"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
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

      {/* Printable Invoice View when detailInv is open */}
      {detailInv && (
        <div className="print-only p-6">
          <div className="flex items-start justify-between border-b border-gray-300 pb-4">
            <div className="flex items-center gap-3">
              {settings.printShowLogo && <BrandLogo />}
              <div>
                <h1 className="text-xl font-bold text-gray-900">{settings.businessName}</h1>
                <p className="text-xs text-gray-600">{settings.registeredAddress}</p>
                <p className="text-[11px] text-gray-500">{settings.gstDemoLabel}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold text-gray-900">{detailInv.refCode}</div>
              <div className="text-xs text-gray-600">Issue: {detailInv.issueDate}</div>
              <div className="text-xs text-gray-600">Due: {detailInv.dueDate}</div>
            </div>
          </div>
          <div className="my-4 text-xs">
            <strong>Billed To:</strong> {getMember(detailInv.memberId)?.alias} — {getMember(detailInv.memberId)?.companyName}
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-400 text-left">
                <th className="py-2">Description</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Price</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {detailInv.lineItems.map((li) => (
                <tr key={li.id} className="border-b border-gray-200">
                  <td className="py-2">{li.description}</td>
                  <td className="py-2 text-right">{li.quantity}</td>
                  <td className="py-2 text-right">{formatInr(li.unitPriceInr)}</td>
                  <td className="py-2 text-right">{formatInr(li.amountInr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 ml-auto w-64 space-y-1 text-xs">
            <div className="flex justify-between"><span>Subtotal (after discount)</span><span>{formatInr(detailInv.subtotalInr)}</span></div>
            <div className="flex justify-between"><span>Tax ({detailInv.taxRatePercent}% Demo)</span><span>{formatInr(detailInv.taxAmountInr)}</span></div>
            <div className="flex justify-between"><span>Deposit</span><span>{formatInr(detailInv.depositInr - detailInv.depositSettledInr)}</span></div>
            <div className="flex justify-between border-t border-gray-400 pt-1 text-sm font-bold"><span>Total</span><span>{formatInr(detailInv.totalInr)}</span></div>
            <div className="flex justify-between"><span>Paid</span><span>{formatInr(detailInv.paidInr)}</span></div>
            <div className="flex justify-between font-semibold"><span>Balance Due</span><span>{formatInr(detailInv.balanceInr)}</span></div>
          </div>
          <p className="mt-8 border-t border-gray-200 pt-3 text-[10px] text-gray-500">
            {settings.invoiceFooterNote} {settings.printShowPoweredBy && '· Powered by Legendary One'}
          </p>
        </div>
      )}

      {/* Create Invoice Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Demo Invoice" size="md">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-ink">Member *</label>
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-ink">Plan Charge (INR)</label>
              <input type="number" min={0} value={form.planChargeInr} onChange={(e) => setForm({ ...form, planChargeInr: Number(e.target.value) })} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink">Booking Charge (INR)</label>
              <input type="number" min={0} value={form.bookingChargeInr} onChange={(e) => setForm({ ...form, bookingChargeInr: Number(e.target.value) })} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink">Discount (INR)</label>
              <input type="number" min={0} value={form.discountInr} onChange={(e) => setForm({ ...form, discountInr: Number(e.target.value) })} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink">Security Deposit (INR)</label>
              <input type="number" min={0} value={form.depositInr} onChange={(e) => setForm({ ...form, depositInr: Number(e.target.value) })} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink">Due Date</label>
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'posted' })} className="w-full rounded-lg border border-border bg-surface px-3 py-2">
                <option value="draft">Draft</option>
                <option value="posted">Posted</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-border px-3.5 py-2">Cancel</button>
            <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-semibold text-white">Create Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Demo Payment — ${payTarget?.refCode ?? ''}`}
        description="Local manual entry only. No real bank or UPI transaction occurs."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border border-border px-3 py-2 text-xs">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!payTarget) return
                const res = recordPayment(payTarget.id, Number(payAmount), payMethod, payNote)
                if (res.ok) setPayTarget(null)
              }}
              className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              Save Payment
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-ink">Amount (INR, max {formatInr(payTarget?.balanceInr ?? 0)})</label>
            <input type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink">Method (Simulated)</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="w-full rounded-lg border border-border bg-surface px-3 py-2">
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="Card (Demo)">Card (Demo)</option>
              <option value="Cash (Demo)">Cash (Demo)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink">Reference Note</label>
            <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="e.g. DEMO-UPI-1234" className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
          </div>
        </div>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Record Demo Refund — ${refundTarget?.refCode ?? ''}`}
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setRefundTarget(null)} className="rounded-lg border border-border px-3 py-2 text-xs">Cancel</button>
            <button
              type="button"
              onClick={() => {
                if (!refundTarget) return
                const res = recordRefund(refundTarget.id, Number(refundAmount), refundReason || 'Demo refund credit note')
                if (res.ok) setRefundTarget(null)
              }}
              className="rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white"
            >
              Record Refund
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-ink">Refund Amount (INR)</label>
            <input type="number" min={1} value={refundAmount} onChange={(e) => setRefundAmount(Number(e.target.value))} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-medium text-ink">Reason / Credit Note Ref</label>
            <input type="text" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="w-full rounded-lg border border-border bg-surface px-3 py-2" />
          </div>
        </div>
      </Modal>

      {/* Invoice Detail Modal */}
      <Modal
        open={Boolean(detailInv)}
        onClose={() => setParams({})}
        title={detailInv?.refCode ?? ''}
        description={detailInv ? `${getMember(detailInv.memberId)?.alias} · Due ${detailInv.dueDate}` : ''}
        size="lg"
        footer={
          detailInv && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Invoice
              </button>
              {detailInv.depositInr - detailInv.depositSettledInr > 0 && (
                <button
                  type="button"
                  onClick={() => settleDeposit(detailInv.id, detailInv.depositInr - detailInv.depositSettledInr, 'Full demo settlement')}
                  className="rounded-lg border border-accent bg-accent-soft px-3 py-2 text-xs font-semibold text-accent"
                >
                  Settle Deposit
                </button>
              )}
              {detailInv.status === 'draft' && (
                <button
                  type="button"
                  onClick={() => updateInvoiceStatus(detailInv.id, 'posted')}
                  className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Post Invoice
                </button>
              )}
              {detailInv.status !== 'voided' && detailInv.status !== 'reversed' && (
                <button
                  type="button"
                  onClick={() => updateInvoiceStatus(detailInv.id, 'voided', 'Voided locally')}
                  className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  Void
                </button>
              )}
            </>
          )
        }
      >
        {detailInv && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-muted/60 p-3 sm:grid-cols-4">
              <div><span className="text-ink-muted">Subtotal</span><div className="font-semibold text-ink">{formatInr(detailInv.subtotalInr)}</div></div>
              <div><span className="text-ink-muted">Tax ({detailInv.taxRatePercent}%)</span><div className="font-semibold text-ink">{formatInr(detailInv.taxAmountInr)}</div></div>
              <div><span className="text-ink-muted">Total</span><div className="font-bold text-ink">{formatInr(detailInv.totalInr)}</div></div>
              <div><span className="text-ink-muted">Status</span><div className="mt-0.5"><StatusBadge status={detailInv.status} /></div></div>
            </div>

            <div>
              <h3 className="mb-1.5 font-semibold text-ink">Line Items</h3>
              <div className="divide-y divide-border rounded-lg border border-border">
                {detailInv.lineItems.map((li) => (
                  <div key={li.id} className="flex items-center justify-between px-3 py-2">
                    <span>{li.description} (×{li.quantity})</span>
                    <span className="font-medium tabular-nums">{formatInr(li.amountInr)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-1.5 font-semibold text-ink">Payments &amp; Refunds Ledger</h3>
              {detailInv.payments.length === 0 ? (
                <p className="text-ink-muted">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {detailInv.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-medium text-ink">{p.method}</span> · {p.referenceNote}
                        <div className="text-[10px] text-ink-muted">{p.recordedBy} · {formatDateTimeSafe(p.timestamp)}</div>
                      </div>
                      <span className={`font-mono font-semibold ${p.isRefund ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {p.isRefund ? '-' : '+'}{formatInr(p.amountInr)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
