// Outlook, through Microsoft Graph, straight from the browser. Bloom marks its own events with a property that Outlook does not show.
import type { EventRow } from '../core/types.ts'
import { addDays, fromYmd } from '../core/dates.ts'
import { at, endOf, plainOf, spot, webLink } from './when.ts'
import { CalendarError, troubleOf, type Happening, type Master, type Remote } from './types.ts'

const API = 'https://graph.microsoft.com/v1.0', MARK = 'String {6f1c2b7e-52a4-4d0e-9d5b-3c1f7be0a911} Name BloomId'
const EXPAND = `singleValueExtendedProperties($filter=id eq '${MARK}')`
type Time = { dateTime: string; timeZone: string }
interface OEvent { id: string; '@odata.etag'?: string; changeKey?: string; lastModifiedDateTime?: string; subject?: string; body?: { content?: string }; bodyPreview?: string; location?: { displayName?: string }; webLink?: string; isAllDay?: boolean; isCancelled?: boolean; start: Time; end: Time; originalStart?: string; seriesMasterId?: string | null; responseStatus?: { response?: string }; singleValueExtendedProperties?: { id: string; value: string }[]
  recurrence?: { pattern: { type: string; interval: number; daysOfWeek?: string[] }; range: { type: string; endDate?: string; numberOfOccurrences?: number } } | null }
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
/** Times are asked for in UTC. All-day things come as plain dates. */
const utc = (s: string) => new Date(`${s.replace(/(\.\d{3})\d*/, '$1').replace(/Z$/, '')}Z`)
const first = (o: OEvent) => (o.isAllDay ? { date: o.start.dateTime.slice(0, 10), start: null } : spot(utc(o.start.dateTime)))
const last = (o: OEvent) => { if (o.isAllDay) { const a = o.start.dateTime.slice(0, 10), d = addDays(o.end.dateTime.slice(0, 10), -1); return { date: d < a ? a : d, end: null } } const s = spot(utc(o.end.dateTime)); return { date: s.date, end: s.start } }
const rule = (r: NonNullable<OEvent['recurrence']>, date: string) => {
  const p = r.pattern, day = (d: string) => d.slice(0, 2).toUpperCase()
  // Outlook writes the day where the event was made; near midnight that can differ from here, so a single day is taken as this one.
  return `FREQ=${p.type === 'weekly' ? 'WEEKLY' : 'OTHER'};INTERVAL=${p.interval}${(p.daysOfWeek?.length ?? 0) > 1 ? `;BYDAY=${p.daysOfWeek!.map(day).join(',')}` : `;BYDAY=${day(DAYS[fromYmd(date).getDay()]!)}`}${r.range.type === 'endDate' && r.range.endDate ? `;UNTIL=${r.range.endDate.replace(/-/g, '')}` : r.range.type === 'numbered' ? `;COUNT=${r.range.numberOfOccurrences}` : ''}`
}
export const outlookBody = (e: EventRow, isNew: boolean, timeZone: string) => {
  const stop = e.start ? endOf(e) : { date: addDays(e.date, 1), time: '00:00' }
  const clock = (date: string, time: string) => (timeZone === 'UTC' && e.start ? at(date, time).toISOString().slice(0, 19) : `${date}T${time}:00`), begin = clock(e.date, e.start ?? '00:00'), on = begin.slice(0, 10)
  return {
    subject: e.title, body: { contentType: 'text', content: e.note }, isAllDay: !e.start, start: { dateTime: begin, timeZone }, end: { dateTime: clock(stop.date, stop.time), timeZone },
    recurrence: e.weekly ? { pattern: { type: 'weekly', interval: 1, daysOfWeek: [DAYS[fromYmd(on).getDay()]!], firstDayOfWeek: 'monday' }, range: { type: e.until ? 'endDate' : 'noEnd', startDate: on, ...(e.until && { endDate: e.until }), recurrenceTimeZone: timeZone } } : null,
    ...(e.start && e.leave ? { isReminderOn: true, reminderMinutesBeforeStart: e.leave } : {}), ...(isNew && { singleValueExtendedProperties: [{ id: MARK, value: e.id }] }),
  }
}
export function outlook(token: (stale?: string) => Promise<string>): Remote {
  async function api<T>(path: string, init: { method?: string; body?: object } = {}, retry = true): Promise<T | null> {
    const t = await token(); let r: Response
    try { r = await fetch(path.startsWith('https://') ? path : API + path, { method: init.method ?? 'GET', headers: { Authorization: `Bearer ${t}`, Prefer: 'outlook.timezone="UTC", outlook.body-content-type="text", IdType="ImmutableId"', ...(init.body ? { 'Content-Type': 'application/json' } : {}) }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) }) } catch { throw new CalendarError('offline') }
    if (r.status === 401 && retry) { await token(t); return api(path, init, false) }
    if (r.status === 404 || r.status === 410) return null
    if (!r.ok) throw new CalendarError(troubleOf(r.status))
    return r.status === 204 ? null : ((await r.json()) as T)
  }
  async function all(path: string): Promise<OEvent[]> {
    const out: OEvent[] = []
    for (let next: string | undefined = path, n = 0; next && n < 40; n++) { const r: { value?: OEvent[]; '@odata.nextLink'?: string } | null = await api(next); out.push(...(r?.value ?? [])); next = r?.['@odata.nextLink']; if (next && !next.startsWith(`${API}/`)) throw new CalendarError('down') }
    return out
  }
  const master = (o: OEvent, bloomId: string): Master => { const f = first(o); return { rid: o.id, bloomId, tag: o['@odata.etag'] ?? o.changeKey ?? '', changed: Date.parse(o.lastModifiedDateTime ?? '') || 0, plain: plainOf({ title: o.subject ?? '', note: o.body?.content ?? '', first: f, last: last(o), rules: o.recurrence ? [rule(o.recurrence, f.date)] : [] }) } }
  const send = async (e: EventRow, rid: string | null) => {
    const go = (zone: string) => api<OEvent>(rid ? `/me/events/${encodeURIComponent(rid)}` : '/me/events', { method: rid ? 'PATCH' : 'POST', body: outlookBody(e, !rid, zone) })
    // Microsoft documents only some of the world's time zone names, so a refusal is tried once more in UTC.
    try { return await go(Intl.DateTimeFormat().resolvedOptions().timeZone) } catch (x) { if (x instanceof CalendarError && x.code === 'down') return go('UTC'); throw x }
  }
  return {
    async look(rid, bloomId) { const o = await api<OEvent>(`/me/events/${encodeURIComponent(rid)}`); return o && !o.isCancelled ? master(o, bloomId) : null },
    async read(from, to) {
      const masters: Master[] = [], happenings: Happening[] = [], own = new Map<string, string>()
      const q = new URLSearchParams({ $filter: `singleValueExtendedProperties/Any(ep: ep/id eq '${MARK}' and ep/value ne null)`, $expand: EXPAND, $top: '100' })
      for (const o of await all(`/me/events?${q}`)) { const id = o.singleValueExtendedProperties?.find((p) => p.id.toLowerCase() === MARK.toLowerCase())?.value; if (id && !o.isCancelled) { own.set(o.id, id); masters.push(master(o, id)) } }
      const span = { startDateTime: fromYmd(from).toISOString(), endDateTime: fromYmd(to).toISOString(), $top: '250', $select: 'id,subject,bodyPreview,location,webLink,isAllDay,isCancelled,start,end,originalStart,seriesMasterId,responseStatus' }
      const cals = (await api<{ value?: { id: string; canEdit?: boolean; isDefaultCalendar?: boolean }[] }>('/me/calendars?$top=50'))?.value ?? []
      const seen = new Set<string>()
      for (const c of cals.filter((x) => x.isDefaultCalendar || x.canEdit)) for (const o of await all(`/me/calendars/${encodeURIComponent(c.id)}/calendarView?${new URLSearchParams(span)}`)) {
        if (o.isCancelled || o.responseStatus?.response === 'declined' || seen.has(o.id)) continue
        seen.add(o.id); const f = first(o), l = last(o)
        happenings.push({ key: o.id, bloomId: own.get(o.id) ?? (o.seriesMasterId ? own.get(o.seriesMasterId) : undefined) ?? null, was: o.seriesMasterId ? (o.originalStart ? (o.isAllDay ? { date: o.originalStart.slice(0, 10), start: null } : spot(utc(o.originalStart))) : f) : null, title: o.subject ?? '', note: o.bodyPreview ?? '', where: o.location?.displayName ?? '', ...f, end: l.end, last: l.date, link: webLink(o.webLink) })
      }
      return { masters, happenings }
    },
    async put(e, rid) { const o = (rid ? await send(e, rid) : null) ?? (await send(e, null)); if (!o) throw new CalendarError('down'); return master(o, e.id) },
    async remove(rid) { await api(`/me/events/${encodeURIComponent(rid)}`, { method: 'DELETE' }) },
  }
}
