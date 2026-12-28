import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { useWorkNestStore } from '../../store/useWorkNestStore'

export function ToastContainer() {
  const toasts = useWorkNestStore((s) => s.toasts)
  const dismissToast = useWorkNestStore((s) => s.dismissToast)

  if (toasts.length === 0) return null

  return (
    <div
      className="fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2 no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
              ? AlertCircle
              : t.type === 'warning'
                ? TriangleAlert
                : Info
        const iconColor =
          t.type === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : t.type === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : t.type === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-sky-600 dark:text-sky-400'

        return (
          <div
            key={t.id}
            className="animate-toast flex items-start gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] text-ink-muted">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 text-ink-muted hover:text-ink"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
