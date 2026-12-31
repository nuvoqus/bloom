import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { google } from '../src/calendar/google.ts'
import { readIcs, writeIcs } from '../src/calendar/ics.ts'
import { runOnce, seen } from '../src/calendar/link.ts'
import { outlook } from '../src/calendar/outlook.ts'
import { together } from '../src/calendar/plan.ts'
import { CalendarError, type Happening, type Master, type Plain, type Remote } from '../src/calendar/types.ts'
import { endOf, plainOf, textOf, weekly } from '../src/calendar/when.ts'
import { POST as passOn } from '../src/app/api/calendar/apple/route.ts'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, daysBetween, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { device, setDevice } from '../src/core/device.ts'
import { happensOn, itemsOn } from '../src/core/study.ts'
import type { EventRow } from '../src/core/types.ts'

const today = ymd(), tomorrow = addDays(today, 1)
const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } })
const ev = (p: Partial<EventRow> = {}): EventRow => ({ id: 'e1', title: 'Dentist', date: tomorrow, start: '14:30', end: '15:00', weekly: false, until: null, courseId: null, note: '', createdAt: 1, updatedAt: 1, ...p })
const book = (p: Partial<act.EventEdit> = {}, now = Date.now()) => act.saveEvent(null, { title: 'Dentist', date: tomorrow, start: '14:30', end: '15:00', weekly: false, until: null, courseId: null, note: '', leave: null, ...p }, now)

/** A calendar in memory that behaves like the real ones: its own names, a new mark on every change. */
function other() {
  const rows = new Map<string, { bloomId: string | null; plain: Plain; changed: number; tag: string; whole?: boolean; off?: string[]; moved?: Record<string, Partial<Happening>> }>(), log: string[] = []; let n = 0
  const m = (rid: string): Master => { const r = rows.get(rid)!; return { rid, bloomId: r.bloomId!, tag: r.tag, changed: r.changed, plain: r.whole === false ? null : r.plain } }
  const remote: Remote = {
    async read(from, to) {
      const happenings: Happening[] = []
      for (const [rid, r] of rows) for (let d = r.plain.date; d <= to && (d === r.plain.date || r.plain.weekly) && (!r.plain.until || d <= r.plain.until); d = addDays(d, 7)) if (d >= from && !r.off?.includes(d)) happenings.push({ key: `${rid}${d}`, bloomId: r.bloomId, was: r.plain.weekly ? { date: d, start: r.plain.start } : null, title: r.plain.title, note: r.plain.note, where: '', date: d, last: d, start: r.plain.start, end: r.plain.start ? endOf({ ...r.plain, date: d }).time : null, link: null, ...r.moved?.[d] })
      return { masters: [...rows].filter(([, r]) => r.bloomId && (r.plain.weekly || r.plain.date >= from)).map(([k]) => m(k)), happenings }
    },
    async look(rid) { return rows.has(rid) ? m(rid) : null },
    async put(e, rid) { const id = rid && rows.has(rid) ? rid : `r${++n}`; log.push(`${rid ? 'change' : 'add'} ${e.title}`); rows.set(id, { ...rows.get(id), bloomId: e.id, plain: { title: e.title, note: e.note, date: e.date, start: e.start, end: e.end, weekly: e.weekly, until: e.until }, changed: Date.now(), tag: `t${++n}` }); return m(id) },
    async remove(rid) { log.push(`remove ${rows.get(rid)?.plain.title}`); rows.delete(rid) },
  }
  const edit = (id: string, p: Partial<Plain>, more = {}) => { const [k, r] = [...rows].find(([, x]) => x.bloomId === id || x.plain.title === id)!; rows.set(k, { ...r, ...more, plain: { ...r.plain, ...p }, changed: Date.now() + 1000, tag: `t${++n}` }) }
  const add = (p: Partial<Plain>) => rows.set(`o${++n}`, { bloomId: null, plain: { title: 'Lunch', note: '', date: today, start: '12:00', end: '13:00', weekly: false, until: null, ...p }, changed: 1, tag: 'x' })
  return { rows, log, remote, edit, add, sync: () => runOnce('L', remote, today) }
}
const link = () => { box.delete('bloom-calendar'); setDevice({ calendar: { id: 'L', brand: 'google', known: {}, gone: [], others: true, syncedAt: null, trouble: null } }) }
const events = async () => (await load()).events, shown = async (d: string) => itemsOn({ ...(await load()), events: together(await events(), seen(), true) }, d).map((i) => i.title)
beforeEach(async () => { await db.delete(); await db.open(); await init(); link() })
afterEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) }, removeItem: (k: string) => { box.delete(k) } }) })

describe('keeping both sides in step', () => {
  it('sends what is ahead, once, and never the past or a task', async () => {
    const o = other(); await book(); await book({ title: 'Old', date: addDays(today, -3) }); await book({ title: 'Lecture', date: addDays(today, -14), weekly: true }); await act.capture('Buy string')
    await o.sync(); await o.sync(); expect(o.log.sort()).toEqual(['add Dentist', 'add Lecture'])
  })
  it('follows a change on either side, and the later one wins', async () => {
    const o = other(); await book(); await o.sync(); const e = (await events())[0]!
    o.edit(e.id, { start: '16:00', end: '16:30' }); await o.sync(); expect((await events())[0]).toMatchObject({ start: '16:00', end: '16:30', id: e.id })
    await act.saveEvent(e.id, { ...(await events())[0]!, title: 'Dentist, upstairs' }); await o.sync(); expect([...o.rows.values()][0]!.plain).toMatchObject({ title: 'Dentist, upstairs', start: '16:00' })
    await act.saveEvent(e.id, { ...(await events())[0]!, title: 'Here' }, Date.now()); o.edit(e.id, { title: 'There, later' }); await o.sync(); expect((await events())[0]!.title).toBe('There, later'); const n = o.log.length; await o.sync(); expect(o.log).toHaveLength(n)
  })
  it('keeps what only Bloom has when a change comes in', async () => {
    const o = other(); await book({ leave: 20, courseId: 'c1' }); await o.sync(); o.edit((await events())[0]!.id, { title: 'Moved' }); await o.sync(); expect((await events())[0]).toMatchObject({ title: 'Moved', leave: 20, courseId: 'c1' })
  })
  it('removes there what was removed here, unless it was undone', async () => {
    const o = other(); await book(); await o.sync(); const id = (await events())[0]!.id
    await act.removeEvent(id); await getNotice()!.undo!(); await o.sync(); expect(o.rows.size).toBe(1); expect(await events()).toHaveLength(1)
    await act.removeEvent(id); await o.sync(); expect(o.rows.size).toBe(0); expect(await shown(tomorrow)).toEqual([])
  })
  it('removes here what was deleted there, says so, and Undo puts it back in both', async () => {
    const o = other(); await book(); await o.sync(); o.rows.clear(); await o.sync(); expect(await events()).toHaveLength(0); expect(getNotice()?.text).toContain('Dentist'); await getNotice()!.undo!(); await o.sync(); expect(await events()).toHaveLength(1); expect(o.rows.size).toBe(1)
  })
  it('never empties Bloom because a whole calendar vanished', async () => {
    const o = other(); for (let i = 0; i < 8; i++) await book({ title: `Meeting ${i}` }); await o.sync(); o.rows.clear(); await o.sync(); expect(await events()).toHaveLength(8); await o.sync(); expect(o.rows.size).toBe(8)
  })
  it('never deletes there because this browser was emptied: the events come back', async () => {
    const o = other(); await book(); await o.sync(); await db.events.clear(); await o.sync(); expect(o.rows.size).toBe(1); expect((await events())[0]).toMatchObject({ title: 'Dentist', start: '14:30' })
  })
  it('linking again, or restoring a backup, makes no doubles', async () => {
    const o = other(); await book(); await o.sync(); const file = await exportAll(); link(); await o.sync(); expect(o.rows.size).toBe(1)
    await db.delete(); await db.open(); await init(); await importAll(file); link(); await o.sync(); expect(o.rows.size).toBe(1); expect(await events()).toHaveLength(1)
  })
  it('changes nothing when the other side cannot be read', async () => {
    const o = other(); await book(); await o.sync(); o.rows.clear(); await expect(runOnce('L', { ...o.remote, read: async () => { throw new CalendarError('offline') } }, today)).rejects.toThrow(); expect(await events()).toHaveLength(1)
  })
})

describe('showing the other calendar', () => {
  it('puts other events beside Bloom’s own, never in the database or a backup', async () => {
    const o = other(); await book({ date: today, title: 'Mine' }); o.add({}); o.add({ title: 'Yoga', weekly: true, date: addDays(today, -7) }); await o.sync()
    expect((await shown(today)).sort()).toEqual(['Lunch', 'Mine', 'Yoga']); expect(await events()).toHaveLength(1); expect(await exportAll()).not.toMatch(/Lunch|"known"/); expect(together(await events(), seen(), false)).toHaveLength(1)
  })
  it('a week cancelled or moved there is cancelled or moved here', async () => {
    const o = other(); await book({ title: 'Lecture', date: today, weekly: true }); await o.sync(); const id = (await events())[0]!.id, w1 = addDays(today, 7), w2 = addDays(today, 14)
    o.edit(id, {}, { off: [w1], moved: { [w2]: { date: addDays(w2, 1), last: addDays(w2, 1) } } }); await o.sync()
    expect(await shown(today)).toEqual(['Lecture']); expect(await shown(w1)).toEqual([]); expect(await shown(w2)).toEqual([]); expect(await shown(addDays(w2, 1))).toEqual(['Lecture']); expect(await shown(addDays(today, 21))).toEqual(['Lecture']); expect((await events())[0]!.not).toBeUndefined()
  })
  it('a shape Bloom cannot hold is shown as it is there, and not written over', async () => {
    const o = other(); await book({ date: today }); await o.sync(); o.edit((await events())[0]!.id, { title: 'Trip' }, { whole: false }); const n = o.log.length; await o.sync(); await o.sync(); expect(await shown(today)).toEqual(['Trip']); expect(o.log).toHaveLength(n)
  })
})

describe('days, times and repeats', () => {
  it('reads only a plain weekly repeat', () => {
    const mon = '2026-06-08'; expect(weekly('RRULE:FREQ=WEEKLY;BYDAY=MO', mon)).toEqual({ until: null }); expect(weekly('FREQ=WEEKLY;COUNT=3', mon)).toEqual({ until: '2026-06-22' }); expect(weekly('FREQ=WEEKLY;UNTIL=20260622', mon)).toEqual({ until: '2026-06-22' })
    for (const r of ['FREQ=DAILY', 'FREQ=WEEKLY;INTERVAL=2', 'FREQ=WEEKLY;BYDAY=MO,WE', 'FREQ=MONTHLY']) expect(weekly(r, mon)).toBeNull()
  })
  it('an open end survives the trip, even past midnight; a long event does not fit', () => {
    expect(endOf({ date: '2026-06-08', start: '23:45', end: null })).toEqual({ date: '2026-06-09', time: '00:15' }); const x = { title: 'Call', note: '', rules: [], first: { date: '2026-06-08', start: '23:45' } }
    expect(plainOf({ ...x, last: { date: '2026-06-09', end: '00:15' } })).toMatchObject({ start: '23:45', end: null }); expect(plainOf({ ...x, last: { date: '2026-06-10', end: '09:00' } })).toBeNull()
  })
  it('notes lose their web page', () => { expect(textOf('<p>Room&nbsp;4 &amp; bring</p>a<br>b')).toBe('Room 4 & bring\na\nb'); expect(textOf('2 < 3')).toBe('2 < 3') })
})

describe('Apple’s file format', () => {
  const back = (e: EventRow) => readIcs(writeIcs(e, null), today, addDays(today, 60))!
  it('every kind of Bloom event comes back the same', () => {
    for (const p of [{}, { start: null, end: null }, { weekly: true }, { weekly: true, until: addDays(tomorrow, 21) }, { weekly: true, start: null, end: null, until: addDays(tomorrow, 14) }, { note: 'Room 4; bring, "forms"\nand water' }, { title: 'Ünï 🌷, call' }]) {
      const e = ev(p), r = back(e); expect(r).toMatchObject({ bloomId: 'e1', plain: { title: e.title, note: e.note, date: e.date, start: e.start, end: e.end, weekly: e.weekly, until: e.until } })
      expect(r.happenings.map((h) => h.date)).toEqual(Array.from({ length: 61 }, (_, i) => addDays(today, i)).filter((d) => happensOn(e, d)))
    }
  })
  it('changing the name keeps the guests, the alarm and a moved week', () => {
    const one = writeIcs(ev({ weekly: true, leave: 45 }), null), day = addDays(tomorrow, 7).replace(/-/g, '')
    const theirs = one.replace('END:VEVENT', `ATTENDEE:mailto:a@example.com\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:bloom-e1\r\nRECURRENCE-ID:${day}T143000\r\nDTSTART:${day}T160000\r\nDTEND:${day}T163000\r\nSUMMARY:Dentist\r\nEND:VEVENT`)
    expect(readIcs(theirs, today, addDays(today, 20))!.happenings.find((h) => h.start === '16:00')).toMatchObject({ bloomId: 'e1', was: { start: '14:30' } })
    const two = writeIcs(ev({ weekly: true, title: 'New name' }), theirs); expect(two).toMatch(/ATTENDEE/); expect(two).toMatch(/TRIGGER:-PT45M/); expect(two).toMatch(/RECURRENCE-ID/); expect(two.match(/SUMMARY:New name/g)).toHaveLength(1)
    expect(writeIcs(ev({ weekly: true, start: '09:00', end: '10:00' }), theirs)).not.toMatch(/RECURRENCE-ID/)
  })
  it('reads another time zone, a cancelled week and a trip of several days', () => {
    const z = 'BEGIN:VTIMEZONE\r\nTZID:Test/Plus5\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:+0500\r\nTZOFFSETTO:+0500\r\nEND:STANDARD\r\nEND:VTIMEZONE', wrap = (x: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${z}\r\nBEGIN:VEVENT\r\nUID:x\r\n${x}\r\nEND:VEVENT\r\nEND:VCALENDAR`
    const r = readIcs(wrap('DTSTART;TZID=Test/Plus5:20260608T150000\r\nDTEND;TZID=Test/Plus5:20260608T160000\r\nRRULE:FREQ=WEEKLY\r\nEXDATE;TZID=Test/Plus5:20260615T150000'), '2026-06-01', '2026-06-23')!, d = new Date(Date.UTC(2026, 5, 8, 10))
    expect(r.happenings.map((h) => h.date)).toEqual(['2026-06-08', '2026-06-22']); expect(r.happenings[0]!.start).toBe(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
    expect(readIcs(wrap('DTSTART;VALUE=DATE:20260608\r\nDTEND;VALUE=DATE:20260611'), '2026-06-01', '2026-06-30')).toMatchObject({ plain: null, happenings: [{ date: '2026-06-08', last: '2026-06-10' }] }); expect(readIcs('nonsense', today, today)).toBeNull()
  })
  it('the pass-on reaches Apple’s calendar servers only, also after a redirect', async () => {
    const to: string[] = []; let next: string | null = null
    vi.stubGlobal('fetch', async (u: URL) => { to.push(String(u)); return next ? new Response(null, { status: 301, headers: { location: next } }) : new Response('<ok/>', { status: 207 }) })
    const ask = (url: string, more = {}, h = {}) => passOn(new Request('http://x/', { method: 'POST', headers: h, body: JSON.stringify({ user: 'a@b.c', password: 'p', method: 'PROPFIND', url, ...more }) }))
    for (const u of ['https://example.com/', 'http://caldav.icloud.com/', 'https://caldav.icloud.com.evil.com/', 'https://caldav.icloud.com:8443/', 'https://x@caldav.icloud.com/', 'nope']) expect((await ask(u)).status).toBe(400)
    expect((await ask('https://caldav.icloud.com/', { method: 'POST' })).status).toBe(400); expect((await ask('https://caldav.icloud.com/', {}, { 'sec-fetch-site': 'cross-site' })).status).toBe(403); expect(to).toEqual([])
    expect(await (await ask('https://p12-caldav.icloud.com/1/')).json()).toMatchObject({ status: 207, text: '<ok/>' }); next = 'https://example.com/'; expect((await ask('https://caldav.icloud.com/')).status).toBe(502); expect(to).toHaveLength(2)
  })
})

/** Enough of each service to answer Bloom's own words back in that service's format. */
const answer = (f: (method: string, u: URL, body: any) => unknown) => vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { const r = f(i.method ?? 'GET', new URL(u), i.body ? JSON.parse(i.body as string) : null); return typeof r === 'number' ? new Response(null, { status: r }) : Response.json(r) })
describe('Google and Outlook', () => {
  it('Google: every kind of event comes back the same, and others are sorted out', async () => {
    let sent: any; answer((m, u, b) => { if (m === 'POST') { sent = b; return { id: 'g1', etag: 'a', updated: new Date().toISOString(), ...b, start: b.start.date ? { date: b.start.date } : { dateTime: new Date(b.start.dateTime).toISOString() }, end: b.end.date ? { date: b.end.date } : { dateTime: new Date(b.end.dateTime).toISOString() } } }
      if (u.pathname.endsWith('/calendarList')) return { items: [{ id: 'me@x', primary: true }, { id: 'holidays', selected: true, accessRole: 'reader' }] }
      return u.searchParams.get('pageToken') ? { items: [{ id: 'trip', summary: 'Trip', start: { date: today }, end: { date: addDays(today, 3) } }] } : { nextPageToken: 'p', items: [{ id: 'no', summary: 'Declined', start: { date: today }, end: { date: tomorrow }, attendees: [{ self: true, responseStatus: 'declined' }] }, { id: 'mine', etag: 'z', summary: 'Mine', start: { date: today }, end: { date: tomorrow }, extendedProperties: { private: { bloom: 'e9' } } }] } })
    const g = google(async () => 't')
    for (const p of [{}, { end: null }, { start: null, end: null }, { weekly: true, until: addDays(tomorrow, 21) }, { weekly: true, start: null, end: null, until: addDays(tomorrow, 14) }]) { const e = ev(p); expect((await g.put(e, null)).plain).toMatchObject({ title: e.title, date: e.date, start: e.start, weekly: e.weekly, until: e.until }) }
    expect(sent.extendedProperties.private.bloom).toBe('e1'); const s = await g.read(today, addDays(today, 30)); expect(s.masters).toMatchObject([{ bloomId: 'e9' }]); expect(s.happenings.map((h) => [h.title, daysBetween(h.date, h.last)])).toEqual([['Mine', 0], ['Trip', 2]])
  })
  it('Outlook: every kind of event comes back the same, and an unknown time zone is tried in UTC', async () => {
    let refuse = false; const zones: string[] = []
    answer((_, __, b) => { zones.push(b.start.timeZone); if (refuse && b.start.timeZone !== 'UTC') return 400; const t = (x: any) => ({ dateTime: b.isAllDay ? x.dateTime : x.timeZone === 'UTC' ? x.dateTime : new Date(x.dateTime).toISOString().slice(0, 19), timeZone: 'UTC' }); return { id: 'o1', '@odata.etag': 'a', lastModifiedDateTime: new Date().toISOString(), ...b, start: t(b.start), end: t(b.end) } })
    const o = outlook(async () => 't')
    for (const r of [false, true]) { refuse = r; for (const p of [{}, { start: null, end: null }, { weekly: true }, { weekly: true, until: addDays(tomorrow, 21) }]) { const e = ev(p); expect((await o.put(e, null)).plain).toMatchObject({ title: e.title, date: e.date, start: e.start, end: e.end, weekly: e.weekly, until: e.until }) } }
    expect(zones).toContain('UTC')
  })
  it('a refused sign-in asks for a new token once, then says so', async () => { let n = 0; answer(() => 401); await expect(google(async (stale) => { if (stale) n++; return 't' }).read(today, today)).rejects.toMatchObject({ code: 'link' }); expect(n).toBe(1) })
})
it('deleting everything forgets the link and what was seen', async () => { const { deleteAll } = await import('../src/core/backup.ts'); box.set('bloom-calendar', '{"rows":[],"not":{}}'); await deleteAll(); expect(device().calendar).toBeUndefined(); expect(box.has('bloom-calendar')).toBe(false) })
