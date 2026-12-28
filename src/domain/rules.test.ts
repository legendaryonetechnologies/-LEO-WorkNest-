import { describe, expect, it } from 'vitest'
import {
  calculateDurationHours,
  calculateReservationQuote,
  findConflictingReservation,
  hasTimeOverlap,
  recalculateInvoiceTotals,
} from './rules'
import type { Reservation, SpaceResource } from './types'

const mockSpace: SpaceResource = {
  id: 'spc-test',
  refCode: 'SPC-TEST-1',
  locationId: 'loc-chn',
  floor: 'Floor 1',
  zone: 'Open Studio',
  resourceType: 'meeting_room',
  deskId: 'MR-T',
  seatType: 'Boardroom',
  capacity: 10,
  hourlyRateInr: 1200,
  dailyRateInr: 5500,
  creditCostPerHour: 4,
  amenities: [],
  status: 'available',
  gridRow: 1,
  gridCol: 1,
  revisions: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

describe('LEO WorkNest business rules', () => {
  it('computes duration hours accurately', () => {
    expect(calculateDurationHours('09:00', '11:30')).toBe(2.5)
    expect(calculateDurationHours('14:00', '12:00')).toBe(0)
  })

  it('detects overlapping reservation slots without flagging adjacent slots', () => {
    expect(hasTimeOverlap('10:00', '12:00', '11:00', '13:00')).toBe(true)
    expect(hasTimeOverlap('10:00', '12:00', '12:00', '14:00')).toBe(false)

    const existing: Reservation[] = [
      {
        id: 'r1',
        refCode: 'RES-1',
        memberId: 'm1',
        resourceId: 'spc-test',
        locationId: 'loc-chn',
        date: '2026-12-28',
        startTime: '10:00',
        endTime: '12:00',
        durationHours: 2,
        guestCount: 4,
        bookingMode: 'plan_credit',
        rateSnapshotInr: 1200,
        estimatedChargeInr: 0,
        estimatedCredits: 8,
        status: 'confirmed',
        createdAt: '2026-12-27T10:00:00Z',
        updatedAt: '2026-12-27T10:00:00Z',
      },
    ]

    expect(
      findConflictingReservation(existing, {
        resourceId: 'spc-test',
        date: '2026-12-28',
        startTime: '11:00',
        endTime: '13:00',
      })?.refCode,
    ).toBe('RES-1')

    expect(
      findConflictingReservation(existing, {
        resourceId: 'spc-test',
        date: '2026-12-28',
        startTime: '12:00',
        endTime: '14:00',
      }),
    ).toBeUndefined()
  })

  it('calculates reservation quotes for plan credits and paid bookings', () => {
    expect(calculateReservationQuote(mockSpace, 2, 'plan_credit')).toEqual({
      estimatedChargeInr: 0,
      estimatedCredits: 8,
    })
    expect(calculateReservationQuote(mockSpace, 3, 'paid_booking')).toEqual({
      estimatedChargeInr: 3600,
      estimatedCredits: 0,
    })
    expect(calculateReservationQuote(mockSpace, 8, 'paid_booking')).toEqual({
      estimatedChargeInr: 5500,
      estimatedCredits: 0,
    })
  })

  it('reconciles invoice totals, taxes, deposits, payments, and balances', () => {
    const calc = recalculateInvoiceTotals({
      planChargeInr: 10000,
      bookingChargeInr: 2000,
      discountInr: 2000,
      depositInr: 5000,
      depositSettledInr: 1000,
      taxRatePercent: 18,
      status: 'posted',
      payments: [
        {
          id: 'p1',
          timestamp: '2026-12-28T10:00:00Z',
          amountInr: 10000,
          method: 'UPI (Demo)',
          referenceNote: 'TEST',
          recordedBy: 'Tester',
        },
      ],
    })
    // subtotal = 10000, tax = 1800, netDeposit = 4000 -> total = 15800
    expect(calc.subtotalInr).toBe(10000)
    expect(calc.taxAmountInr).toBe(1800)
    expect(calc.totalInr).toBe(15800)
    expect(calc.paidInr).toBe(10000)
    expect(calc.balanceInr).toBe(5800)
    expect(calc.derivedStatus).toBe('partially_paid')
  })
})
