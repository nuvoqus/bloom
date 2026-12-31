// Apple's iCloud calendar. Apple does not let web pages talk to it, so each request passes through Bloom's own server (`api/calendar/apple`), which keeps nothing.
import type { EventRow } from '../core/types.ts'
import { fromYmd } from '../core/dates.ts'
import { readIcs, writeIcs } from './ics.ts'
import { CalendarError, troubleOf, type CalendarLink, type Master, type Remote } from './types.ts'

type Account = Pick<NonNullable<CalendarLink['apple']>, 'user' | 'password'>
interface Reply { status: number; etag: string | null; url: string; text: string }
export async function ask(who: Account, method: string, url: string, o: { body?: string; depth?: '0' | '1'; match?: string; fresh?: boolean } = {}): Promise<Reply> {
  let r: Response; try { r = await fetch('/api/calendar/apple', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...who, method, url, ...o }) }) } catch { throw new CalendarError('offline') }
  if (!r.ok) throw new CalendarError(troubleOf(r.status === 401 ? 500 : r.status))
  const x = (await r.json()) as Reply; if (x.status === 401 || x.status === 403) throw new CalendarError('password')
  return x
}
const DAV = 'DAV:', CAL = 'urn:ietf:params:xml:ns:caldav'
const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml')
const under = (el: Element | Document, ns: string, name: string) => el.getElementsByTagNameNS(ns, name)[0]
const good = (r: Reply) => { if (r.status >= 300) throw new CalendarError(troubleOf(r.status)); return r }
const find = async (who: Account, url: string, ns: string, name: string) => {
  const r = good(await ask(who, 'PROPFIND', url, { depth: '0', body: `<d:propfind xmlns:d="DAV:" xmlns:c="${CAL}"><d:prop><${ns === DAV ? 'd' : 'c'}:${name}/></d:prop></d:propfind>` })), href = under(xml(r.text), ns, name) && under(under(xml(r.text), ns, name)!, DAV, 'href')?.textContent
  if (!href) throw new CalendarError('down'); return new URL(href, r.url).href
}
/** Checks the password and finds the person's calendars. */
export async function meet(user: string, password: string): Promise<NonNullable<CalendarLink['apple']>> {
  const who = { user: user.trim(), password: password.trim() }, home = await find(who, await find(who, 'https://caldav.icloud.com/', DAV, 'current-user-principal'), CAL, 'calendar-home-set')
  const r = good(await ask(who, 'PROPFIND', home, { depth: '1', body: `<d:propfind xmlns:d="DAV:" xmlns:c="${CAL}"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/><c:supported-calendar-component-set/></d:prop></d:propfind>` }))
  const list = [...xml(r.text).getElementsByTagNameNS(DAV, 'response')].flatMap((x) => {
    const comps = [...x.getElementsByTagNameNS(CAL, 'comp')].map((c) => c.getAttribute('name')), rights = under(x, DAV, 'current-user-privilege-set')
    if (!under(x, CAL, 'calendar') || (comps.length && !comps.includes('VEVENT'))) return []
    return [{ url: new URL(under(x, DAV, 'href')!.textContent!, r.url).href, name: under(x, DAV, 'displayname')?.textContent ?? '', mine: !rights || ['write', 'all', 'write-content'].some((n) => under(rights, DAV, n)) }]
  })
  const own = list.filter((c) => c.mine), into = own.find((c) => /^(home|personal|calendar)$/i.test(c.name.trim())) ?? own[0]; if (!into) throw new CalendarError('down')
  return { ...who, home, into: into.url, calendars: list.map((c) => c.url) }
}
export function apple(a: NonNullable<CalendarLink['apple']>): Remote {
  const who = { user: a.user, password: a.password }, name = (id: string) => `bloom-${id.replace(/[^A-Za-z0-9_-]/g, '')}.ics`, stamp = (d: string) => `${fromYmd(d).toISOString().slice(0, 10).replace(/-/g, '')}T000000Z`
  const toMaster = (rid: string, tag: string, text: string, bloomId: string): Master | null => { const f = readIcs(text, '9999-01-01', '9999-01-01'); return f && { rid, bloomId, tag, changed: f.changed, plain: f.plain } }
  const get = async (rid: string) => { const r = await ask(who, 'GET', rid); return r.status === 404 || r.status === 410 ? null : good(r) }
  return {
    async look(rid, bloomId) { const r = await get(rid); return r && toMaster(rid, r.etag ?? r.text, r.text, bloomId) },
    async read(from, to) {
      const masters: Master[] = [], happenings = []
      for (const cal of a.calendars) {
        const r = await ask(who, 'REPORT', cal, { depth: '1', body: `<c:calendar-query xmlns:d="DAV:" xmlns:c="${CAL}"><d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(to)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>` })
        if (r.status === 404) continue
        for (const x of xml(good(r).text).getElementsByTagNameNS(DAV, 'response')) {
          const data = under(x, CAL, 'calendar-data')?.textContent, f = data ? readIcs(data, from, to) : null; if (!data || !f) continue
          if (f.bloomId) masters.push({ rid: new URL(under(x, DAV, 'href')!.textContent!, r.url).href, bloomId: f.bloomId, tag: under(x, DAV, 'getetag')?.textContent ?? data, changed: f.changed, plain: f.plain })
          happenings.push(...f.happenings)
        }
      }
      return { masters, happenings }
    },
    async put(e: EventRow, rid) {
      const had = rid ? await get(rid) : null, url = had ? rid! : new URL(name(e.id), a.into).href, text = writeIcs(e, had?.text ?? null)
      // The mark makes sure a change made there in the meantime is not written over; the next look sorts it out.
      const r = await ask(who, 'PUT', url, { body: text, ...(had?.etag ? { match: had.etag } : {}) }); if (r.status === 412) throw new CalendarError('busy')
      good(r); const now = await get(url), m = now && toMaster(url, now.etag ?? now.text, now.text, e.id); if (!m) throw new CalendarError('down')
      return m
    },
    async remove(rid) { const r = await ask(who, 'DELETE', rid); if (r.status !== 404 && r.status !== 410) good(r) },
  }
}
