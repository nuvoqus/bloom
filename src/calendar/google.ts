// Google Calendar, straight from the browser. Bloom marks its own events with a private field that only it reads.
import type { EventRow } from '../core/types.ts'
import { addDays, fromYmd } from '../core/dates.ts'
import { at, endOf, plainOf, spot, textOf, webLink } from './when.ts'
import { CalendarError, troubleOf, type Happening, type Master, type Remote } from './types.ts'

const API = 'https://www.googleapis.com/calendar/v3'
type Time = { date?: string; dateTime?: string }
interface GEvent { id: string; status?: string; etag?: string; updated?: string; summary?: string; description?: string; location?: string; htmlLink?: string; eventType?: string; start?: Time; end?: Time; recurrence?: string[]; recurringEventId?: string; originalStartTime?: Time; attendees?: { self?: boolean; responseStatus?: string }[]; extendedProperties?: { private?: Record<string, string> } }
const first = (t: Time | undefined) => (t?.date ? { date: t.date, start: null } : spot(new Date(t?.dateTime ?? 0)))
const last = (t: Time | undefined, from: string) => { if (t?.date) { const d = addDays(t.date, -1); return { date: d < from ? from : d, end: null } } const s = spot(new Date(t?.dateTime ?? 0)); return { date: s.date, end: s.start } }
export const googleBody = (e: EventRow, isNew: boolean) => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, stop = e.start ? endOf(e) : null
  return {
    summary: e.title, description: e.note, status: 'confirmed',
    start: e.start ? { dateTime: `${e.date}T${e.start}:00`, timeZone, date: null } : { date: e.date, dateTime: null, timeZone: null }, end: stop ? { dateTime: `${stop.date}T${stop.time}:00`, timeZone, date: null } : { date: addDays(e.date, 1), dateTime: null, timeZone: null },
    recurrence: e.weekly ? [`RRULE:FREQ=WEEKLY${e.until ? `;UNTIL=${e.start ? at(e.until, '23:59').toISOString().replace(/[-:]|\.\d+/g, '') : e.until.replace(/-/g, '')}` : ''}`] : [],
    ...(e.start && e.leave ? { reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: e.leave }] } } : {}), ...(isNew && { extendedProperties: { private: { bloom: e.id } } }),
  }
}
export function google(token: (stale?: string) => Promise<string>): Remote {
  async function api<T>(path: string, init: { method?: string; body?: object } = {}, retry = true): Promise<T | null> {
    const t = await token(); let r: Response
    try { r = await fetch(API + path, { method: init.method ?? 'GET', headers: { Authorization: `Bearer ${t}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) }) } catch { throw new CalendarError('offline') }
    if (r.status === 401 && retry) { await token(t); return api(path, init, false) }
    if (r.status === 404 || r.status === 410) return null
    if (!r.ok) throw new CalendarError(troubleOf(r.status))
    return r.status === 204 ? null : ((await r.json()) as T)
  }
  const path = (rid: string) => { const [cal, id] = JSON.parse(rid) as [string, string]; return `/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}` }
  const master = (cal: string, g: GEvent, bloomId: string): Master => { const f = first(g.start); return { rid: JSON.stringify([cal, g.id]), bloomId, tag: g.etag ?? g.updated ?? '', changed: Date.parse(g.updated ?? '') || 0, plain: plainOf({ title: g.summary ?? '', note: textOf(g.description ?? ''), first: f, last: last(g.end, f.date), rules: (g.recurrence ?? []).filter((x) => !/^EXDATE/i.test(x)) }) } }
  const look: Remote['look'] = async (rid, bloomId) => { const g = await api<GEvent>(path(rid)); return g && g.status !== 'cancelled' ? master((JSON.parse(rid) as [string])[0], g, bloomId) : null }
  return {
    look,
    async read(from, to) {
      const masters = new Map<string, Master>(), happenings: Happening[] = []
      // The person's own calendars that are switched on in Google. Public ones, such as holidays, are left out.
      const list = (await api<{ items?: { id: string; primary?: boolean; selected?: boolean; accessRole?: string }[] }>('/users/me/calendarList?maxResults=250'))?.items ?? []
      const cals = list.filter((c) => c.primary || (c.selected && (c.accessRole === 'owner' || c.accessRole === 'writer'))).map((c) => (c.primary ? 'primary' : c.id)); if (!cals.includes('primary')) cals.unshift('primary')
      for (const cal of cals) for (let page = ''; ;) {
        const r = await api<{ items?: GEvent[]; nextPageToken?: string }>(`/calendars/${encodeURIComponent(cal)}/events?${new URLSearchParams({ singleEvents: 'true', maxResults: '2500', timeMin: fromYmd(from).toISOString(), timeMax: fromYmd(to).toISOString(), ...(page && { pageToken: page }) })}`)
        for (const g of r?.items ?? []) {
          const own = g.extendedProperties?.private?.bloom ?? null
          if (g.status === 'cancelled' || g.eventType === 'workingLocation' || (!own && g.attendees?.some((a) => a.self && a.responseStatus === 'declined'))) continue
          if (own && !masters.has(own)) { const m = g.recurringEventId ? await look(JSON.stringify([cal, g.recurringEventId]), own) : master(cal, g, own); if (m) masters.set(own, m) }
          const f = first(g.start), l = last(g.end, f.date)
          happenings.push({ key: g.id, bloomId: own, was: g.originalStartTime ? first(g.originalStartTime) : null, title: g.summary ?? '', note: textOf(g.description ?? ''), where: g.location ?? '', ...f, end: l.end, last: l.date, link: webLink(g.htmlLink) })
        }
        if (!r?.nextPageToken) break
        page = r.nextPageToken
      }
      return { masters: [...masters.values()], happenings }
    },
    async put(e, rid) {
      if (rid) { const g = await api<GEvent>(path(rid), { method: 'PATCH', body: googleBody(e, false) }); if (g) return master((JSON.parse(rid) as [string])[0], g, e.id) }
      const g = await api<GEvent>('/calendars/primary/events', { method: 'POST', body: googleBody(e, true) }); if (!g) throw new CalendarError('down')
      return master('primary', g, e.id)
    },
    async remove(rid) { await api(path(rid), { method: 'DELETE' }) },
  }
}
