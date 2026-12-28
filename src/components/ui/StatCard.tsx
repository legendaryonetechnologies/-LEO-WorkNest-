import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '../../lib/format'

interface StatCardProps {
  label: string
  value: string | number
  subtext?: string
  icon: LucideIcon
  to?: string
  tone?: 'default' | 'forest' | 'amber' | 'rose'
}

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  to,
  tone = 'default',
}: StatCardProps) {
  const iconTone =
    tone === 'forest'
      ? 'bg-accent-soft text-accent'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
        : tone === 'rose'
          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
          : 'bg-surface-muted text-ink-muted'

  const content = (
    <div
      className={cn(
        'group flex h-full flex-col justify-between rounded-xl border border-border bg-surface p-4 transition',
        to && 'hover:border-accent/50 hover:shadow-sm',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', iconTone)}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
            {value}
          </span>
          {to && (
            <ArrowUpRight className="h-3.5 w-3.5 text-ink-muted opacity-0 transition group-hover:opacity-100" />
          )}
        </div>
        {subtext && <p className="mt-1 text-[11px] text-ink-muted">{subtext}</p>}
      </div>
    </div>
  )

  return to ? <Link to={to} className="block h-full">{content}</Link> : content
}
