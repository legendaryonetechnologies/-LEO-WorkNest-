import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkNestStore } from '../store/useWorkNestStore'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { formatInr } from '../lib/format'

type ReportKey = 'occupancy' | 'revenue' | 'memberships' | 'checkins'

export function ReportsPage() {
  const spaces = useWorkNestStore((s) => s.spaces)
  const locations = useWorkNestStore((s) => s.locations)
  const memberships = useWorkNestStore((s) => s.memberships)
  const members = useWorkNestStore((s) => s.members)
  const invoices = useWorkNestStore((s) => s.invoices)
  const checkIns = useWorkNestStore((s) => s.checkIns)
  const settings = useWorkNestStore((s) => s.settings)

  const [report, setReport] = useState<ReportKey>('revenue')
  const [locFilter, setLocFilter] = useState('all')

  const matchLoc = (id: string) => locFilter === 'all' || id === locFilter
  const getLocName = (id: string) => locations.find((l) => l.id === id)?.city ?? 'Site'

  const reportData = useMemo(() => {
    if (report === 'occupancy') {
      const list = spaces.filter((s) => !s.archived && matchLoc(s.locationId))
      const byZone = new Map<string, { label: string; seats: number; occupied: number; available: number }>()
      list.forEach((sp) => {
        const cur = byZone.get(sp.zone) ?? { label: sp.zone, seats: 0, occupied: 0, available: 0 }
        cur.seats += sp.capacity
        if (sp.status === 'occupied') cur.occupied += sp.capacity
        if (sp.status === 'available') cur.available += sp.capacity
        byZone.set(sp.zone, cur)
      })
      const chart = Array.from(byZone.values()).map((c) => ({
        label: c.label,
        a: c.occupied,
        b: c.available,
        seats: c.seats,
      }))
      return {
        title: 'Space Capacity & Occupancy by Zone',
        labelA: 'Occupied Seats',
        labelB: 'Available Seats',
        chart,
        headers: ['Zone', 'Total Seats', 'Occupied Seats', 'Available Seats', 'Utilisation %'],
        rows: chart.map((c) => [
          c.label,
          c.seats,
          c.a,
          c.b,
          c.seats ? `${Math.round((c.a / c.seats) * 100)}%` : '0%',
        ]),
        kpis: [
          { label: 'Total Units', value: String(list.length) },
          { label: 'Total Seats', value: String(list.reduce((s, x) => s + x.capacity, 0)) },
          { label: 'Occupied Units', value: String(list.filter((x) => x.status === 'occupied').length) },
        ],
      }
    }

    if (report === 'memberships') {
      const list = memberships.filter((m) => !m.archived && matchLoc(m.locationId))
      const byPlan = new Map<string, { label: string; count: number; value: number; creditsUsed: number }>()
      list.forEach((m) => {
        const cur = byPlan.get(m.planNameSnapshot) ?? { label: m.planNameSnapshot, count: 0, value: 0, creditsUsed: 0 }
        cur.count += 1
        cur.value += m.priceInr
        cur.creditsUsed += m.usedCredits
        byPlan.set(m.planNameSnapshot, cur)
      })
      const raw = Array.from(byPlan.values())
      return {
        title: 'Memberships & Plan Value Breakdown',
        labelA: 'Subscriptions',
        labelB: 'Credits Used',
        chart: raw.map((c) => ({ label: c.label, a: c.count, b: c.creditsUsed })),
        headers: ['Plan', 'Subscriptions', 'Plan Value (INR)', 'Credits Used'],
        rows: raw.map((c) => [c.label, c.count, c.value, c.creditsUsed]),
        kpis: [
          { label: 'Subscriptions', value: String(list.length) },
          { label: 'Active', value: String(list.filter((x) => x.status === 'active').length) },
          { label: 'Contract Value', value: formatInr(list.reduce((s, x) => s + x.priceInr, 0)) },
        ],
      }
    }

    if (report === 'checkins') {
      const list = checkIns.filter((c) => !c.archived && matchLoc(c.locationId))
      const bySite = new Map<string, { label: string; visits: number; credits: number; hours: number }>()
      list.forEach((c) => {
        const city = getLocName(c.locationId)
        const cur = bySite.get(city) ?? { label: city, visits: 0, credits: 0, hours: 0 }
        cur.visits += 1
        cur.credits += c.consumedCredits
        cur.hours += c.consumedHours
        bySite.set(city, cur)
      })
      const raw = Array.from(bySite.values())
      return {
        title: 'Attendance & Credit Consumption Summary',
        labelA: 'Visits',
        labelB: 'Credits Redeemed',
        chart: raw.map((c) => ({ label: c.label, a: c.visits, b: c.credits })),
        headers: ['Location', 'Visits', 'Total Hours', 'Credits Redeemed'],
        rows: raw.map((c) => [c.label, c.visits, c.hours, c.credits]),
        kpis: [
          { label: 'Total Visits', value: String(list.length) },
          { label: 'Credits Redeemed', value: String(list.reduce((s, x) => s + x.consumedCredits, 0)) },
          { label: 'No-Shows', value: String(list.filter((x) => x.noShow).length) },
        ],
      }
    }

    // default: revenue
    const list = invoices.filter(
      (i) => !i.archived && matchLoc(i.locationId) && i.status !== 'voided' && i.status !== 'reversed',
    )
    const byStatus = new Map<string, { label: string; billed: number; collected: number }>()
    list.forEach((i) => {
      const key = i.status.replaceAll('_', ' ')
      const cur = byStatus.get(key) ?? { label: key, billed: 0, collected: 0 }
      cur.billed += i.totalInr
      cur.collected += i.paidInr - i.refundedInr
      byStatus.set(key, cur)
    })
    const raw = Array.from(byStatus.values())
    return {
      title: 'Revenue & Receivables Summary (INR Demo)',
      labelA: 'Billed (INR)',
      labelB: 'Collected (INR)',
      chart: raw.map((c) => ({ label: c.label, a: Math.round(c.billed), b: Math.round(c.collected) })),
      headers: ['Invoice Status', 'Billed (INR)', 'Net Collected (INR)', 'Balance Due (INR)'],
      rows: raw.map((c) => [c.label, Math.round(c.billed), Math.round(c.collected), Math.round(c.billed - c.collected)]),
      kpis: [
        { label: 'Total Billed', value: formatInr(list.reduce((s, x) => s + x.totalInr, 0)) },
        { label: 'Net Collected', value: formatInr(list.reduce((s, x) => s + (x.paidInr - x.refundedInr), 0)) },
        { label: 'Outstanding', value: formatInr(list.reduce((s, x) => s + x.balanceInr, 0)) },
      ],
    }
  }, [report, locFilter, spaces, memberships, invoices, checkIns, locations, members])

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs text-ink-muted">
            All metrics, charts, and downloads are calculated from the exact same filtered local dataset.
          </p>
        </div>
        <ExportMenu
          onCsv={() => downloadCsv(`leo-worknest-${report}`, reportData.headers, reportData.rows)}
          onExcel={() => downloadExcel(`leo-worknest-${report}`, report, reportData.headers, reportData.rows)}
          onPdf={() =>
            downloadPdfTable(
              `leo-worknest-${report}`,
              reportData.title,
              `Scope: ${locFilter === 'all' ? 'All Locations' : getLocName(locFilter)}`,
              reportData.headers,
              reportData.rows,
              settings,
            )
          }
          onPrint={() => window.print()}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 no-print">
        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-muted p-0.5">
          {(
            [
              ['revenue', 'Revenue & Billing'],
              ['occupancy', 'Occupancy & Capacity'],
              ['memberships', 'Memberships'],
              ['checkins', 'Attendance & Credits'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setReport(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                report === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={locFilter}
          onChange={(e) => setLocFilter(e.target.value)}
          className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="all">All Locations</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name} ({l.city})</option>
          ))}
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {reportData.kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface px-4 py-3.5">
            <span className="text-[11px] font-medium text-ink-muted">{k.label}</span>
            <div className="mt-1 font-display text-2xl font-semibold text-ink tabular-nums">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Chart */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-display text-sm font-semibold text-ink">{reportData.title}</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={reportData.chart} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--wn-border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--wn-ink-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--wn-ink-muted)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--wn-surface)',
                  borderColor: 'var(--wn-border)',
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="a" name={reportData.labelA} fill="#1b4e38" radius={[4, 4, 0, 0]} />
              <Bar dataKey="b" name={reportData.labelB} fill="#559c77" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Data Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            <tr>
              {reportData.headers.map((h) => (
                <th key={h} className="px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {reportData.rows.map((row, i) => (
              <tr key={i} className="hover:bg-surface-muted/40">
                {row.map((cell, j) => (
                  <td key={j} className={`px-4 py-3 ${j === 0 ? 'font-medium text-ink' : 'tabular-nums text-ink-muted'}`}>
                    {String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
