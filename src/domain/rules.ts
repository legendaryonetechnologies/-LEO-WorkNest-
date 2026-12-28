import type { InvoiceRecord, Reservation, SpaceResource } from './types'

export function roundCurrency(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n))
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

export function calculateDurationHours(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime)
  if (diff <= 0) return 0
  return Math.round((diff / 60) * 100) / 100
}

export function hasTimeOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const a1 = timeToMinutes(startA)
  const a2 = timeToMinutes(endA)
  const b1 = timeToMinutes(startB)
  const b2 = timeToMinutes(endB)
  return a1 < b2 && b1 < a2
}

export function findConflictingReservation(
  reservations: Reservation[],
  candidate: {
    resourceId: string
    date: string
    startTime: string
    endTime: string
    excludeId?: string
  },
): Reservation | undefined {
  return reservations.find((r) => {
    if (r.archived) return false
    if (candidate.excludeId && r.id === candidate.excludeId) return false
    if (r.resourceId !== candidate.resourceId) return false
    if (r.date !== candidate.date) return false
    if (r.status === 'cancelled' || r.status === 'no_show' || r.status === 'completed') {
      return false
    }
    return hasTimeOverlap(candidate.startTime, candidate.endTime, r.startTime, r.endTime)
  })
}

export function calculateReservationQuote(
  space: SpaceResource,
  durationHours: number,
  bookingMode: 'plan_credit' | 'paid_booking',
): { estimatedChargeInr: number; estimatedCredits: number } {
  const safeHours = Math.max(0, durationHours)
  if (bookingMode === 'plan_credit') {
    return {
      estimatedChargeInr: 0,
      estimatedCredits: roundCurrency(safeHours * space.creditCostPerHour),
    }
  }
  if (safeHours >= 7 && space.dailyRateInr > 0) {
    return {
      estimatedChargeInr: roundCurrency(space.dailyRateInr),
      estimatedCredits: 0,
    }
  }
  return {
    estimatedChargeInr: roundCurrency(safeHours * space.hourlyRateInr),
    estimatedCredits: 0,
  }
}

export function recalculateInvoiceTotals(
  inv: Pick<
    InvoiceRecord,
    | 'planChargeInr'
    | 'bookingChargeInr'
    | 'discountInr'
    | 'depositInr'
    | 'depositSettledInr'
    | 'taxRatePercent'
    | 'payments'
    | 'status'
  >,
): {
  subtotalInr: number
  taxAmountInr: number
  totalInr: number
  paidInr: number
  refundedInr: number
  balanceInr: number
  derivedStatus: InvoiceRecord['status']
} {
  const gross = Math.max(0, inv.planChargeInr) + Math.max(0, inv.bookingChargeInr)
  const discount = Math.min(gross, Math.max(0, inv.discountInr))
  const subtotalInr = roundCurrency(Math.max(0, gross - discount))
  const taxAmountInr = roundCurrency(subtotalInr * (Math.max(0, inv.taxRatePercent) / 100))
  const netDeposit = Math.max(0, inv.depositInr - Math.max(0, inv.depositSettledInr))
  const totalInr = roundCurrency(subtotalInr + taxAmountInr + netDeposit)

  let paidInr = 0
  let refundedInr = 0
  for (const p of inv.payments) {
    if (p.isRefund) {
      refundedInr += Math.max(0, p.amountInr)
    } else {
      paidInr += Math.max(0, p.amountInr)
    }
  }
  paidInr = roundCurrency(paidInr)
  refundedInr = roundCurrency(refundedInr)
  const netPaid = roundCurrency(paidInr - refundedInr)
  const balanceInr = roundCurrency(Math.max(0, totalInr - netPaid))

  let derivedStatus: InvoiceRecord['status'] = inv.status
  if (inv.status === 'voided' || inv.status === 'reversed' || inv.status === 'draft') {
    derivedStatus = inv.status
  } else if (balanceInr === 0 && totalInr > 0) {
    derivedStatus = 'paid'
  } else if (netPaid > 0 && balanceInr > 0) {
    derivedStatus = 'partially_paid'
  }

  return {
    subtotalInr,
    taxAmountInr,
    totalInr,
    paidInr,
    refundedInr,
    balanceInr,
    derivedStatus,
  }
}

export function isExpiringWithinDays(endDateIso: string, days: number, refDate = new Date()): boolean {
  const end = new Date(`${endDateIso}T23:59:59`)
  if (Number.isNaN(end.getTime())) return false
  const diffMs = end.getTime() - refDate.getTime()
  const diffDays = diffMs / (1000 * 60 * 60 * 24)
  return diffDays >= 0 && diffDays <= days
}
