export type RoleId =
  | 'space_owner'
  | 'community_manager'
  | 'front_desk'
  | 'member_demo'
  | 'accounts_user'

export type ResourceType = 'desk' | 'meeting_room' | 'phone_booth' | 'event_space'

export type SeatType =
  | 'Hot Desk'
  | 'Dedicated Desk'
  | 'Private Cabin Seat'
  | 'Executive Suite'
  | 'Boardroom'
  | 'Huddle Room'
  | 'Podcast / Phone Booth'
  | 'Workshop Hall'

export type SpaceStatus =
  | 'available'
  | 'occupied'
  | 'reserved'
  | 'maintenance'
  | 'archived'

export type BillingCycle = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual'

export type MembershipStatus =
  | 'draft'
  | 'pending'
  | 'active'
  | 'frozen'
  | 'expired'
  | 'cancelled'
  | 'archived'

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'no_show'

export type CheckInStatus =
  | 'checked_in'
  | 'checked_out'
  | 'no_show'
  | 'adjusted'

export type FacilityRequestCategory =
  | 'community_event'
  | 'amenity_booking'
  | 'maintenance_ticket'
  | 'feedback'

export type FacilityRequestStatus =
  | 'open'
  | 'in_review'
  | 'approved'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'archived'

export type InvoiceStatus =
  | 'draft'
  | 'posted'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'voided'
  | 'reversed'

export type PaymentMethod = 'UPI (Demo)' | 'Bank Transfer (Demo)' | 'Card (Demo)' | 'Cash (Demo)' | 'Credit Note'

export interface AuditEntry {
  id: string
  timestamp: string
  actorName: string
  actorRole: RoleId
  action: string
  entityType: string
  entityId: string
  entityRef: string
  summary: string
  severity?: 'info' | 'warning' | 'success' | 'error'
}

export interface RevisionSnapshot {
  version: number
  timestamp: string
  actorName: string
  note: string
  snapshot: Record<string, string | number | boolean | null>
}

export interface LocationSite {
  id: string
  code: string
  name: string
  city: string
  address: string
  phone: string
  floors: string[]
  zones: string[]
  openingHours: string
  active: boolean
}

export interface SpaceResource {
  id: string
  refCode: string // e.g. WN-CHN-D101
  locationId: string
  floor: string
  zone: string
  resourceType: ResourceType
  deskId: string // short label on floor grid e.g. D-101 or MR-A
  meetingRoomName?: string
  seatType: SeatType
  capacity: number
  hourlyRateInr: number
  dailyRateInr: number
  creditCostPerHour: number
  amenities: string[]
  status: SpaceStatus
  maintenanceBlock?: string
  maintenanceUntil?: string
  gridRow: number
  gridCol: number
  notes?: string
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface PlanTemplate {
  id: string
  code: string
  name: string
  description: string
  billingCycle: BillingCycle
  priceInr: number
  includedCredits: number
  includedHours: number
  depositInr: number
  freezeRule: string
  seatAccess: SeatType[]
  active: boolean
}

export interface MemberRecord {
  id: string
  refCode: string
  alias: string
  companyName: string
  contactEmail: string
  contactPhone: string
  locationId: string
  idVerificationLabel: string // always demo label
  joinedAt: string
  active: boolean
  notes?: string
}

export interface CreditLedgerEntry {
  id: string
  timestamp: string
  type: 'grant' | 'redemption' | 'adjustment' | 'reversal' | 'expiry' | 'renewal'
  deltaCredits: number
  deltaHours: number
  referenceId?: string
  referenceCode?: string
  note: string
  actorName: string
}

export interface Membership {
  id: string
  refCode: string // e.g. MEM-2026-001
  memberId: string
  planId: string
  planNameSnapshot: string
  locationId: string
  allowedCredits: number
  usedCredits: number
  allowedHours: number
  usedHours: number
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  priceInr: number
  depositInr: number
  billingCycle: BillingCycle
  freezeRule: string
  assignedDeskId?: string
  status: MembershipStatus
  autoRenew: boolean
  creditLedger: CreditLedgerEntry[]
  revisions: RevisionSnapshot[]
  notes?: string
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface Reservation {
  id: string
  refCode: string // e.g. RES-2026-001
  memberId: string
  membershipId?: string
  resourceId: string
  locationId: string
  date: string // YYYY-MM-DD
  startTime: string // HH:mm
  endTime: string // HH:mm
  durationHours: number
  guestCount: number
  bookingMode: 'plan_credit' | 'paid_booking'
  rateSnapshotInr: number
  estimatedChargeInr: number
  estimatedCredits: number
  status: ReservationStatus
  purpose?: string
  checkInId?: string
  invoiceId?: string
  cancellationReason?: string
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface CheckInRecord {
  id: string
  refCode: string // e.g. CHK-2026-001
  reservationId?: string
  memberId: string
  membershipId?: string
  resourceId: string
  locationId: string
  checkInAt: string // ISO datetime
  checkOutAt?: string // ISO datetime
  consumedHours: number
  consumedCredits: number
  redemptionApplied: boolean // Guarantees idempotent single redemption
  redemptionKey?: string
  noShow: boolean
  adjustmentNote?: string
  status: CheckInStatus
  billingChargeInr: number
  invoiceId?: string
  handledBy: string
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface FacilityRequest {
  id: string
  refCode: string // e.g. CMF-2026-001
  category: FacilityRequestCategory
  locationId: string
  title: string
  activityType: string
  eventDate: string // YYYY-MM-DD
  eventTime?: string
  resourceId?: string
  memberId?: string
  registeredMemberIds: string[]
  capacity?: number
  amenityName?: string
  issueDescription?: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  assignedStaff: string
  feedbackRating?: number
  status: FacilityRequestStatus
  comments: Array<{
    id: string
    author: string
    timestamp: string
    text: string
  }>
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface InvoiceLineItem {
  id: string
  description: string
  sourceType: 'plan' | 'booking' | 'amenity' | 'adjustment' | 'deposit'
  sourceRef?: string
  quantity: number
  unitPriceInr: number
  amountInr: number
}

export interface PaymentEntry {
  id: string
  timestamp: string
  amountInr: number
  method: PaymentMethod
  referenceNote: string
  recordedBy: string
  isRefund?: boolean
}

export interface InvoiceRecord {
  id: string
  refCode: string // e.g. INV-2026-001
  memberId: string
  membershipId?: string
  reservationId?: string
  locationId: string
  issueDate: string
  dueDate: string
  planChargeInr: number
  bookingChargeInr: number
  discountInr: number
  depositInr: number
  depositSettledInr: number
  subtotalInr: number
  taxRatePercent: number
  taxAmountInr: number
  totalInr: number
  paidInr: number
  refundedInr: number
  balanceInr: number
  status: InvoiceStatus
  lineItems: InvoiceLineItem[]
  payments: PaymentEntry[]
  refundRecord?: string
  notes?: string
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
  archived?: boolean
}

export interface WorkNestSettings {
  businessName: string
  legalTagline: string
  gstDemoLabel: string
  email: string
  phone: string
  website: string
  registeredAddress: string
  currency: 'INR'
  defaultTaxPercent: number
  workingHoursStart: string
  workingHoursEnd: string
  cancellationWindowHours: number
  noShowGraceMinutes: number
  expiryWarningDays: number
  defaultGraceCredits: number
  invoicePrefix: string
  reservationPrefix: string
  membershipPrefix: string
  checkInPrefix: string
  requestPrefix: string
  spacePrefix: string
  invoiceFooterNote: string
  printShowLogo: boolean
  printShowPoweredBy: boolean
  notifyExpiries: boolean
  notifyMaintenance: boolean
  notifyOverdueInvoices: boolean
  theme: 'light' | 'dark'
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy'
  staffDirectory: string[]
  seatTypes: SeatType[]
  activityTypes: string[]
}

export interface RolePermission {
  view: boolean
  create: boolean
  edit: boolean
  approve: boolean
  archive: boolean
  export: boolean
  configure: boolean
}

export type RoleMatrix = Record<RoleId, RolePermission>

export interface WorkNestNotification {
  id: string
  title: string
  message: string
  timestamp: string
  read: boolean
  linkTo: string
  category: 'expiry' | 'approval' | 'maintenance' | 'billing' | 'checkin' | 'system'
}

export interface WorkNestStateData {
  schemaVersion: number
  activeRole: RoleId
  locations: LocationSite[]
  spaces: SpaceResource[]
  planTemplates: PlanTemplate[]
  members: MemberRecord[]
  memberships: Membership[]
  reservations: Reservation[]
  checkIns: CheckInRecord[]
  facilityRequests: FacilityRequest[]
  invoices: InvoiceRecord[]
  auditLog: AuditEntry[]
  notifications: WorkNestNotification[]
  settings: WorkNestSettings
  counters: {
    space: number
    member: number
    membership: number
    reservation: number
    checkIn: number
    request: number
    invoice: number
  }
}

export const ROLE_META: Record<
  RoleId,
  { label: string; shortLabel: string; description: string; demoName: string }
> = {
  space_owner: {
    label: 'Space Owner (Admin)',
    shortLabel: 'Owner',
    description: 'Full demonstration control across layouts, pricing, approvals, billing, and data settings.',
    demoName: 'Karthik Sundaram',
  },
  community_manager: {
    label: 'Community Manager',
    shortLabel: 'Community',
    description: 'Manages memberships, events, reservations, member feedback, and facility requests.',
    demoName: 'Divya Natarajan',
  },
  front_desk: {
    label: 'Front Desk',
    shortLabel: 'Front Desk',
    description: 'Handles daily check-ins/outs, slot bookings, credit redemptions, and walk-in passes.',
    demoName: 'Pradeep Kumar',
  },
  member_demo: {
    label: 'Member Demo',
    shortLabel: 'Member',
    description: 'Read-focused view for browsing spaces, creating bookings, and viewing community updates.',
    demoName: 'Ananya Krishnan',
  },
  accounts_user: {
    label: 'Accounts User',
    shortLabel: 'Accounts',
    description: 'Manages invoices, payments, deposits, refunds, credit reconciliations, and financial exports.',
    demoName: 'Senthil Murugan',
  },
}

export const DEFAULT_ROLE_MATRIX: RoleMatrix = {
  space_owner: {
    view: true,
    create: true,
    edit: true,
    approve: true,
    archive: true,
    export: true,
    configure: true,
  },
  community_manager: {
    view: true,
    create: true,
    edit: true,
    approve: true,
    archive: false,
    export: true,
    configure: false,
  },
  front_desk: {
    view: true,
    create: true,
    edit: true,
    approve: false,
    archive: false,
    export: false,
    configure: false,
  },
  member_demo: {
    view: true,
    create: true,
    edit: false,
    approve: false,
    archive: false,
    export: false,
    configure: false,
  },
  accounts_user: {
    view: true,
    create: true,
    edit: true,
    approve: true,
    archive: true,
    export: true,
    configure: false,
  },
}
