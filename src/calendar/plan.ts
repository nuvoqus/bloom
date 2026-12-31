// Decides what should follow what between Bloom and another calendar. Pure, so every case can be tested without one.
import { addDays, daysBetween } from '../core/dates.ts'
import type { EventRow } from '../core/types.ts'
import { endOf } from './when.ts'
import type { CalendarLink, Happening, Master, Plain } from './types.ts'

export type Step =
  | { do: 'agree'; id: string; master: Master }       // both sides already say the same
  | { do: 'send'; event: EventRow; rid: string | null }
  | { do: 'take'; id: string; master: Master }        // the other calendar is newer
  | { do: 'ask'; event: EventRow; rid: string }       // not seen this time: is it gone?
  | { do: 'clear'; id: string; rid: string }          // removed here, so remove it there

/** Still ahead, or still repeating. Only these are ever sent, so linking does not fill a calendar with the past. */
export const ahead = (e: Pick<EventRow, 'date' | 'weekly' | 'until'>, today: string) => e.date >= today || (e.weekly && (!e.until || e.until >= today))
export function same(p: Plain, e: Plain): boolean {
  const end = (x: Plain) => (x.start ? endOf(x) : null), a = end(p), b = end(e)
  return p.title === e.title.trim() && p.note === e.note.trim() && p.date === e.date && p.start === e.start && a?.date === b?.date && a?.time === b?.time && p.weekly === e.weekly && (p.weekly ? p.until ?? null : null) === (e.weekly ? e.until ?? null : null)
}

export function plan(events: EventRow[], masters: Master[], link: Pick<CalendarLink, 'known' | 'gone'>, today: string): Step[] {
  const there = new Map<string, Master>(), steps: Step[] = [], here = new Set(events.map((e) => e.id)), gone = new Set(link.gone.filter((id) => !here.has(id)))
  for (const m of masters) { const had = there.get(m.bloomId); if (!had || link.known[m.bloomId]?.rid === m.rid) there.set(m.bloomId, m) }
  for (const e of events) {
    const m = there.get(e.id), k = link.known[e.id]
    if (!m) { if (k) { if (ahead(e, today)) steps.push({ do: 'ask', event: e, rid: k.rid }); else if (k.at !== e.updatedAt) steps.push({ do: 'send', event: e, rid: k.rid }) } else if (ahead(e, today)) steps.push({ do: 'send', event: e, rid: null }); continue }
    steps.push(...settle(e, m, k))
  }
  for (const m of there.values()) {
    if (here.has(m.bloomId)) continue
    if (gone.has(m.bloomId)) steps.push({ do: 'clear', id: m.bloomId, rid: m.rid })
    // Bloom made it, but this device does not have it: another device did, or the browser was emptied. It comes back; nothing is deleted on a guess.
    else if (m.plain && ahead(m.plain, today)) steps.push({ do: 'take', id: m.bloomId, master: m })
  }
  for (const id of gone) { const k = link.known[id]; if (k && !there.has(id)) steps.push({ do: 'clear', id, rid: k.rid }) }
  return steps
}
/** Both sides have it. Whoever changed it last wins. */
export function settle(e: EventRow, m: Master, k: CalendarLink['known'][string] | undefined): Step[] {
  const mine = !k || k.at !== e.updatedAt, theirs = !k || k.tag !== m.tag
  if (!mine && !theirs) return []
  if (m.plain && same(m.plain, e)) return [{ do: 'agree', id: e.id, master: m }]
  if (theirs && (!mine || m.changed > e.updatedAt)) return [m.plain ? { do: 'take', id: e.id, master: m } : { do: 'agree', id: e.id, master: m }]
  return [{ do: 'send', event: e, rid: m.rid }]
}

/** What the screens need besides Bloom's own events. */
export interface Extra { /** Events from the other calendar, one row a day. */ rows: EventRow[]; /** Weeks of Bloom's own repeats that were moved or cancelled there. "all" = its new shape is shown by `rows` instead. */ not: Record<string, string[] | 'all'> }
const MOST = 3000
export function extras(events: EventRow[], masters: Master[], happenings: Happening[], settled: ReadonlySet<string>, from: string, to: string): Extra {
  const own = new Map(events.map((e) => [e.id, e])), by = new Map(masters.map((m) => [m.bloomId, m])), rows: EventRow[] = [], not: Extra['not'] = {}, kept = new Map<string, Set<string>>()
  const row = (h: Happening) => {
    const days = Math.min(60, Math.max(0, daysBetween(h.date, h.last)))
    for (let i = 0; i <= days && rows.length < MOST; i++) { const date = addDays(h.date, i); if (date < from || date > to) continue
      rows.push({ id: `out:${h.key}:${date}`, title: h.title.slice(0, 200) || 'Busy', date, start: i ? null : h.start, end: days ? null : h.end, weekly: false, until: null, courseId: null, note: h.note.slice(0, 600), createdAt: 0, updatedAt: 0, out: { where: h.where.slice(0, 200), link: h.link } }) }
  }
  for (const [id, m] of by) if (!m.plain && own.has(id) && settled.has(id)) not[id] = 'all'
  for (const h of happenings) {
    const e = h.bloomId ? own.get(h.bloomId) : undefined
    if (!e) { if (!h.bloomId || !by.get(h.bloomId)?.plain) row(h); continue }
    if (!settled.has(e.id)) continue
    if (not[e.id] === 'all') { row(h); continue }
    if (!e.weekly) continue
    if (h.was && (h.date !== h.was.date || h.start !== h.was.start || (h.end !== e.end && e.end !== null) || h.title.trim() !== e.title.trim())) row(h)
    else { const s = kept.get(e.id) ?? new Set(); s.add(h.date); kept.set(e.id, s) }
  }
  for (const e of events) if (e.weekly && settled.has(e.id) && by.has(e.id) && not[e.id] !== 'all') {
    const have = kept.get(e.id), off: string[] = []
    for (let d = e.date; d <= to && (!e.until || d <= e.until); d = addDays(d, 7)) if (d >= from && !have?.has(d)) off.push(d)
    if (off.length) not[e.id] = off
  }
  return { rows, not }
}
/** Bloom's own events with the other calendar's beside them, for showing only. */
export function together(events: EventRow[], x: Extra, others: boolean): EventRow[] {
  return [...events.flatMap((e) => { const n = x.not[e.id]; return n === 'all' ? (others ? [] : [e]) : n ? [{ ...e, not: n }] : [e] }), ...(others ? x.rows : [])]
}
