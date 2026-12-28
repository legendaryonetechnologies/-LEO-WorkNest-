import { useState } from 'react'
import { Download, RotateCcw, Save, ShieldAlert, Upload } from 'lucide-react'
import { useWorkNestStore } from '../store/useWorkNestStore'
import { DEFAULT_ROLE_MATRIX, ROLE_META, type RoleId } from '../domain/types'
import { validateBackupJson } from '../store/storage'
import { downloadJsonFile } from '../lib/export'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { formatDateTimeSafe } from '../lib/format'

export function SettingsPage() {
  const store = useWorkNestStore()
  const { settings, updateSettings, auditLog, resetDemoData, importFullBackup } = store

  const [tab, setTab] = useState<'profile' | 'roles' | 'data' | 'audit'>('profile')
  const [draft, setDraft] = useState(settings)
  const [confirmReset, setConfirmReset] = useState(false)
  const [backupPreview, setBackupPreview] = useState<{
    valid: boolean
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
    raw?: ReturnType<typeof validateBackupJson>['data']
  } | null>(null)

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault()
    updateSettings(draft)
  }

  const handleExportBackup = () => {
    const payload = {
      schemaVersion: store.schemaVersion,
      activeRole: store.activeRole,
      locations: store.locations,
      spaces: store.spaces,
      planTemplates: store.planTemplates,
      members: store.members,
      memberships: store.memberships,
      reservations: store.reservations,
      checkIns: store.checkIns,
      facilityRequests: store.facilityRequests,
      invoices: store.invoices,
      auditLog: store.auditLog,
      notifications: store.notifications,
      settings: store.settings,
      counters: store.counters,
    }
    downloadJsonFile(`leo-worknest-backup-${new Date().toISOString().slice(0, 10)}.json`, payload)
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      const result = validateBackupJson(text)
      setBackupPreview({
        valid: result.valid,
        errors: result.errors,
        summary: result.summary,
        raw: result.data,
      })
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-ink">
          Settings &amp; Data Management
        </h1>
        <p className="text-xs text-ink-muted">
          Business profile, numbering formats, simulated role permissions, JSON backups, and local activity history.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1.5">
        {(
          [
            ['profile', 'Business Profile & Rules'],
            ['roles', 'Role Matrix (Simulated)'],
            ['data', 'Backup, Restore & Reset'],
            ['audit', `Activity Log (${auditLog.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === key ? 'bg-accent text-white' : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveSettings} className="space-y-4 rounded-xl border border-border bg-surface p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Product / Business Name</label>
              <input
                type="text"
                value={draft.businessName}
                onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Tagline</label>
              <input
                type="text"
                value={draft.legalTagline}
                onChange={(e) => setDraft({ ...draft, legalTagline: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Contact Email (Demo)</label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Phone (Demo)</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Registered Address (shown on printable invoices)</label>
              <input
                type="text"
                value={draft.registeredAddress}
                onChange={(e) => setDraft({ ...draft, registeredAddress: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Default Tax % (Demo)</label>
              <input
                type="number"
                min={0}
                max={40}
                value={draft.defaultTaxPercent}
                onChange={(e) => setDraft({ ...draft, defaultTaxPercent: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Expiry Warning Window (days)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={draft.expiryWarningDays}
                onChange={(e) => setDraft({ ...draft, expiryWarningDays: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Working Hours Start</label>
              <input
                type="time"
                value={draft.workingHoursStart}
                onChange={(e) => setDraft({ ...draft, workingHoursStart: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Working Hours End</label>
              <input
                type="time"
                value={draft.workingHoursEnd}
                onChange={(e) => setDraft({ ...draft, workingHoursEnd: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ['invoicePrefix', 'Invoice Prefix'],
                ['membershipPrefix', 'Membership Prefix'],
                ['reservationPrefix', 'Reservation Prefix'],
                ['checkInPrefix', 'Check-In Prefix'],
                ['requestPrefix', 'Request Prefix'],
                ['spacePrefix', 'Space Prefix'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">{label}</label>
                <input
                  type="text"
                  value={draft[field]}
                  onChange={(e) => setDraft({ ...draft, [field]: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-5 text-xs">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.printShowLogo}
                onChange={(e) => setDraft({ ...draft, printShowLogo: e.target.checked })}
                className="accent-accent"
              />
              Show Legendary One logo on printouts
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.printShowPoweredBy}
                onChange={(e) => setDraft({ ...draft, printShowPoweredBy: e.target.checked })}
                className="accent-accent"
              />
              Include &ldquo;Powered by Legendary One&rdquo; footer
            </label>
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              <Save className="h-3.5 w-3.5" />
              Save Settings
            </button>
          </div>
        </form>
      )}

      {tab === 'roles' && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Simulated Frontend Controls:</strong> Role switching adjusts UI permissions for demonstration purposes only and is not production authentication or security.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase text-ink-muted">
                <tr>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5 text-center">View</th>
                  <th className="px-3 py-2.5 text-center">Create</th>
                  <th className="px-3 py-2.5 text-center">Edit</th>
                  <th className="px-3 py-2.5 text-center">Approve</th>
                  <th className="px-3 py-2.5 text-center">Archive</th>
                  <th className="px-3 py-2.5 text-center">Export</th>
                  <th className="px-3 py-2.5 text-center">Configure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(Object.keys(DEFAULT_ROLE_MATRIX) as RoleId[]).map((r) => {
                  const p = DEFAULT_ROLE_MATRIX[r]
                  return (
                    <tr key={r}>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-ink">{ROLE_META[r].label}</div>
                        <div className="text-[10px] text-ink-muted">{ROLE_META[r].demoName}</div>
                      </td>
                      {(['view', 'create', 'edit', 'approve', 'archive', 'export', 'configure'] as const).map((k) => (
                        <td key={k} className="px-3 py-2.5 text-center">
                          <span className={p[k] ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'text-ink-muted/50'}>
                            {p[k] ? '✓' : '—'}
                          </span>
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="font-display text-sm font-semibold text-ink">JSON Backup Export</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Download a complete snapshot of all spaces, members, memberships, reservations, check-ins, requests, invoices, and settings stored in this browser.
              </p>
              <button
                type="button"
                onClick={handleExportBackup}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="font-display text-sm font-semibold text-ink">Validated JSON Restore</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Upload a backup JSON file. Schema and foreign-key relationships are validated before replacing any existing local data.
              </p>
              <label className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-muted/80">
                <Upload className="h-3.5 w-3.5" />
                Choose Backup File
                <input type="file" accept="application/json,.json" onChange={handleImportFile} className="hidden" />
              </label>
            </div>
          </div>

          {backupPreview && (
            <div className={`rounded-xl border p-4 text-xs ${backupPreview.valid ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/30'}`}>
              {backupPreview.valid && backupPreview.summary ? (
                <div className="space-y-2">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300">Backup validated successfully</div>
                  <p className="text-ink-muted">
                    Spaces: {backupPreview.summary.spaces} · Members: {backupPreview.summary.members} · Memberships: {backupPreview.summary.memberships} · Reservations: {backupPreview.summary.reservations} · Invoices: {backupPreview.summary.invoices}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (backupPreview.raw) {
                          importFullBackup(backupPreview.raw)
                          setBackupPreview(null)
                        }
                      }}
                      className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white"
                    >
                      Confirm Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setBackupPreview(null)}
                      className="rounded-lg border border-border bg-surface px-3 py-1.5"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="font-semibold text-rose-800 dark:text-rose-300">Restore blocked — validation errors</div>
                  <ul className="mt-1 list-disc pl-5 text-rose-700 dark:text-rose-300">
                    {backupPreview.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 dark:border-rose-900/70 dark:bg-rose-950/20">
            <h2 className="font-display text-sm font-semibold text-rose-800 dark:text-rose-300">
              Reset Demo Data
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Erases all local changes in browser storage and re-initializes the default Tamil Nadu fictional workspace dataset.
            </p>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {auditLog.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 text-[11px] text-ink-muted whitespace-nowrap">
                    {formatDateTimeSafe(a.timestamp)}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">{a.actorName}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-accent whitespace-nowrap">{a.entityRef}</td>
                  <td className="px-4 py-2.5 text-ink">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        title="Reset all demo data?"
        message="This will permanently clear any edits you made in local browser storage and restore the fresh LEO WorkNest fictional seed records."
        confirmLabel="Yes, Reset Data"
        danger
        onConfirm={resetDemoData}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  )
}
