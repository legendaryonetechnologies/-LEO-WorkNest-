import { z } from 'zod'
import type { WorkNestStateData } from '../domain/types'

export const STORAGE_KEY = 'leo_worknest_state_v1'
export const CURRENT_SCHEMA_VERSION = 1

const BasicBackupSchema = z.object({
  schemaVersion: z.number().int().positive(),
  locations: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  spaces: z.array(z.object({ id: z.string(), refCode: z.string(), locationId: z.string() }).passthrough()),
  members: z.array(z.object({ id: z.string(), alias: z.string() }).passthrough()),
  memberships: z.array(z.object({ id: z.string(), refCode: z.string(), memberId: z.string() }).passthrough()),
  reservations: z.array(z.object({ id: z.string(), refCode: z.string(), resourceId: z.string() }).passthrough()),
  checkIns: z.array(z.object({ id: z.string(), refCode: z.string() }).passthrough()),
  facilityRequests: z.array(z.object({ id: z.string(), refCode: z.string() }).passthrough()),
  invoices: z.array(z.object({ id: z.string(), refCode: z.string() }).passthrough()),
  settings: z.object({ businessName: z.string(), currency: z.string() }).passthrough(),
})

export function loadPersistedState(): WorkNestStateData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const check = BasicBackupSchema.safeParse(parsed)
    if (!check.success) return null
    return parsed as WorkNestStateData
  } catch {
    return null
  }
}

export function savePersistedState(state: WorkNestStateData): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function validateBackupJson(rawText: string): {
  valid: boolean
  data?: WorkNestStateData
  errors: string[]
  summary?: {
    spaces: number
    members: number
    memberships: number
    reservations: number
    checkIns: number
    facilityRequests: number
    invoices: number
  }
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { valid: false, errors: ['Invalid JSON syntax. Please check the file contents.'] }
  }

  const check = BasicBackupSchema.safeParse(parsed)
  if (!check.success) {
    return {
      valid: false,
      errors: check.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    }
  }

  const data = parsed as WorkNestStateData
  const errors: string[] = []
  const locationIds = new Set(data.locations.map((l) => l.id))
  const memberIds = new Set(data.members.map((m) => m.id))
  const spaceIds = new Set(data.spaces.map((s) => s.id))

  for (const s of data.spaces) {
    if (!locationIds.has(s.locationId)) {
      errors.push(`Space ${s.refCode} references missing location ID "${s.locationId}".`)
    }
  }
  for (const mem of data.memberships) {
    if (!memberIds.has(mem.memberId)) {
      errors.push(`Membership ${mem.refCode} references missing member ID "${mem.memberId}".`)
    }
  }
  for (const r of data.reservations) {
    if (!spaceIds.has(r.resourceId)) {
      errors.push(`Reservation ${r.refCode} references missing resource ID "${r.resourceId}".`)
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 12) }
  }

  return {
    valid: true,
    data,
    errors: [],
    summary: {
      spaces: data.spaces.length,
      members: data.members.length,
      memberships: data.memberships.length,
      reservations: data.reservations.length,
      checkIns: data.checkIns.length,
      facilityRequests: data.facilityRequests.length,
      invoices: data.invoices.length,
    },
  }
}
