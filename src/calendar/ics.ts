// Reads and writes the calendar file format that Apple uses. The hard parts (time zones, repeats, moved weeks) are ical.js.
import ICAL from 'ical.js'
import type { EventRow } from '../core/types.ts'
import { addDays } from '../core/dates.ts'
import { endOf, plainOf, spot, webLink } from './when.ts'
import type { Happening, Plain } from './types.ts'

const MARK = 'x-bloom-id'
const zones = (root: ICAL.Component) => { for (const z of root.getAllSubcomponents('vtimezone')) { const tz = new ICAL.Timezone(z); if (!ICAL.TimezoneService.has(tz.tzid)) ICAL.TimezoneService.register(tz) } }
const day = (t: ICAL.Time) => `${String(t.year).padStart(4, '0')}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`
const first = (t: ICAL.Time) => (t.isDate ? { date: day(t), start: null } : spot(t.toJSDate()))
const last = (a: ICAL.Time, b: ICAL.Time) => { if (a.isDate) { const d = addDays(day(b), -1), s = day(a); return { date: d < s ? s : d, end: null } } const s = spot(b.toJSDate()); return { date: s.date, end: s.start } }
const words = (c: ICAL.Component, name: string) => { const v = c.getFirstPropertyValue(name); return v === null || v === undefined ? '' : String(v) }
export interface IcsFile { bloomId: string | null; changed: number; plain: Plain | null; happenings: Happening[] }

/** One file holds one event with all its changed weeks. */
export function readIcs(text: string, from: string, to: string): IcsFile | null {
  let root: ICAL.Component; try { root = new ICAL.Component(ICAL.parse(text) as unknown[]) } catch { return null }
  zones(root)
  const all = root.getAllSubcomponents('vevent').filter((c) => c.getFirstProperty('dtstart')), main = all.find((c) => !c.getFirstProperty('recurrence-id')); if (!all.length) return null
  const head = main ?? all[0]!, bloomId = words(head, MARK) || null, out: Happening[] = []
  const add = (c: ICAL.Component, a: ICAL.Time, b: ICAL.Time, was: ICAL.Time | null) => {
    if (words(c, 'status').toUpperCase() === 'CANCELLED') return
    // Alarms Bloom made for the phone's calendar are not plans, so they do not come back as events.
    if (/@bloom$/.test(words(c, 'uid'))) return
    const f = first(a), l = last(a, b); if (l.date < from || f.date > to) return
    out.push({ key: `${words(c, 'uid')}:${was ? was.toString() : f.date}`, bloomId, was: was && first(was), title: words(c, 'summary'), note: words(c, 'description'), where: words(c, 'location'), ...f, end: l.end, last: l.date, link: webLink(words(c, 'url')) })
  }
  if (!main) for (const c of all) { const e = new ICAL.Event(c); add(c, e.startDate, e.endDate, null) }
  else {
    const e = new ICAL.Event(main, { exceptions: all.filter((c) => c !== main) as never })
    if (!e.isRecurring()) add(main, e.startDate, e.endDate, null)
    else { const it = e.iterator(); for (let n = 0, t = it.next(); t && n < 20_000; n++, t = it.next()) { if (first(t).date > to) break; const o = e.getOccurrenceDetails(t); add(o.item.component, o.startDate, o.endDate, t) } }
  }
  const e = new ICAL.Event(head), f = first(e.startDate), l = last(e.startDate, e.endDate), rules = head.getAllProperties('rrule').map((p) => String(p.getFirstValue())), stamp = head.getFirstPropertyValue('last-modified') ?? head.getFirstPropertyValue('dtstamp')
  return { bloomId, changed: stamp instanceof ICAL.Time ? stamp.toJSDate().getTime() : 0, plain: head.getFirstProperty('rdate') ? null : plainOf({ title: words(head, 'summary'), note: words(head, 'description'), first: f, last: { date: l.date, end: l.end }, rules }), happenings: out }
}

/** Writes Bloom's event. Anything else that was in the file (guests, alarms, a place) stays. Times are "on the clock", as in Bloom, so no time zone is needed. */
export function writeIcs(e: EventRow, had: string | null, now = new Date()): string {
  let root: ICAL.Component | null = null; if (had) try { root = new ICAL.Component(ICAL.parse(had) as unknown[]) } catch { root = null }
  if (!root) { root = new ICAL.Component('vcalendar'); root.updatePropertyWithValue('version', '2.0'); root.updatePropertyWithValue('prodid', '-//Bloom//EN') }
  zones(root)
  let c = root.getAllSubcomponents('vevent').find((x) => !x.getFirstProperty('recurrence-id')); const isNew = !c
  if (!c) { c = new ICAL.Component('vevent'); root.addSubcomponent(c); c.updatePropertyWithValue('uid', `bloom-${e.id}`) }
  const before = readIcs(root.toString(), e.date, e.date)?.plain, stop = e.start ? endOf(e) : { date: addDays(e.date, 1), time: '' }, stamp = ICAL.Time.fromJSDate(now, true)
  const time = (name: string, date: string, hm: string) => { c!.removeAllProperties(name); const p = new ICAL.Property(name); if (hm) p.setValue(ICAL.Time.fromDateTimeString(`${date}T${hm}:00`)); else { p.resetType('date'); p.setValue(ICAL.Time.fromDateString(date)) } c!.addProperty(p) }
  c.updatePropertyWithValue(MARK, e.id); c.updatePropertyWithValue('summary', e.title); c.updatePropertyWithValue('dtstamp', stamp); c.updatePropertyWithValue('last-modified', stamp); c.updatePropertyWithValue('sequence', Number(words(c, 'sequence') || -1) + 1)
  if (e.note) c.updatePropertyWithValue('description', e.note); else c.removeAllProperties('description')
  // Only a real change of time touches the times, so moved weeks keep lining up after a change of name.
  const moved = !before || before.date !== e.date || before.start !== e.start || before.weekly !== e.weekly
  if (moved || (before.end !== e.end) || before.until !== e.until) {
    c.removeAllProperties('duration'); time('dtstart', e.date, e.start ?? ''); time('dtend', stop.date, stop.time); c.removeAllProperties('rrule')
    if (e.weekly) c.addPropertyWithValue('rrule', ICAL.Recur.fromString(`FREQ=WEEKLY${e.until ? `;UNTIL=${e.until.replace(/-/g, '')}${e.start ? 'T235959' : ''}` : ''}`))
    if (moved) { c.removeAllProperties('exdate'); for (const x of root.getAllSubcomponents('vevent')) if (x !== c) root.removeSubcomponent(x) }
  }
  if (e.start && (isNew || e.leave)) {
    c.removeAllSubcomponents('valarm'); const a = new ICAL.Component('valarm'); a.updatePropertyWithValue('action', 'DISPLAY'); a.updatePropertyWithValue('description', e.title); a.updatePropertyWithValue('trigger', ICAL.Duration.fromSeconds(-60 * (e.leave || 30))); c.addSubcomponent(a)
  }
  return root.toString()
}
