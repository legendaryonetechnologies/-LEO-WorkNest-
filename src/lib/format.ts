import { format, parseISO, isValid } from 'date-fns'

export function formatInr(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value)
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(Number.isFinite(n) ? n : 0)
}

export function formatDateSafe(dateStr?: string, fmt = 'dd MMM yyyy'): string {
  if (!dateStr) return '—'
  try {
    const d = parseISO(dateStr)
    if (!isValid(d)) return dateStr
    return format(d, fmt)
  } catch {
    return dateStr
  }
}

export function formatDateTimeSafe(dateStr?: string): string {
  if (!dateStr) return '—'
  try {
    const d = parseISO(dateStr)
    if (!isValid(d)) return dateStr
    return format(d, 'dd MMM yyyy, HH:mm')
  } catch {
    return dateStr
  }
}

export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}
