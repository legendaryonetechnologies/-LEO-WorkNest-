import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Calendar,
  MessageSquareHeart,
  Plus,
  Search,
  Send,
  Users,
  Wrench,
} from 'lucide-react'
import { useWorkNestStore } from '../store/useWorkNestStore'
import type { FacilityRequestCategory, FacilityRequestStatus } from '../domain/types'
import { StatusBadge } from '../components/ui/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { EmptyState } from '../components/ui/EmptyState'
import { ExportMenu } from '../components/ui/ExportMenu'
import { downloadCsv, downloadExcel } from '../lib/export'
import { formatDateSafe, formatDateTimeSafe, todayIso } from '../lib/format'

export function CommunityPage() {
  const [params, setParams] = useSearchParams()
  const requests = useWorkNestStore((s) => s.facilityRequests)
  const locations = useWorkNestStore((s) => s.locations)
  const members = useWorkNestStore((s) => s.members)
  const spaces = useWorkNestStore((s) => s.spaces)
  const settings = useWorkNestStore((s) => s.settings)
  const selectedLocationId = useWorkNestStore((s) => s.selectedLocationId)

  const createFacilityRequest = useWorkNestStore((s) => s.createFacilityRequest)
  const updateFacilityRequest = useWorkNestStore((s) => s.updateFacilityRequest)
  const addRequestComment = useWorkNestStore((s) => s.addRequestComment)
  const registerMemberForEvent = useWorkNestStore((s) => s.registerMemberForEvent)

  const [tab, setTab] = useState<'all' | FacilityRequestCategory>('all')
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [regMemberId, setRegMemberId] = useState(members[0]?.id ?? '')

  const [form, setForm] = useState({
    category: 'community_event' as FacilityRequestCategory,
    locationId: selectedLocationId !== 'all' ? selectedLocationId : (locations[0]?.id ?? ''),
    title: '',
    activityType: settings.activityTypes[0] ?? 'Founder Chai Meetup',
    eventDate: todayIso(),
    eventTime: '17:00',
    resourceId: '',
    amenityName: '',
    issueDescription: '',
    capacity: 20,
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    assignedStaff: settings.staffDirectory[0] ?? 'Divya Natarajan',
    feedbackRating: 5,
  })

  const highlightedId = params.get('highlight')
  const detailReq = highlightedId ? requests.find((r) => r.id === highlightedId) ?? null : null

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (r.archived) return false
      if (selectedLocationId !== 'all' && r.locationId !== selectedLocationId) return false
      if (tab !== 'all' && r.category !== tab) return false
      const q = search.trim().toLowerCase()
      if (q) {
        return (
          r.refCode.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.assignedStaff.toLowerCase().includes(q) ||
          r.activityType.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [requests, selectedLocationId, tab, search])

  const getLocName = (id: string) => locations.find((l) => l.id === id)?.city ?? 'Site'

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) return
    const res = createFacilityRequest({
      category: form.category,
      locationId: form.locationId,
      title: form.title.trim(),
      activityType: form.activityType,
      eventDate: form.eventDate,
      eventTime: form.eventTime || undefined,
      resourceId: form.resourceId || undefined,
      registeredMemberIds: [],
      capacity: form.category === 'community_event' ? Number(form.capacity) : undefined,
      amenityName: form.category === 'amenity_booking' ? form.amenityName : undefined,
      issueDescription: form.issueDescription.trim() || undefined,
      feedbackRating: form.category === 'feedback' ? Number(form.feedbackRating) : undefined,
      priority: form.priority,
      assignedStaff: form.assignedStaff,
      status: 'open',
    })
    if (res.ok) {
      setCreateOpen(false)
      setForm({ ...form, title: '', issueDescription: '', amenityName: '' })
    }
  }

  const exportHeaders = ['Ref ID', 'Category', 'Title', 'Activity', 'Date', 'Staff', 'Priority', 'Status']
  const exportRows = filtered.map((r) => [
    r.refCode,
    r.category,
    r.title,
    r.activityType,
    r.eventDate,
    r.assignedStaff,
    r.priority,
    r.status,
  ])

  const kanbanCols: Array<{ key: FacilityRequestStatus; label: string }> = [
    { key: 'open', label: 'Open' },
    { key: 'in_review', label: 'In Review' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'approved', label: 'Approved' },
    { key: 'resolved', label: 'Resolved' },
  ]

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Community &amp; Facility Requests
          </h1>
          <p className="text-xs text-ink-muted">
            Local community events, member registrations, amenity bookings, maintenance tickets, and feedback records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onCsv={() => downloadCsv('leo-worknest-community', exportHeaders, exportRows)}
            onExcel={() => downloadExcel('leo-worknest-community', 'Community', exportHeaders, exportRows)}
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            New Request / Event
          </button>
        </div>
      </div>

      {/* Category Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface-muted p-0.5">
          {(
            [
              ['all', 'All'],
              ['community_event', 'Events'],
              ['maintenance_ticket', 'Maintenance'],
              ['amenity_booking', 'Amenities'],
              ['feedback', 'Feedback'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                tab === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events, tickets, staff…"
            className="w-56 rounded-lg border border-border bg-surface-muted/50 py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={MessageSquareHeart}
          title="No requests or events"
          description="Log a maintenance ticket, community meetup, or member feedback item."
        />
      ) : tab === 'maintenance_ticket' ? (
        /* Kanban board for Maintenance Tickets */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {kanbanCols.map((col) => {
            const colItems = filtered.filter((r) => r.status === col.key)
            return (
              <div key={col.key} className="rounded-xl border border-border bg-surface-muted/50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">{col.label}</span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                    {colItems.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setParams({ highlight: item.id })}
                      className="w-full rounded-lg border border-border bg-surface p-3 text-left shadow-xs transition hover:border-accent/60"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-semibold text-accent">{item.refCode}</span>
                        <StatusBadge status={item.priority} />
                      </div>
                      <div className="mt-1 text-xs font-semibold text-ink">{item.title}</div>
                      <div className="mt-1.5 text-[10px] text-ink-muted">
                        {item.assignedStaff} · {getLocName(item.locationId)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3">Ref ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Event / Issue</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Registrations / Detail</th>
                <th className="px-4 py-3">Assigned Staff</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 font-mono text-[11px] font-semibold text-accent">
                    <button type="button" onClick={() => setParams({ highlight: r.id })} className="hover:underline">
                      {r.refCode}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                      {r.category === 'community_event' ? (
                        <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                      ) : r.category === 'maintenance_ticket' ? (
                        <Wrench className="h-3.5 w-3.5 text-orange-600" />
                      ) : (
                        <MessageSquareHeart className="h-3.5 w-3.5 text-sky-600" />
                      )}
                      {r.category.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{r.title}</div>
                    <div className="text-[11px] text-ink-muted">{r.activityType} · {getLocName(r.locationId)}</div>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-ink">
                    {formatDateSafe(r.eventDate)} {r.eventTime ? `· ${r.eventTime}` : ''}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-ink-muted">
                    {r.category === 'community_event'
                      ? `${r.registeredMemberIds.length}${r.capacity ? `/${r.capacity}` : ''} registered`
                      : r.category === 'amenity_booking'
                        ? r.amenityName || 'Amenity'
                        : r.category === 'feedback'
                          ? `${r.feedbackRating ?? 5}/5 stars`
                          : 'Facility issue'}
                  </td>
                  <td className="px-4 py-3 text-ink">{r.assignedStaff}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Community Event or Facility Request"
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as FacilityRequestCategory })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="community_event">Community Event</option>
                <option value="maintenance_ticket">Maintenance Ticket</option>
                <option value="amenity_booking">Amenity Booking</option>
                <option value="feedback">Member Feedback</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Location</label>
              <select
                value={form.locationId}
                onChange={(e) => setForm({ ...form, locationId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-ink">Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Friday Chai Networking or AC Repair in MR-A"
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Activity Type</label>
              <select
                value={form.activityType}
                onChange={(e) => setForm({ ...form, activityType: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {settings.activityTypes.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Assigned Staff</label>
              <select
                value={form.assignedStaff}
                onChange={(e) => setForm({ ...form, assignedStaff: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                {settings.staffDirectory.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Date</label>
              <input
                type="date"
                value={form.eventDate}
                onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as 'low' | 'medium' | 'high' | 'urgent' })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            {form.category === 'community_event' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Capacity</label>
                <input
                  type="number"
                  min={1}
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
            )}
            {form.category === 'amenity_booking' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Amenity Name</label>
                <input
                  type="text"
                  value={form.amenityName}
                  onChange={(e) => setForm({ ...form, amenityName: e.target.value })}
                  placeholder="e.g. Projector Kit / Locker"
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">Linked Resource (optional)</label>
              <select
                value={form.resourceId}
                onChange={(e) => setForm({ ...form, resourceId: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="">None</option>
                {spaces.filter((s) => !s.archived).map((sp) => (
                  <option key={sp.id} value={sp.id}>{sp.deskId} · {sp.meetingRoomName || sp.seatType}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Details / Description</label>
            <textarea
              rows={3}
              value={form.issueDescription}
              onChange={(e) => setForm({ ...form, issueDescription: e.target.value })}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-border px-3.5 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white">Submit Record</button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailReq)}
        onClose={() => setParams({})}
        title={detailReq ? `${detailReq.refCode} · ${detailReq.title}` : ''}
        description={detailReq ? `${detailReq.category.replace('_', ' ')} · Assigned to ${detailReq.assignedStaff}` : ''}
        size="lg"
      >
        {detailReq && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detailReq.priority} />
              <select
                value={detailReq.status}
                onChange={(e) => updateFacilityRequest(detailReq.id, { status: e.target.value as FacilityRequestStatus })}
                className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink"
              >
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="approved">Approved</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {detailReq.issueDescription && (
              <p className="rounded-lg bg-surface-muted/60 p-3 text-ink">{detailReq.issueDescription}</p>
            )}

            {detailReq.category === 'community_event' && (
              <div className="rounded-lg border border-border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <Users className="h-3.5 w-3.5 text-accent" />
                    Registered Members ({detailReq.registeredMemberIds.length}{detailReq.capacity ? `/${detailReq.capacity}` : ''})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={regMemberId}
                      onChange={(e) => setRegMemberId(e.target.value)}
                      className="rounded border border-border bg-surface px-2 py-1 text-[11px]"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>{m.alias}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => registerMemberForEvent(detailReq.id, regMemberId)}
                      className="rounded bg-accent px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Register
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detailReq.registeredMemberIds.map((mid) => (
                    <span key={mid} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                      {members.find((m) => m.id === mid)?.alias ?? mid}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Comments */}
            <div>
              <h3 className="mb-2 font-semibold text-ink">Notes &amp; Updates</h3>
              <div className="mb-2 space-y-2">
                {detailReq.comments.length === 0 ? (
                  <p className="text-ink-muted">No comments yet.</p>
                ) : (
                  detailReq.comments.map((c) => (
                    <div key={c.id} className="rounded-lg bg-surface-muted/60 px-3 py-2">
                      <div className="flex justify-between text-[10px] text-ink-muted">
                        <strong className="text-ink">{c.author}</strong>
                        <span>{formatDateTimeSafe(c.timestamp)}</span>
                      </div>
                      <p className="mt-0.5 text-ink">{c.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!commentText.trim()) return
                  addRequestComment(detailReq.id, commentText)
                  setCommentText('')
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add an internal note or update…"
                  className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Send className="h-3 w-3" /> Post
                </button>
              </form>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
