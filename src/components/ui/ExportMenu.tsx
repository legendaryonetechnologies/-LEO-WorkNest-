import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react'

interface ExportMenuProps {
  onCsv?: () => void
  onExcel?: () => void
  onPdf?: () => void
  onPrint?: () => void
  disabled?: boolean
}

export function ExportMenu({ onCsv, onExcel, onPdf, onPrint, disabled }: ExportMenuProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 no-print">
      {onCsv && (
        <button
          type="button"
          onClick={onCsv}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
          title="Export CSV"
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
      )}
      {onExcel && (
        <button
          type="button"
          onClick={onExcel}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
          title="Export Excel (.xlsx)"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Excel
        </button>
      )}
      {onPdf && (
        <button
          type="button"
          onClick={onPdf}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
          title="Export PDF"
        >
          <FileText className="h-3.5 w-3.5" />
          PDF
        </button>
      )}
      {onPrint && (
        <button
          type="button"
          onClick={onPrint}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted disabled:opacity-50"
          title="Print current view"
        >
          <Printer className="h-3.5 w-3.5" />
          Print
        </button>
      )}
    </div>
  )
}
