import { useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  Archive,
  Building2,
  Edit3,
  Grid3X3,
  List,
  Plus,
  RotateCcw,
  Search,
  Wrench,
} from 'lucide-react'
import { useWorkNestStore } from '../store/useWorkNestStore'
import type { ResourceType, SeatType, SpaceResource, SpaceStatus } from '../domain/types'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel, downloadPdfTable } from '../lib/export'
import { cn, formatDateTimeSafe, formatInr } from '../lib/format'

export function SpacesPage() {
  const [params, setParams] = useSearchParams()
  const spaces = useWorkNestStore((s) => s.spaces)
  const locations = useWorkNestStore((s) => s.locations)
  const reservations = useWorkNestStore((s) => s.reservations)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)
  const createSpace = useWorkNestStore((s) => s.createSpace)
  const updateSpace = useWorkNestStore((s) => s.updateSpace)
  const toggleArchiveSpace = useWorkNestStore((s) => s.toggleArchiveSpace)

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>(params.get('status') || 'all')
  const [floorFilter, setFloorFilter] = useState<string>('all')
  const [showArchived, setShowArchived] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SpaceResource | null>(null)
  const [formError, setFormError] = useState('')

  const [form, setForm] = useState({
    locationId: locations[0]?.id ?? '',
    floor: 'Floor 1',
    zone: 'Open Studio',
    resourceType: 'desk' as ResourceType,
    deskId: '',
    meetingRoomName: '',
    seatType: 'Hot Desk' as SeatType,
    capacity: 1,
    hourlyRateInr: 180,
    dailyRateInr: 750,
    creditCostPerHour: 1,
    status: 'available' as SpaceStatus,
    maintenanceBlock: '',
    amenitiesText: 'Power Strip, Wi-Fi 6',
  })

  const highlightedId = params.get('highlight')
  const detailSpace = highlightedId ? spaces.find((s) => s.id === highlightedId) ?? null : null

  const filtered = useMemo(() => {
    return spaces.filter((sp) => {
      if (!showArchived && sp.archived) return false
      if (showArchived && !sp.archived) return false
      if (selectedLocationId !== 'all' && sp.locationId !== selectedLocationId) return false
      if (statusFilter !== 'all' && sp.status !== statusFilter) return false
      if (floorFilter !== 'all' && sp.floor !== floorFilter) return false
      const q = search.trim().toLowerCase()
      if (q) {
        return (
          sp.refCode.toLowerCase().includes(q) ||
          sp.deskId.toLowerCase().includes(q) ||
          (sp.meetingRoomName || '').toLowerCase().includes(q) ||
          sp.zone.toLowerCase().includes(q) ||
          sp.seatType.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [spaces, selectedLocationId, statusFilter, floorFilter, search, showArchived])

  const getLocName = (id: string) => locations.find((l) => l.id === id)?.name ?? 'Location'
  const floors = useMemo(() => Array.from(new Set(spaces.map((s) => s.floor))).sort(), [spaces])

  const openCreate = () => {
    setEditing(null)
    setFormError('')
    setForm({
      locationId: selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id ?? ''),
      floor: 'Floor 1',
      zone: 'Open Studio',
      resourceType: 'desk',
      deskId: '',
      meetingRoomName: '',
      seatType: 'Hot Desk',
      capacity: 1,
      hourlyRateInr: 180,
      dailyRateInr: 750,
      creditCostPerHour: 1,
      status: 'available',
      maintenanceBlock: '',
      amenitiesText: 'Power Strip, Wi-Fi 6',
    })
    setFormOpen(true)
  }

  const openEdit = (sp: SpaceResource) => {
    setEditing(sp)
    setFormError('')
    setForm({
      locationId: sp.locationId,
      floor: sp.floor,
      zone: sp.zone,
      resourceType: sp.resourceType,
      deskId: sp.deskId,
      meetingRoomName: sp.meetingRoomName || '',
      seatType: sp.seatType,
      capacity: sp.capacity,
      hourlyRateInr: sp.hourlyRateInr,
      dailyRateInr: sp.dailyRateInr,
      creditCostPerHour: sp.creditCostPerHour,
      status: sp.status,
      maintenanceBlock: sp.maintenanceBlock || '',
      amenitiesText: sp.amenities.join(', '),
    })
    setFormOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.deskId.trim()) {
      setFormError('Desk / Room ID is required.')
      return
    }
    const amenities = form.amenitiesText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean)

    if (editing) {
      const res = updateSpace(
        editing.id,
        {
          locationId: form.locationId,
          floor: form.floor,
          zone: form.zone,
          resourceType: form.resourceType,
          deskId: form.deskId.trim(),
          meetingRoomName: form.meetingRoomName.trim() || undefined,
          seatType: form.seatType,
          capacity: Number(form.capacity),
          hourlyRateInr: Number(form.hourlyRateInr),
          dailyRateInr: Number(form.dailyRateInr),
          creditCostPerHour: Number(form.creditCostPerHour),
          status: form.status,
          maintenanceBlock: form.maintenanceBlock.trim() || undefined,
          amenities,
        },
        'Updated via Locations & Layout form',
      )
      if (!res.ok) return setFormError(res.error || 'Update failed')
    } else {
      const res = createSpace({
        locationId: form.locationId,
        floor: form.floor,
        zone: form.zone,
        resourceType: form.resourceType,
        deskId: form.deskId.trim(),
        meetingRoomName: form.meetingRoomName.trim() || undefined,
        seatType: form.seatType,
        capacity: Number(form.capacity),
        hourlyRateInr: Number(form.hourlyRateInr),
        dailyRateInr: Number(form.dailyRateInr),
        creditCostPerHour: Number(form.creditCostPerHour),
        status: form.status,
        maintenanceBlock: form.maintenanceBlock.trim() || undefined,
        amenities,
        gridRow: 1,
        gridCol: 1,
      })
      if (!res.ok) return setFormError(res.error || 'Creation failed')
    }
    setFormOpen(false)
  }

  const exportHeaders = ['Ref Code', 'Location', 'Floor', 'Zone', 'Desk ID', 'Room', 'Seat Type', 'Capacity', 'Hourly (INR)', 'Status', 'Maintenance']
  const exportRows = filtered.map((sp) => [
    sp.refCode,
    getLocName(sp.locationId),
    sp.floor,
    sp.zone,
    sp.deskId,
    sp.meetingRoomName || '',
    sp.seatType,
    sp.capacity,
    sp.hourlyRateInr,
    sp.status,
    sp.maintenanceBlock || '',
  ])

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Locations &amp; Space Layout
          </h1>
          <p className="text-xs text-ink-muted">
            Visual desk grid, meeting rooms, unique resource codes, and maintenance blocks (no facility capacity certification claimed).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-spaces', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-spaces', 'Spaces', exportHeaders, exportRows)}
            onPdf={() =>
              downloadPdfTable(
                'leo-worknest-spaces',
                'Locations & Space Layout',
                `Filtered records: ${filtered.length}`,
                exportHeaders,
                exportRows,
                settings,
              )
            }
          />
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Space
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search desk ID, room, zone…"
              className="w-52 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="reserved">Reserved</option>
            <option value="maintenance">Maintenance</option>
          </select>
          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All Floors</option>
            {floors.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <label className="inline-flex cursor-pointer items-center gap-1.5 px-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-border accent-accent"
            />
            Archived
          </label>
        </div>

        <div className="flex items-center rounded-lg border border-border bg-surface-muted p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition',
              viewMode === 'grid' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Floor Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition',
              viewMode === 'table' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No matching spaces"
          description="Try adjusting your filters or add a new desk or meeting room to this layout."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white"
            >
              Add Space Resource
            </button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((sp) => (
            <div
              key={sp.id}
              onClick={() => setParams({ highlight: sp.id })}
              className={cn(
                'flex cursor-pointer flex-col justify-between rounded-xl border bg-surface p-4 transition hover:border-accent/60 hover:shadow-sm',
                highlightedId === sp.id ? 'border-accent ring-2 ring-accent/20' : 'border-border',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-accent">{sp.deskId}</span>
                    <h3 className="text-sm font-semibold text-ink">
                      {sp.meetingRoomName || sp.seatType}
                    </h3>
                  </div>
                  <StatusBadge status={sp.status} />
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {getLocName(sp.locationId)} · {sp.floor} · {sp.zone}
                </p>
                {sp.maintenanceBlock && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1.5 text-[11px] text-orange-800 dark:bg-orange-950/40 dark:text-orange-300">
                    <Wrench className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{sp.maintenanceBlock}</span>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1">
                  {sp.amenities.slice(0, 3).map((a) => (
                    <span
                      key={a}
                      className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[11px]">
                <span className="text-ink-muted">
                  Cap: <strong className="text-ink">{sp.capacity}</strong> · {formatInr(sp.hourlyRateInr)}/hr
                </span>
                <span className="font-mono text-[10px] text-ink-muted">{sp.creditCostPerHour} cr/hr</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Floor / Zone</th>
                <th className="px-4 py-3">Desk / Room</th>
                <th className="px-4 py-3">Seat Type</th>
                <th className="px-4 py-3">Cap.</th>
                <th className="px-4 py-3">Rate / Hr</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((sp) => (
                <tr key={sp.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 font-mono text-[11px] font-medium text-accent">
                    <button type="button" onClick={() => setParams({ highlight: sp.id })} className="hover:underline">
                      {sp.refCode}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-ink">{getLocName(sp.locationId)}</td>
                  <td className="px-4 py-3 text-ink-muted">{sp.floor} · {sp.zone}</td>
                  <td className="px-4 py-3 font-medium text-ink">
                    {sp.deskId}{sp.meetingRoomName ? ` — ${sp.meetingRoomName}` : ''}
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{sp.seatType}</td>
                  <td className="px-4 py-3 tabular-nums text-ink">{sp.capacity}</td>
                  <td className="px-4 py-3 tabular-nums text-ink">{formatInr(sp.hourlyRateInr)}</td>
                  <td className="px-4 py-3"><StatusBadge status={sp.status} /></td>
                  <td className="px-4 py-3 text-[11px] text-ink-muted">{formatDateTimeSafe(sp.updatedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(sp)}
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        title="Edit"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleArchiveSpace(sp.id)}
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                        title={sp.archived ? 'Restore' : 'Archive'}
                      >
                        {sp.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Space ${editing.deskId}` : 'Add Space Resource'}
        description="Configure location, floor, zone, seat type, capacity, and rate snapshot."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Location *</label>
              <select
                value={form.locationId}
                onChange={(e) => setForm({ ...form, locationId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name} ({l.city})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Desk / Room ID *</label>
              <input
                type="text"
                required
                value={form.deskId}
                onChange={(e) => setForm({ ...form, deskId: e.target.value })}
                placeholder="e.g. D-105 or MR-C"
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Floor *</label>
              <input
                type="text"
                required
                value={form.floor}
                onChange={(e) => setForm({ ...form, floor: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Zone *</label>
              <input
                type="text"
                required
                value={form.zone}
                onChange={(e) => setForm({ ...form, zone: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Seat Type</label>
              <select
                value={form.seatType}
                onChange={(e) => setForm({ ...form, seatType: e.target.value as SeatType })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {settings.seatTypes.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Resource Type</label>
              <select
                value={form.resourceType}
                onChange={(e) => setForm({ ...form, resourceType: e.target.value as ResourceType })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="desk">Desk / Cabin</option>
                <option value="meeting_room">Meeting Room</option>
                <option value="phone_booth">Phone / Podcast Booth</option>
                <option value="event_space">Event / Workshop Space</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Meeting Room Name (optional)</label>
              <input
                type="text"
                value={form.meetingRoomName}
                onChange={(e) => setForm({ ...form, meetingRoomName: e.target.value })}
                placeholder="e.g. Jasmine Huddle Room"
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as SpaceStatus })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="reserved">Reserved</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Capacity (seats)</label>
              <input
                type="number"
                min={1}
                max={200}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Hourly Rate (INR)</label>
              <input
                type="number"
                min={0}
                value={form.hourlyRateInr}
                onChange={(e) => setForm({ ...form, hourlyRateInr: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Daily Rate (INR)</label>
              <input
                type="number"
                min={0}
                value={form.dailyRateInr}
                onChange={(e) => setForm({ ...form, dailyRateInr: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Credits per Hour</label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={form.creditCostPerHour}
                onChange={(e) => setForm({ ...form, creditCostPerHour: Number(e.target.value) })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Amenities (comma separated)</label>
            <input
              type="text"
              value={form.amenitiesText}
              onChange={(e) => setForm({ ...form, amenitiesText: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Maintenance Block Note (if any)</label>
            <input
              type="text"
              value={form.maintenanceBlock}
              onChange={(e) => setForm({ ...form, maintenanceBlock: e.target.value })}
              placeholder="Reason or ticket ref for blocking this resource"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              {editing ? 'Save Changes' : 'Create Space'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailSpace)}
        onClose={() => setParams({})}
        title={detailSpace ? `${detailSpace.deskId} — ${detailSpace.meetingRoomName || detailSpace.seatType}` : ''}
        description={detailSpace ? `${detailSpace.refCode} · ${getLocName(detailSpace.locationId)}` : ''}
        size="lg"
        footer={
          detailSpace && (
            <>
              <Link
                to={`/reservations?new=1&resourceId=${detailSpace.id}`}
                className="rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Book This Space
              </Link>
              <button
                type="button"
                onClick={() => {
                  const target = detailSpace
                  setParams({})
                  openEdit(target)
                }}
                className="rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Edit Configuration
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleArchiveSpace(detailSpace.id)
                  setParams({})
                }}
                className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {detailSpace.archived ? 'Restore' : 'Archive'}
              </button>
            </>
          )
        }
      >
        {detailSpace && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-muted/60 p-3 text-xs sm:grid-cols-4">
              <div><span className="text-ink-muted">Floor</span><div className="font-semibold text-ink">{detailSpace.floor}</div></div>
              <div><span className="text-ink-muted">Zone</span><div className="font-semibold text-ink">{detailSpace.zone}</div></div>
              <div><span className="text-ink-muted">Capacity</span><div className="font-semibold text-ink">{detailSpace.capacity} seat(s)</div></div>
              <div><span className="text-ink-muted">Status</span><div className="mt-0.5"><StatusBadge status={detailSpace.status} /></div></div>
              <div><span className="text-ink-muted">Hourly Rate</span><div className="font-semibold text-ink">{formatInr(detailSpace.hourlyRateInr)}</div></div>
              <div><span className="text-ink-muted">Daily Rate</span><div className="font-semibold text-ink">{formatInr(detailSpace.dailyRateInr)}</div></div>
              <div><span className="text-ink-muted">Credit Cost</span><div className="font-semibold text-ink">{detailSpace.creditCostPerHour} cr/hr</div></div>
              <div><span className="text-ink-muted">Updated</span><div className="font-medium text-ink">{formatDateTimeSafe(detailSpace.updatedAt)}</div></div>
            </div>

            {detailSpace.maintenanceBlock && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300">
                <strong>Maintenance block:</strong> {detailSpace.maintenanceBlock}
              </div>
            )}

            <div>
              <h3 className="mb-2 text-xs font-semibold text-ink">Linked Reservations</h3>
              {reservations.filter((r) => r.resourceId === detailSpace.id).length === 0 ? (
                <p className="text-xs text-ink-muted">No reservations linked to this space yet.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {reservations
                    .filter((r) => r.resourceId === detailSpace.id)
                    .slice(0, 6)
                    .map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div>
                          <span className="font-mono font-semibold text-accent">{r.refCode}</span>
                          <span className="ml-2 text-ink">{r.date} · {r.startTime}–{r.endTime}</span>
                        </div>
                        <StatusBadge status={r.status} />
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold text-ink">Revision History</h3>
              {detailSpace.revisions.length === 0 ? (
                <p className="text-xs text-ink-muted">No revisions logged yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailSpace.revisions.map((rev) => (
                    <div key={rev.version} className="flex items-center justify-between rounded-lg bg-surface-muted/50 px-3 py-2 text-xs">
                      <span><strong>v{rev.version}</strong> — {rev.note} ({rev.actorName})</span>
                      <span className="text-[11px] text-ink-muted">{formatDateTimeSafe(rev.timestamp)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
