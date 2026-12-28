let seq = 100
export function createId(prefix: string): string {
  seq += 1
  const rand = Math.random().toString(36).slice(2, 7)
  return `${prefix}-${Date.now().toString(36)}-${seq}-${rand}`
}

export function padRef(prefix: string, num: number, year?: number): string {
  const padded = String(num).padStart(3, '0')
  return year ? `${prefix}-${year}-${padded}` : `${prefix}-${padded}`
}
