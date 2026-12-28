import { create } from 'zustand'
import type {
  AuditEntry,
  CheckInRecord,
  FacilityRequest,
  InvoiceLineItem,
  InvoiceRecord,
  MemberRecord,
  Membership,
  PaymentMethod,
  Reservation,
  RoleId,
  SpaceResource,
  WorkNestSettings,
  WorkNestStateData,
} from '../domain/types'
import { ROLE_META } from '../domain/types'
import {
  calculateDurationHours,
  calculateReservationQuote,
  findConflictingReservation,
  recalculateInvoiceTotals,
  roundCurrency,
} from '../domain/rules'
import { createSeedState } from '../data/seed'
import { createId, padRef } from '../lib/id'
import { loadPersistedState, savePersistedState } from './storage'

export interface ToastItem {
  id: string
  title: string
  description?: string
  type: 'success' | 'error' | 'warning' | 'info'
}

export interface ActionResult<T = void> {
  ok: boolean
  error?: string
  data?: T
}

interface WorkNestStore extends WorkNestStateData {
  toasts: ToastItem[]
  selectedLocationId: string // 'all' or locationId
  dismissToast: (id: string) => void
  pushToast: (toast: Omit<ToastItem, 'id'>) => void
  setSelectedLocationId: (locationId: string) => void
  setActiveRole: (role: RoleId) => void
  toggleTheme: () => void

  // Notifications
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void

  // Spaces
  createSpace: (
    input: Omit<SpaceResource, 'id' | 'refCode' | 'revisions' | 'createdAt' | 'updatedAt'> & {
      refCode?: string
    },
  ) => ActionResult<SpaceResource>
  updateSpace: (
    id: string,
    patch: Partial<SpaceResource>,
    revisionNote?: string,
  ) => ActionResult
  toggleArchiveSpace: (id: string) => ActionResult

  // Members & Memberships
  createMember: (
    input: Omit<MemberRecord, 'id' | 'refCode' | 'joinedAt' | 'active'>,
  ) => ActionResult<MemberRecord>
  createMembership: (input: {
    memberId: string
    planId: string
    locationId: string
    startDate: string
    endDate: string
    priceInr?: number
    depositInr?: number
    allowedCredits?: number
    allowedHours?: number
    assignedDeskId?: string
    autoRenew?: boolean
    notes?: string
    generateInvoice?: boolean
  }) => ActionResult<Membership>
  updateMembership: (id: string, patch: Partial<Membership>, note?: string) => ActionResult
  renewMembership: (id: string, newEndDate: string) => ActionResult
  adjustMembershipCredits: (
    id: string,
    deltaCredits: number,
    deltaHours: number,
    note: string,
  ) => ActionResult
  toggleArchiveMembership: (id: string) => ActionResult

  // Reservations
  createReservation: (input: {
    memberId: string
    membershipId?: string
    resourceId: string
    date: string
    startTime: string
    endTime: string
    guestCount: number
    bookingMode: 'plan_credit' | 'paid_booking'
    purpose?: string
    status?: Reservation['status']
  }) => ActionResult<Reservation>
  updateReservationStatus: (
    id: string,
    status: Reservation['status'],
    reason?: string,
  ) => ActionResult
  toggleArchiveReservation: (id: string) => ActionResult

  // Check-ins & Idempotent Credit Redemption
  checkInFromReservation: (reservationId: string, note?: string) => ActionResult<CheckInRecord>
  createWalkInCheckIn: (input: {
    memberId: string
    membershipId?: string
    resourceId: string
    consumedHours: number
    redeemCredit: boolean
    adjustmentNote?: string
  }) => ActionResult<CheckInRecord>
  checkOutRecord: (checkInId: string, finalHours?: number, note?: string) => ActionResult
  markCheckInNoShow: (checkInId: string, note?: string) => ActionResult
  applyRedemptionOnce: (checkInId: string, creditsToRedeem: number, note?: string) => ActionResult

  // Community & Facility Requests
  createFacilityRequest: (
    input: Omit<
      FacilityRequest,
      'id' | 'refCode' | 'comments' | 'createdAt' | 'updatedAt'
    >,
  ) => ActionResult<FacilityRequest>
  updateFacilityRequest: (id: string, patch: Partial<FacilityRequest>) => ActionResult
  addRequestComment: (id: string, text: string) => ActionResult
  registerMemberForEvent: (requestId: string, memberId: string) => ActionResult
  toggleArchiveFacilityRequest: (id: string) => ActionResult

  // Billing & Accounts
  createInvoice: (input: {
    memberId: string
    membershipId?: string
    reservationId?: string
    locationId: string
    dueDate: string
    planChargeInr: number
    bookingChargeInr: number
    discountInr: number
    depositInr: number
    taxRatePercent?: number
    notes?: string
    lineItems?: InvoiceLineItem[]
    status?: 'draft' | 'posted'
  }) => ActionResult<InvoiceRecord>
  recordPayment: (
    invoiceId: string,
    amountInr: number,
    method: PaymentMethod,
    referenceNote: string,
  ) => ActionResult
  recordRefund: (
    invoiceId: string,
    amountInr: number,
    reason: string,
  ) => ActionResult
  settleDeposit: (invoiceId: string, amountInr: number, note: string) => ActionResult
  updateInvoiceStatus: (
    invoiceId: string,
    status: InvoiceRecord['status'],
    note?: string,
  ) => ActionResult

  // Settings & Data Management
  updateSettings: (patch: Partial<WorkNestSettings>) => void
  importFullBackup: (data: WorkNestStateData) => ActionResult
  resetDemoData: () => void
}

function getInitialData(): WorkNestStateData {
  const loaded = loadPersistedState()
  if (loaded) return loaded
  const seeded = createSeedState()
  savePersistedState(seeded)
  return seeded
}

function makeAudit(
  state: WorkNestStateData,
  action: string,
  entityType: string,
  entityId: string,
  entityRef: string,
  summary: string,
  severity: AuditEntry['severity'] = 'info',
): AuditEntry {
  return {
    id: createId('aud'),
    timestamp: new Date().toISOString(),
    actorName: ROLE_META[state.activeRole].demoName,
    actorRole: state.activeRole,
    action,
    entityType,
    entityId,
    entityRef,
    summary,
    severity,
  }
}

function persistSnapshot(s: WorkNestStore): void {
  const data: WorkNestStateData = {
    schemaVersion: s.schemaVersion,
    activeRole: s.activeRole,
    locations: s.locations,
    spaces: s.spaces,
    planTemplates: s.planTemplates,
    members: s.members,
    memberships: s.memberships,
    reservations: s.reservations,
    checkIns: s.checkIns,
    facilityRequests: s.facilityRequests,
    invoices: s.invoices,
    auditLog: s.auditLog,
    notifications: s.notifications,
    settings: s.settings,
    counters: s.counters,
  }
  savePersistedState(data)
}

const initial = getInitialData()
if (initial.settings.theme === 'dark') {
  document.documentElement.classList.add('dark')
}

export const useWorkNestStore = create<WorkNestStore>((set, get) => {
  const commit = (
    updater: (s: WorkNestStore) => Partial<WorkNestStore>,
  ): void => {
    set((state) => {
      const nextPatch = updater(state)
      const merged = { ...state, ...nextPatch }
      persistSnapshot(merged)
      return nextPatch
    })
  }

  return {
    ...initial,
    toasts: [],
    selectedLocationId: 'all',

    dismissToast: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    pushToast: (toast) => {
      const id = createId('toast')
      set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }))
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
      }, 4200)
    },

    setSelectedLocationId: (locationId) => set({ selectedLocationId: locationId }),

    setActiveRole: (role) => {
      commit((s) => ({
        activeRole: role,
        auditLog: [
          makeAudit(
            s,
            'SWITCH_ROLE',
            'Session',
            role,
            ROLE_META[role].shortLabel,
            `Switched demo session role to ${ROLE_META[role].label}.`,
            'info',
          ),
          ...s.auditLog,
        ].slice(0, 150),
      }))
      get().pushToast({
        title: `Role switched: ${ROLE_META[role].shortLabel}`,
        description: `Viewing as ${ROLE_META[role].demoName} (simulated frontend permissions).`,
        type: 'info',
      })
    },

    toggleTheme: () => {
      const next = get().settings.theme === 'dark' ? 'light' : 'dark'
      document.documentElement.classList.toggle('dark', next === 'dark')
      commit((s) => ({ settings: { ...s.settings, theme: next } }))
    },

    markNotificationRead: (id) => {
      commit((s) => ({
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n,
        ),
      }))
    },

    markAllNotificationsRead: () => {
      commit((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      }))
    },

    // SPACES
    createSpace: (input) => {
      const s = get()
      const refCode =
        input.refCode?.trim().toUpperCase() ||
        padRef(`${s.settings.spacePrefix}-${input.deskId.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`, s.counters.space)

      if (s.spaces.some((sp) => sp.refCode.toLowerCase() === refCode.toLowerCase())) {
        return { ok: false, error: `Reference code "${refCode}" already exists.` }
      }
      if (input.capacity < 1) {
        return { ok: false, error: 'Capacity must be at least 1.' }
      }

      const now = new Date().toISOString()
      const newSpace: SpaceResource = {
        ...input,
        id: createId('spc'),
        refCode,
        revisions: [
          {
            version: 1,
            timestamp: now,
            actorName: ROLE_META[s.activeRole].demoName,
            note: 'Resource created',
            snapshot: {
              deskId: input.deskId,
              seatType: input.seatType,
              capacity: input.capacity,
              hourlyRateInr: input.hourlyRateInr,
            },
          },
        ],
        createdAt: now,
        updatedAt: now,
      }

      commit((state) => ({
        spaces: [newSpace, ...state.spaces],
        counters: { ...state.counters, space: state.counters.space + 1 },
        auditLog: [
          makeAudit(
            state,
            'CREATE_SPACE',
            'Space',
            newSpace.id,
            newSpace.refCode,
            `Added ${newSpace.seatType} "${newSpace.deskId}" (${newSpace.floor}, ${newSpace.zone}).`,
            'success',
          ),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Space created', description: `${newSpace.deskId} added to layout.`, type: 'success' })
      return { ok: true, data: newSpace }
    },

    updateSpace: (id, patch, revisionNote = 'Updated space configuration') => {
      const existing = get().spaces.find((sp) => sp.id === id)
      if (!existing) return { ok: false, error: 'Space not found.' }
      if (patch.capacity !== undefined && patch.capacity < 1) {
        return { ok: false, error: 'Capacity must be at least 1.' }
      }
      const now = new Date().toISOString()
      commit((state) => ({
        spaces: state.spaces.map((sp) => {
          if (sp.id !== id) return sp
          const nextVer = sp.revisions.length + 1
          return {
            ...sp,
            ...patch,
            updatedAt: now,
            revisions: [
              {
                version: nextVer,
                timestamp: now,
                actorName: ROLE_META[state.activeRole].demoName,
                note: revisionNote,
                snapshot: {
                  status: patch.status ?? sp.status,
                  hourlyRateInr: patch.hourlyRateInr ?? sp.hourlyRateInr,
                  capacity: patch.capacity ?? sp.capacity,
                  maintenanceBlock: patch.maintenanceBlock ?? sp.maintenanceBlock ?? null,
                },
              },
              ...sp.revisions,
            ],
          }
        }),
        auditLog: [
          makeAudit(
            state,
            'UPDATE_SPACE',
            'Space',
            existing.id,
            existing.refCode,
            revisionNote,
            'info',
          ),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Space updated', description: existing.refCode, type: 'success' })
      return { ok: true }
    },

    toggleArchiveSpace: (id) => {
      const existing = get().spaces.find((sp) => sp.id === id)
      if (!existing) return { ok: false, error: 'Space not found.' }
      const nextArchived = !existing.archived
      commit((state) => ({
        spaces: state.spaces.map((sp) =>
          sp.id === id
            ? {
                ...sp,
                archived: nextArchived,
                status: nextArchived ? 'archived' : 'available',
                updatedAt: new Date().toISOString(),
              }
            : sp,
        ),
        auditLog: [
          makeAudit(
            state,
            nextArchived ? 'ARCHIVE_SPACE' : 'RESTORE_SPACE',
            'Space',
            existing.id,
            existing.refCode,
            `${nextArchived ? 'Archived' : 'Restored'} space ${existing.deskId}.`,
            'warning',
          ),
          ...state.auditLog,
        ],
      }))
      get().pushToast({
        title: nextArchived ? 'Space archived' : 'Space restored',
        description: existing.refCode,
        type: 'info',
      })
      return { ok: true }
    },

    // MEMBERS & MEMBERSHIPS
    createMember: (input) => {
      const s = get()
      if (!input.alias.trim()) return { ok: false, error: 'Member alias is required.' }
      const refCode = padRef('MBR', s.counters.member)
      const member: MemberRecord = {
        ...input,
        id: createId('mbr'),
        refCode,
        joinedAt: new Date().toISOString().slice(0, 10),
        active: true,
      }
      commit((state) => ({
        members: [member, ...state.members],
        counters: { ...state.counters, member: state.counters.member + 1 },
        auditLog: [
          makeAudit(state, 'CREATE_MEMBER', 'Member', member.id, member.refCode, `Registered demo member ${member.alias}.`, 'success'),
          ...state.auditLog,
        ],
      }))
      return { ok: true, data: member }
    },

    createMembership: (input) => {
      const s = get()
      const member = s.members.find((m) => m.id === input.memberId)
      const plan = s.planTemplates.find((p) => p.id === input.planId)
      if (!member) return { ok: false, error: 'Please select a valid member.' }
      if (!plan) return { ok: false, error: 'Please select a valid plan template.' }
      if (input.endDate < input.startDate) {
        return { ok: false, error: 'End date cannot be earlier than start date.' }
      }
      const priceInr = roundCurrency(input.priceInr ?? plan.priceInr)
      const depositInr = roundCurrency(input.depositInr ?? plan.depositInr)
      if (priceInr < 0 || depositInr < 0) {
        return { ok: false, error: 'Price and deposit must be non-negative.' }
      }

      const now = new Date().toISOString()
      const year = new Date().getFullYear()
      const refCode = padRef(s.settings.membershipPrefix, s.counters.membership, year)
      const allowedCredits = input.allowedCredits ?? plan.includedCredits
      const allowedHours = input.allowedHours ?? plan.includedHours

      const membership: Membership = {
        id: createId('mem'),
        refCode,
        memberId: member.id,
        planId: plan.id,
        planNameSnapshot: plan.name,
        locationId: input.locationId,
        allowedCredits,
        usedCredits: 0,
        allowedHours,
        usedHours: 0,
        startDate: input.startDate,
        endDate: input.endDate,
        priceInr,
        depositInr,
        billingCycle: plan.billingCycle,
        freezeRule: plan.freezeRule,
        assignedDeskId: input.assignedDeskId || undefined,
        status: 'active',
        autoRenew: Boolean(input.autoRenew),
        notes: input.notes,
        creditLedger: [
          {
            id: createId('cl'),
            timestamp: now,
            type: 'grant',
            deltaCredits: allowedCredits,
            deltaHours: allowedHours,
            referenceCode: refCode,
            note: `Initial grant for ${plan.name}`,
            actorName: ROLE_META[s.activeRole].demoName,
          },
        ],
        revisions: [
          {
            version: 1,
            timestamp: now,
            actorName: ROLE_META[s.activeRole].demoName,
            note: 'Membership created and activated',
            snapshot: { plan: plan.name, priceInr, allowedCredits },
          },
        ],
        createdAt: now,
        updatedAt: now,
      }

      let nextCounterInv = s.counters.invoice
      let createdInvoice: InvoiceRecord | undefined
      if (input.generateInvoice !== false) {
        const invRef = padRef(s.settings.invoicePrefix, nextCounterInv, year)
        nextCounterInv += 1
        const taxRate = s.settings.defaultTaxPercent
        const partial = {
          id: createId('inv'),
          refCode: invRef,
          memberId: member.id,
          membershipId: membership.id,
          locationId: input.locationId,
          issueDate: input.startDate,
          dueDate: input.startDate,
          planChargeInr: priceInr,
          bookingChargeInr: 0,
          discountInr: 0,
          depositInr,
          depositSettledInr: 0,
          taxRatePercent: taxRate,
          status: 'posted' as const,
          lineItems: [
            {
              id: createId('li'),
              description: `${plan.name} (${refCode})`,
              sourceType: 'plan' as const,
              sourceRef: refCode,
              quantity: 1,
              unitPriceInr: priceInr,
              amountInr: priceInr,
            },
            ...(depositInr > 0
              ? [
                  {
                    id: createId('li'),
                    description: 'Refundable Security Deposit (Demo)',
                    sourceType: 'deposit' as const,
                    sourceRef: refCode,
                    quantity: 1,
                    unitPriceInr: depositInr,
                    amountInr: depositInr,
                  },
                ]
              : []),
          ],
          payments: [],
          revisions: [],
          createdAt: now,
          updatedAt: now,
        }
        const calc = recalculateInvoiceTotals(partial)
        createdInvoice = {
          ...partial,
          subtotalInr: calc.subtotalInr,
          taxAmountInr: calc.taxAmountInr,
          totalInr: calc.totalInr,
          paidInr: calc.paidInr,
          refundedInr: calc.refundedInr,
          balanceInr: calc.balanceInr,
        }
      }

      commit((state) => ({
        memberships: [membership, ...state.memberships],
        invoices: createdInvoice ? [createdInvoice, ...state.invoices] : state.invoices,
        counters: {
          ...state.counters,
          membership: state.counters.membership + 1,
          invoice: nextCounterInv,
        },
        auditLog: [
          makeAudit(
            state,
            'CREATE_MEMBERSHIP',
            'Membership',
            membership.id,
            membership.refCode,
            `Activated ${plan.name} for ${member.alias}${createdInvoice ? ` and posted ${createdInvoice.refCode}` : ''}.`,
            'success',
          ),
          ...state.auditLog,
        ],
      }))

      get().pushToast({
        title: 'Membership activated',
        description: createdInvoice
          ? `${refCode} & invoice ${createdInvoice.refCode} created.`
          : refCode,
        type: 'success',
      })
      return { ok: true, data: membership }
    },

    updateMembership: (id, patch, note = 'Updated membership details') => {
      const existing = get().memberships.find((m) => m.id === id)
      if (!existing) return { ok: false, error: 'Membership not found.' }
      const now = new Date().toISOString()
      commit((state) => ({
        memberships: state.memberships.map((m) => {
          if (m.id !== id) return m
          return {
            ...m,
            ...patch,
            updatedAt: now,
            revisions: [
              {
                version: m.revisions.length + 1,
                timestamp: now,
                actorName: ROLE_META[state.activeRole].demoName,
                note,
                snapshot: {
                  status: patch.status ?? m.status,
                  endDate: patch.endDate ?? m.endDate,
                  allowedCredits: patch.allowedCredits ?? m.allowedCredits,
                },
              },
              ...m.revisions,
            ],
          }
        }),
        auditLog: [
          makeAudit(state, 'UPDATE_MEMBERSHIP', 'Membership', id, existing.refCode, note, 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Membership updated', description: existing.refCode, type: 'success' })
      return { ok: true }
    },

    renewMembership: (id, newEndDate) => {
      const s = get()
      const existing = s.memberships.find((m) => m.id === id)
      if (!existing) return { ok: false, error: 'Membership not found.' }
      if (newEndDate <= existing.endDate) {
        return { ok: false, error: 'New end date must be after the current end date.' }
      }
      const plan = s.planTemplates.find((p) => p.id === existing.planId)
      const grantCredits = plan?.includedCredits ?? existing.allowedCredits
      const grantHours = plan?.includedHours ?? existing.allowedHours
      const now = new Date().toISOString()

      commit((state) => ({
        memberships: state.memberships.map((m) =>
          m.id === id
            ? {
                ...m,
                endDate: newEndDate,
                status: 'active',
                allowedCredits: m.allowedCredits + grantCredits,
                allowedHours: m.allowedHours + grantHours,
                updatedAt: now,
                creditLedger: [
                  {
                    id: createId('cl'),
                    timestamp: now,
                    type: 'renewal',
                    deltaCredits: grantCredits,
                    deltaHours: grantHours,
                    referenceCode: m.refCode,
                    note: `Renewed until ${newEndDate}`,
                    actorName: ROLE_META[state.activeRole].demoName,
                  },
                  ...m.creditLedger,
                ],
              }
            : m,
        ),
        auditLog: [
          makeAudit(state, 'RENEW_MEMBERSHIP', 'Membership', id, existing.refCode, `Renewed until ${newEndDate} (+${grantCredits} credits).`, 'success'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Membership renewed', description: `${existing.refCode} extended to ${newEndDate}.`, type: 'success' })
      return { ok: true }
    },

    adjustMembershipCredits: (id, deltaCredits, deltaHours, note) => {
      const existing = get().memberships.find((m) => m.id === id)
      if (!existing) return { ok: false, error: 'Membership not found.' }
      const nextAllowed = existing.allowedCredits + deltaCredits
      if (nextAllowed < existing.usedCredits) {
        return { ok: false, error: 'Adjustment would reduce allowed credits below already used credits.' }
      }
      const now = new Date().toISOString()
      commit((state) => ({
        memberships: state.memberships.map((m) =>
          m.id === id
            ? {
                ...m,
                allowedCredits: roundCurrency(nextAllowed),
                allowedHours: roundCurrency(Math.max(m.usedHours, m.allowedHours + deltaHours)),
                updatedAt: now,
                creditLedger: [
                  {
                    id: createId('cl'),
                    timestamp: now,
                    type: 'adjustment',
                    deltaCredits,
                    deltaHours,
                    referenceCode: m.refCode,
                    note: note || 'Manual credit adjustment',
                    actorName: ROLE_META[state.activeRole].demoName,
                  },
                  ...m.creditLedger,
                ],
              }
            : m,
        ),
        auditLog: [
          makeAudit(state, 'ADJUST_CREDITS', 'Membership', id, existing.refCode, `Adjusted credits by ${deltaCredits}: ${note}`, 'warning'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Credits adjusted', description: `${deltaCredits >= 0 ? '+' : ''}${deltaCredits} credits on ${existing.refCode}.`, type: 'info' })
      return { ok: true }
    },

    toggleArchiveMembership: (id) => {
      const existing = get().memberships.find((m) => m.id === id)
      if (!existing) return { ok: false, error: 'Membership not found.' }
      const nextArchived = !existing.archived
      commit((state) => ({
        memberships: state.memberships.map((m) =>
          m.id === id
            ? { ...m, archived: nextArchived, status: nextArchived ? 'archived' : 'active', updatedAt: new Date().toISOString() }
            : m,
        ),
      }))
      get().pushToast({ title: nextArchived ? 'Membership archived' : 'Membership restored', description: existing.refCode, type: 'info' })
      return { ok: true }
    },

    // RESERVATIONS
    createReservation: (input) => {
      const s = get()
      const space = s.spaces.find((sp) => sp.id === input.resourceId)
      const member = s.members.find((m) => m.id === input.memberId)
      if (!space) return { ok: false, error: 'Select a valid desk or meeting room.' }
      if (!member) return { ok: false, error: 'Select a valid member.' }
      if (space.status === 'maintenance' || space.archived) {
        return { ok: false, error: `${space.deskId} is currently unavailable (${space.status}).` }
      }
      if (input.guestCount < 1 || input.guestCount > space.capacity) {
        return { ok: false, error: `Guest count must be between 1 and ${space.capacity} for ${space.deskId}.` }
      }
      const durationHours = calculateDurationHours(input.startTime, input.endTime)
      if (durationHours <= 0) {
        return { ok: false, error: 'End time must be later than start time.' }
      }
      const conflict = findConflictingReservation(s.reservations, {
        resourceId: space.id,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
      })
      if (conflict) {
        return {
          ok: false,
          error: `Time overlap with ${conflict.refCode} (${conflict.startTime}–${conflict.endTime}) on ${space.deskId}.`,
        }
      }

      const quote = calculateReservationQuote(space, durationHours, input.bookingMode)
      if (input.bookingMode === 'plan_credit' && input.membershipId) {
        const mem = s.memberships.find((m) => m.id === input.membershipId)
        if (!mem || mem.status !== 'active') {
          return { ok: false, error: 'Selected membership is not active for credit booking.' }
        }
        const remaining = mem.allowedCredits - mem.usedCredits
        if (remaining < quote.estimatedCredits) {
          return {
            ok: false,
            error: `Insufficient credits (${remaining} left, ${quote.estimatedCredits} required). Switch to paid booking or adjust plan.`,
          }
        }
      }

      const now = new Date().toISOString()
      const refCode = padRef(s.settings.reservationPrefix, s.counters.reservation, new Date().getFullYear())
      const reservation: Reservation = {
        id: createId('res'),
        refCode,
        memberId: member.id,
        membershipId: input.membershipId || undefined,
        resourceId: space.id,
        locationId: space.locationId,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        durationHours,
        guestCount: input.guestCount,
        bookingMode: input.bookingMode,
        rateSnapshotInr: space.hourlyRateInr,
        estimatedChargeInr: quote.estimatedChargeInr,
        estimatedCredits: quote.estimatedCredits,
        status: input.status ?? 'confirmed',
        purpose: input.purpose,
        createdAt: now,
        updatedAt: now,
      }

      commit((state) => ({
        reservations: [reservation, ...state.reservations],
        spaces:
          input.date === new Date().toISOString().slice(0, 10) && space.status === 'available'
            ? state.spaces.map((sp) => (sp.id === space.id ? { ...sp, status: 'reserved', updatedAt: now } : sp))
            : state.spaces,
        counters: { ...state.counters, reservation: state.counters.reservation + 1 },
        auditLog: [
          makeAudit(
            state,
            'CREATE_RESERVATION',
            'Reservation',
            reservation.id,
            reservation.refCode,
            `Reserved ${space.deskId} on ${input.date} (${input.startTime}–${input.endTime}) for ${member.alias}.`,
            'success',
          ),
          ...state.auditLog,
        ],
      }))

      get().pushToast({ title: 'Reservation created', description: `${refCode} for ${space.deskId}.`, type: 'success' })
      return { ok: true, data: reservation }
    },

    updateReservationStatus: (id, status, reason) => {
      const s = get()
      const res = s.reservations.find((r) => r.id === id)
      if (!res) return { ok: false, error: 'Reservation not found.' }
      const now = new Date().toISOString()

      commit((state) => ({
        reservations: state.reservations.map((r) =>
          r.id === id ? { ...r, status, cancellationReason: reason ?? r.cancellationReason, updatedAt: now } : r,
        ),
        spaces:
          status === 'cancelled' || status === 'completed' || status === 'no_show'
            ? state.spaces.map((sp) =>
                sp.id === res.resourceId && (sp.status === 'reserved' || sp.status === 'occupied')
                  ? { ...sp, status: 'available', updatedAt: now }
                  : sp,
              )
            : state.spaces,
        auditLog: [
          makeAudit(state, 'RESERVATION_STATUS', 'Reservation', id, res.refCode, `Status changed to ${status}${reason ? `: ${reason}` : ''}.`, status === 'cancelled' ? 'warning' : 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Reservation updated', description: `${res.refCode} → ${status.replace('_', ' ')}`, type: 'info' })
      return { ok: true }
    },

    toggleArchiveReservation: (id) => {
      const res = get().reservations.find((r) => r.id === id)
      if (!res) return { ok: false, error: 'Reservation not found.' }
      commit((state) => ({
        reservations: state.reservations.map((r) =>
          r.id === id ? { ...r, archived: !r.archived, updatedAt: new Date().toISOString() } : r,
        ),
      }))
      return { ok: true }
    },

    // CHECK-INS & IDEMPOTENT REDEMPTION
    checkInFromReservation: (reservationId, note) => {
      const s = get()
      const res = s.reservations.find((r) => r.id === reservationId)
      if (!res) return { ok: false, error: 'Reservation not found.' }
      if (res.checkInId) {
        return { ok: false, error: 'This reservation has already been checked in.' }
      }
      const space = s.spaces.find((sp) => sp.id === res.resourceId)
      const member = s.members.find((m) => m.id === res.memberId)
      if (!space || !member) return { ok: false, error: 'Linked space or member missing.' }

      const now = new Date().toISOString()
      const refCode = padRef(s.settings.checkInPrefix, s.counters.checkIn, new Date().getFullYear())
      const shouldRedeem = res.bookingMode === 'plan_credit' && Boolean(res.membershipId) && res.estimatedCredits > 0

      let redemptionApplied = false
      const redemptionKey = shouldRedeem ? `${res.id}:${res.membershipId}` : undefined
      if (shouldRedeem && res.membershipId) {
        const alreadyRedeemed = s.checkIns.some((c) => c.redemptionKey === redemptionKey && c.redemptionApplied)
        const mem = s.memberships.find((m) => m.id === res.membershipId)
        if (!alreadyRedeemed && mem && mem.allowedCredits - mem.usedCredits >= res.estimatedCredits) {
          redemptionApplied = true
        }
      }

      const checkIn: CheckInRecord = {
        id: createId('chk'),
        refCode,
        reservationId: res.id,
        memberId: member.id,
        membershipId: res.membershipId,
        resourceId: space.id,
        locationId: res.locationId,
        checkInAt: now,
        consumedHours: res.durationHours,
        consumedCredits: redemptionApplied ? res.estimatedCredits : 0,
        redemptionApplied,
        redemptionKey,
        noShow: false,
        adjustmentNote: note,
        status: 'checked_in',
        billingChargeInr: res.bookingMode === 'paid_booking' ? res.estimatedChargeInr : 0,
        handledBy: ROLE_META[s.activeRole].demoName,
        createdAt: now,
        updatedAt: now,
      }

      commit((state) => ({
        checkIns: [checkIn, ...state.checkIns],
        reservations: state.reservations.map((r) =>
          r.id === res.id ? { ...r, status: 'checked_in', checkInId: checkIn.id, updatedAt: now } : r,
        ),
        spaces: state.spaces.map((sp) =>
          sp.id === space.id ? { ...sp, status: 'occupied', updatedAt: now } : sp,
        ),
        memberships:
          redemptionApplied && res.membershipId
            ? state.memberships.map((m) =>
                m.id === res.membershipId
                  ? {
                      ...m,
                      usedCredits: roundCurrency(m.usedCredits + res.estimatedCredits),
                      usedHours: roundCurrency(m.usedHours + res.durationHours),
                      updatedAt: now,
                      creditLedger: [
                        {
                          id: createId('cl'),
                          timestamp: now,
                          type: 'redemption',
                          deltaCredits: -res.estimatedCredits,
                          deltaHours: -res.durationHours,
                          referenceId: checkIn.id,
                          referenceCode: checkIn.refCode,
                          note: `Redeemed once for ${res.refCode} (${space.deskId})`,
                          actorName: ROLE_META[state.activeRole].demoName,
                        },
                        ...m.creditLedger,
                      ],
                    }
                  : m,
              )
            : state.memberships,
        counters: { ...state.counters, checkIn: state.counters.checkIn + 1 },
        auditLog: [
          makeAudit(
            state,
            'CHECK_IN',
            'CheckIn',
            checkIn.id,
            checkIn.refCode,
            `${member.alias} checked in to ${space.deskId}${redemptionApplied ? ` (-${res.estimatedCredits} credits redeemed once)` : ''}.`,
            'success',
          ),
          ...state.auditLog,
        ],
      }))

      get().pushToast({
        title: 'Checked in successfully',
        description: redemptionApplied
          ? `${refCode} — ${res.estimatedCredits} credits deducted once.`
          : `${refCode} recorded.`,
        type: 'success',
      })
      return { ok: true, data: checkIn }
    },

    createWalkInCheckIn: (input) => {
      const s = get()
      const space = s.spaces.find((sp) => sp.id === input.resourceId)
      const member = s.members.find((m) => m.id === input.memberId)
      if (!space || !member) return { ok: false, error: 'Select valid member and space.' }
      if (space.status === 'maintenance') return { ok: false, error: `${space.deskId} is under maintenance.` }

      const creditsNeeded = roundCurrency(Math.max(0, input.consumedHours) * space.creditCostPerHour)
      let redemptionApplied = false
      const now = new Date().toISOString()
      const refCode = padRef(s.settings.checkInPrefix, s.counters.checkIn, new Date().getFullYear())
      const chkId = createId('chk')

      if (input.redeemCredit && input.membershipId) {
        const mem = s.memberships.find((m) => m.id === input.membershipId)
        if (!mem || mem.status !== 'active') return { ok: false, error: 'Selected membership is not active.' }
        if (mem.allowedCredits - mem.usedCredits < creditsNeeded) {
          return { ok: false, error: `Insufficient credits on ${mem.refCode}.` }
        }
        redemptionApplied = true
      }

      const checkIn: CheckInRecord = {
        id: chkId,
        refCode,
        memberId: member.id,
        membershipId: input.membershipId || undefined,
        resourceId: space.id,
        locationId: space.locationId,
        checkInAt: now,
        consumedHours: input.consumedHours,
        consumedCredits: redemptionApplied ? creditsNeeded : 0,
        redemptionApplied,
        redemptionKey: redemptionApplied ? `walkin:${chkId}` : undefined,
        noShow: false,
        adjustmentNote: input.adjustmentNote,
        status: 'checked_in',
        billingChargeInr: redemptionApplied ? 0 : roundCurrency(input.consumedHours * space.hourlyRateInr),
        handledBy: ROLE_META[s.activeRole].demoName,
        createdAt: now,
        updatedAt: now,
      }

      commit((state) => ({
        checkIns: [checkIn, ...state.checkIns],
        spaces: state.spaces.map((sp) => (sp.id === space.id ? { ...sp, status: 'occupied', updatedAt: now } : sp)),
        memberships:
          redemptionApplied && input.membershipId
            ? state.memberships.map((m) =>
                m.id === input.membershipId
                  ? {
                      ...m,
                      usedCredits: roundCurrency(m.usedCredits + creditsNeeded),
                      usedHours: roundCurrency(m.usedHours + input.consumedHours),
                      updatedAt: now,
                      creditLedger: [
                        {
                          id: createId('cl'),
                          timestamp: now,
                          type: 'redemption',
                          deltaCredits: -creditsNeeded,
                          deltaHours: -input.consumedHours,
                          referenceId: chkId,
                          referenceCode: refCode,
                          note: `Walk-in redemption (${space.deskId})`,
                          actorName: ROLE_META[state.activeRole].demoName,
                        },
                        ...m.creditLedger,
                      ],
                    }
                  : m,
              )
            : state.memberships,
        counters: { ...state.counters, checkIn: state.counters.checkIn + 1 },
        auditLog: [
          makeAudit(state, 'WALK_IN_CHECK_IN', 'CheckIn', chkId, refCode, `Walk-in check-in for ${member.alias} at ${space.deskId}.`, 'success'),
          ...state.auditLog,
        ],
      }))

      get().pushToast({ title: 'Walk-in checked in', description: refCode, type: 'success' })
      return { ok: true, data: checkIn }
    },

    checkOutRecord: (checkInId, finalHours, note) => {
      const s = get()
      const chk = s.checkIns.find((c) => c.id === checkInId)
      if (!chk) return { ok: false, error: 'Check-in record not found.' }
      if (chk.status === 'checked_out') return { ok: false, error: 'Already checked out.' }
      const now = new Date().toISOString()

      commit((state) => ({
        checkIns: state.checkIns.map((c) =>
          c.id === checkInId
            ? {
                ...c,
                checkOutAt: now,
                consumedHours: finalHours !== undefined ? finalHours : c.consumedHours,
                adjustmentNote: note ?? c.adjustmentNote,
                status: 'checked_out',
                updatedAt: now,
              }
            : c,
        ),
        reservations: chk.reservationId
          ? state.reservations.map((r) =>
              r.id === chk.reservationId ? { ...r, status: 'completed', updatedAt: now } : r,
            )
          : state.reservations,
        spaces: state.spaces.map((sp) =>
          sp.id === chk.resourceId && sp.status === 'occupied'
            ? { ...sp, status: 'available', updatedAt: now }
            : sp,
        ),
        auditLog: [
          makeAudit(state, 'CHECK_OUT', 'CheckIn', chk.id, chk.refCode, `Checked out ${chk.refCode}.`, 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Checked out', description: `${chk.refCode} completed.`, type: 'success' })
      return { ok: true }
    },

    markCheckInNoShow: (checkInId, note) => {
      const s = get()
      const chk = s.checkIns.find((c) => c.id === checkInId)
      if (!chk) return { ok: false, error: 'Record not found.' }
      const now = new Date().toISOString()
      commit((state) => ({
        checkIns: state.checkIns.map((c) =>
          c.id === checkInId ? { ...c, noShow: true, status: 'no_show', adjustmentNote: note ?? c.adjustmentNote, updatedAt: now } : c,
        ),
        reservations: chk.reservationId
          ? state.reservations.map((r) =>
              r.id === chk.reservationId ? { ...r, status: 'no_show', updatedAt: now } : r,
            )
          : state.reservations,
        spaces: state.spaces.map((sp) =>
          sp.id === chk.resourceId ? { ...sp, status: 'available', updatedAt: now } : sp,
        ),
        auditLog: [
          makeAudit(state, 'NO_SHOW', 'CheckIn', chk.id, chk.refCode, `Marked ${chk.refCode} as no-show.`, 'warning'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Marked No-Show', description: chk.refCode, type: 'warning' })
      return { ok: true }
    },

    applyRedemptionOnce: (checkInId, creditsToRedeem, note) => {
      const s = get()
      const chk = s.checkIns.find((c) => c.id === checkInId)
      if (!chk) return { ok: false, error: 'Check-in not found.' }
      if (chk.redemptionApplied) {
        return { ok: false, error: 'Credit redemption already applied once for this session. Duplicate blocked.' }
      }
      if (!chk.membershipId) {
        return { ok: false, error: 'No membership linked to this check-in record.' }
      }
      const mem = s.memberships.find((m) => m.id === chk.membershipId)
      if (!mem) return { ok: false, error: 'Linked membership not found.' }
      if (mem.allowedCredits - mem.usedCredits < creditsToRedeem) {
        return { ok: false, error: 'Insufficient remaining credits on linked membership.' }
      }
      const now = new Date().toISOString()
      commit((state) => ({
        checkIns: state.checkIns.map((c) =>
          c.id === checkInId
            ? {
                ...c,
                consumedCredits: creditsToRedeem,
                redemptionApplied: true,
                redemptionKey: `${chk.id}:${mem.id}`,
                adjustmentNote: note ?? c.adjustmentNote,
                updatedAt: now,
              }
            : c,
        ),
        memberships: state.memberships.map((m) =>
          m.id === mem.id
            ? {
                ...m,
                usedCredits: roundCurrency(m.usedCredits + creditsToRedeem),
                updatedAt: now,
                creditLedger: [
                  {
                    id: createId('cl'),
                    timestamp: now,
                    type: 'redemption',
                    deltaCredits: -creditsToRedeem,
                    deltaHours: 0,
                    referenceId: chk.id,
                    referenceCode: chk.refCode,
                    note: note || 'Single redemption applied manually',
                    actorName: ROLE_META[state.activeRole].demoName,
                  },
                  ...m.creditLedger,
                ],
              }
            : m,
        ),
        auditLog: [
          makeAudit(state, 'REDEEM_CREDIT', 'CheckIn', chk.id, chk.refCode, `Redeemed ${creditsToRedeem} credit(s) once on ${chk.refCode}.`, 'success'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Credits redeemed once', description: `${creditsToRedeem} deducted from ${mem.refCode}.`, type: 'success' })
      return { ok: true }
    },

    // COMMUNITY & FACILITY REQUESTS
    createFacilityRequest: (input) => {
      const s = get()
      if (!input.title.trim()) return { ok: false, error: 'Title is required.' }
      const now = new Date().toISOString()
      const refCode = padRef(s.settings.requestPrefix, s.counters.request, new Date().getFullYear())
      const req: FacilityRequest = {
        ...input,
        id: createId('cmf'),
        refCode,
        comments: [],
        createdAt: now,
        updatedAt: now,
      }
      commit((state) => ({
        facilityRequests: [req, ...state.facilityRequests],
        counters: { ...state.counters, request: state.counters.request + 1 },
        auditLog: [
          makeAudit(state, 'CREATE_REQUEST', 'FacilityRequest', req.id, req.refCode, `Logged ${req.category.replace('_', ' ')}: ${req.title}.`, 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Request created', description: req.refCode, type: 'success' })
      return { ok: true, data: req }
    },

    updateFacilityRequest: (id, patch) => {
      const existing = get().facilityRequests.find((r) => r.id === id)
      if (!existing) return { ok: false, error: 'Request not found.' }
      commit((state) => ({
        facilityRequests: state.facilityRequests.map((r) =>
          r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r,
        ),
        auditLog: [
          makeAudit(state, 'UPDATE_REQUEST', 'FacilityRequest', id, existing.refCode, `Updated ${existing.refCode}${patch.status ? ` → ${patch.status}` : ''}.`, 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Request updated', description: existing.refCode, type: 'success' })
      return { ok: true }
    },

    addRequestComment: (id, text) => {
      if (!text.trim()) return { ok: false, error: 'Comment cannot be empty.' }
      commit((state) => ({
        facilityRequests: state.facilityRequests.map((r) =>
          r.id === id
            ? {
                ...r,
                updatedAt: new Date().toISOString(),
                comments: [
                  ...r.comments,
                  {
                    id: createId('cmt'),
                    author: ROLE_META[state.activeRole].demoName,
                    timestamp: new Date().toISOString(),
                    text: text.trim(),
                  },
                ],
              }
            : r,
        ),
      }))
      return { ok: true }
    },

    registerMemberForEvent: (requestId, memberId) => {
      const req = get().facilityRequests.find((r) => r.id === requestId)
      if (!req) return { ok: false, error: 'Event not found.' }
      if (req.registeredMemberIds.includes(memberId)) {
        return { ok: false, error: 'Member is already registered for this event.' }
      }
      if (req.capacity && req.registeredMemberIds.length >= req.capacity) {
        return { ok: false, error: 'Event capacity is full.' }
      }
      commit((state) => ({
        facilityRequests: state.facilityRequests.map((r) =>
          r.id === requestId
            ? { ...r, registeredMemberIds: [...r.registeredMemberIds, memberId], updatedAt: new Date().toISOString() }
            : r,
        ),
      }))
      get().pushToast({ title: 'Member registered', description: req.title, type: 'success' })
      return { ok: true }
    },

    toggleArchiveFacilityRequest: (id) => {
      commit((state) => ({
        facilityRequests: state.facilityRequests.map((r) =>
          r.id === id ? { ...r, archived: !r.archived, status: !r.archived ? 'archived' : 'open', updatedAt: new Date().toISOString() } : r,
        ),
      }))
      return { ok: true }
    },

    // BILLING & ACCOUNTS
    createInvoice: (input) => {
      const s = get()
      const member = s.members.find((m) => m.id === input.memberId)
      if (!member) return { ok: false, error: 'Select a valid member.' }
      const taxRate = input.taxRatePercent ?? s.settings.defaultTaxPercent
      const partial = {
        id: createId('inv'),
        refCode: padRef(s.settings.invoicePrefix, s.counters.invoice, new Date().getFullYear()),
        memberId: member.id,
        membershipId: input.membershipId || undefined,
        reservationId: input.reservationId || undefined,
        locationId: input.locationId,
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate: input.dueDate,
        planChargeInr: roundCurrency(Math.max(0, input.planChargeInr)),
        bookingChargeInr: roundCurrency(Math.max(0, input.bookingChargeInr)),
        discountInr: roundCurrency(Math.max(0, input.discountInr)),
        depositInr: roundCurrency(Math.max(0, input.depositInr)),
        depositSettledInr: 0,
        taxRatePercent: taxRate,
        status: input.status ?? 'posted',
        lineItems: input.lineItems ?? [
          ...(input.planChargeInr > 0
            ? [{ id: createId('li'), description: 'Membership Plan Charge', sourceType: 'plan' as const, quantity: 1, unitPriceInr: input.planChargeInr, amountInr: input.planChargeInr }]
            : []),
          ...(input.bookingChargeInr > 0
            ? [{ id: createId('li'), description: 'Desk / Meeting Room Booking Charge', sourceType: 'booking' as const, quantity: 1, unitPriceInr: input.bookingChargeInr, amountInr: input.bookingChargeInr }]
            : []),
        ],
        payments: [],
        notes: input.notes,
        revisions: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      const calc = recalculateInvoiceTotals(partial)
      const inv: InvoiceRecord = {
        ...partial,
        subtotalInr: calc.subtotalInr,
        taxAmountInr: calc.taxAmountInr,
        totalInr: calc.totalInr,
        paidInr: calc.paidInr,
        refundedInr: calc.refundedInr,
        balanceInr: calc.balanceInr,
      }

      commit((state) => ({
        invoices: [inv, ...state.invoices],
        counters: { ...state.counters, invoice: state.counters.invoice + 1 },
        auditLog: [
          makeAudit(state, 'CREATE_INVOICE', 'Invoice', inv.id, inv.refCode, `Created invoice ${inv.refCode} for ${member.alias} (₹${inv.totalInr}).`, 'success'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Invoice created', description: inv.refCode, type: 'success' })
      return { ok: true, data: inv }
    },

    recordPayment: (invoiceId, amountInr, method, referenceNote) => {
      const inv = get().invoices.find((i) => i.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (inv.status === 'voided' || inv.status === 'reversed') {
        return { ok: false, error: 'Cannot record payment on a voided or reversed invoice.' }
      }
      if (amountInr <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' }
      if (amountInr > inv.balanceInr + 0.01) {
        return { ok: false, error: `Amount exceeds remaining balance (₹${inv.balanceInr}).` }
      }

      const now = new Date().toISOString()
      commit((state) => ({
        invoices: state.invoices.map((i) => {
          if (i.id !== invoiceId) return i
          const nextPayments = [
            ...i.payments,
            {
              id: createId('pay'),
              timestamp: now,
              amountInr: roundCurrency(amountInr),
              method,
              referenceNote: referenceNote || 'Manual demo entry',
              recordedBy: ROLE_META[state.activeRole].demoName,
            },
          ]
          const calc = recalculateInvoiceTotals({ ...i, payments: nextPayments, status: i.status === 'draft' ? 'posted' : i.status })
          return {
            ...i,
            payments: nextPayments,
            paidInr: calc.paidInr,
            refundedInr: calc.refundedInr,
            balanceInr: calc.balanceInr,
            status: calc.derivedStatus,
            updatedAt: now,
          }
        }),
        auditLog: [
          makeAudit(state, 'RECORD_PAYMENT', 'Invoice', inv.id, inv.refCode, `Recorded demo payment ₹${amountInr} (${method}) on ${inv.refCode}.`, 'success'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Demo payment recorded', description: `${inv.refCode} updated.`, type: 'success' })
      return { ok: true }
    },

    recordRefund: (invoiceId, amountInr, reason) => {
      const inv = get().invoices.find((i) => i.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (amountInr <= 0) return { ok: false, error: 'Refund amount must be positive.' }
      const netPaid = roundCurrency(inv.paidInr - inv.refundedInr)
      if (amountInr > netPaid) {
        return { ok: false, error: `Refund cannot exceed net paid amount (₹${netPaid}).` }
      }
      const now = new Date().toISOString()
      commit((state) => ({
        invoices: state.invoices.map((i) => {
          if (i.id !== invoiceId) return i
          const nextPayments = [
            ...i.payments,
            {
              id: createId('ref'),
              timestamp: now,
              amountInr: roundCurrency(amountInr),
              method: 'Credit Note' as PaymentMethod,
              referenceNote: reason || 'Demo refund credit note',
              recordedBy: ROLE_META[state.activeRole].demoName,
              isRefund: true,
            },
          ]
          const calc = recalculateInvoiceTotals({ ...i, payments: nextPayments })
          return {
            ...i,
            payments: nextPayments,
            refundRecord: reason,
            paidInr: calc.paidInr,
            refundedInr: calc.refundedInr,
            balanceInr: calc.balanceInr,
            status: calc.refundedInr >= calc.paidInr ? 'reversed' : calc.derivedStatus,
            updatedAt: now,
          }
        }),
        auditLog: [
          makeAudit(state, 'RECORD_REFUND', 'Invoice', inv.id, inv.refCode, `Recorded demo refund ₹${amountInr} on ${inv.refCode}: ${reason}`, 'warning'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Demo refund recorded', description: inv.refCode, type: 'warning' })
      return { ok: true }
    },

    settleDeposit: (invoiceId, amountInr, note) => {
      const inv = get().invoices.find((i) => i.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      if (amountInr <= 0 || amountInr > inv.depositInr - inv.depositSettledInr) {
        return { ok: false, error: 'Settlement amount exceeds unsettled deposit.' }
      }
      const now = new Date().toISOString()
      commit((state) => ({
        invoices: state.invoices.map((i) => {
          if (i.id !== invoiceId) return i
          const depositSettledInr = roundCurrency(i.depositSettledInr + amountInr)
          const calc = recalculateInvoiceTotals({ ...i, depositSettledInr })
          return {
            ...i,
            depositSettledInr,
            totalInr: calc.totalInr,
            balanceInr: calc.balanceInr,
            status: calc.derivedStatus,
            notes: `${i.notes ? `${i.notes}\n` : ''}Deposit settled: ₹${amountInr} (${note})`,
            updatedAt: now,
          }
        }),
        auditLog: [
          makeAudit(state, 'SETTLE_DEPOSIT', 'Invoice', inv.id, inv.refCode, `Settled deposit ₹${amountInr} on ${inv.refCode}.`, 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Deposit settled', description: inv.refCode, type: 'success' })
      return { ok: true }
    },

    updateInvoiceStatus: (invoiceId, status, note) => {
      const inv = get().invoices.find((i) => i.id === invoiceId)
      if (!inv) return { ok: false, error: 'Invoice not found.' }
      const now = new Date().toISOString()
      commit((state) => ({
        invoices: state.invoices.map((i) =>
          i.id === invoiceId
            ? { ...i, status, notes: note ? `${i.notes ? `${i.notes}\n` : ''}${note}` : i.notes, updatedAt: now }
            : i,
        ),
        auditLog: [
          makeAudit(state, 'INVOICE_STATUS', 'Invoice', inv.id, inv.refCode, `Invoice ${inv.refCode} marked ${status}.`, status === 'voided' || status === 'reversed' ? 'warning' : 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Invoice status updated', description: `${inv.refCode} → ${status}`, type: 'info' })
      return { ok: true }
    },

    // SETTINGS & DATA
    updateSettings: (patch) => {
      if (patch.theme) {
        document.documentElement.classList.toggle('dark', patch.theme === 'dark')
      }
      commit((state) => ({
        settings: { ...state.settings, ...patch },
        auditLog: [
          makeAudit(state, 'UPDATE_SETTINGS', 'Settings', 'settings', 'CONFIG', 'Updated workspace settings.', 'info'),
          ...state.auditLog,
        ],
      }))
      get().pushToast({ title: 'Settings saved', description: 'Changes persisted locally in browser storage.', type: 'success' })
    },

    importFullBackup: (data) => {
      try {
        savePersistedState(data)
        document.documentElement.classList.toggle('dark', data.settings.theme === 'dark')
        set({
          ...data,
          toasts: [],
          selectedLocationId: 'all',
        })
        get().pushToast({ title: 'Backup restored', description: 'All validated records loaded into browser storage.', type: 'success' })
        return { ok: true }
      } catch {
        return { ok: false, error: 'Failed to save restored backup. Previous state preserved.' }
      }
    },

    resetDemoData: () => {
      const fresh = createSeedState()
      savePersistedState(fresh)
      document.documentElement.classList.toggle('dark', fresh.settings.theme === 'dark')
      set({
        ...fresh,
        toasts: [],
        selectedLocationId: 'all',
      })
      get().pushToast({ title: 'Demo data reset', description: 'Fresh synthetic Tamil Nadu workspace fixtures restored.', type: 'info' })
    },
  }
})
