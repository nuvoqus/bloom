// Days and times shared by the three calendars. Bloom keeps the time on the clock, so everything is turned into this device's own time.
import { addDays, daysBetween, fromYmd, isYmd, ymd } from '../core/dates.ts'
import type { EventRow } from '../core/types.ts'

const p2 = (n: number) => String(n).padStart(2, '0')
export const hm = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`
export const spot = (d: Date) => ({ date: ymd(d), start: hm(d) })
export const at = (date: string, time: string) => { const d = fromYmd(date), [h, m] = time.split(':').map(Number); d.setHours(h!, m!, 0, 0); return d }
/** Bloom allows an open end; the others do not, so it is sent as half an hour. */
export const HALF = 30
export function endOf(e: Pick<EventRow, 'date' | 'start' | 'end'>): { date: string; time: string } {
  if (e.end) return { date: e.date, time: e.end }
  const [h, m] = e.start!.split(':').map(Number), n = h! * 60 + m! + HALF
  return { date: n >= 1440 ? addDays(e.date, 1) : e.date, time: `${p2(Math.floor((n % 1440) / 60))}:${p2(n % 60)}` }
}
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
/** Reads a repeat rule. null = not the plain "every week" that Bloom has. */
export function weekly(rule: string, date: string): { until: string | null } | null {
  const r = Object.fromEntries(rule.replace(/^RRULE:/i, '').toUpperCase().split(';').map((x) => x.split('=') as [string, string]))
  if (r.FREQ !== 'WEEKLY' || (r.INTERVAL && r.INTERVAL !== '1') || (r.BYDAY && r.BYDAY !== DAYS[fromYmd(date).getDay()]) || Object.keys(r).some((k) => !['FREQ', 'INTERVAL', 'BYDAY', 'UNTIL', 'COUNT', 'WKST'].includes(k))) return null
  if (r.COUNT) { const n = Number(r.COUNT); return n >= 1 ? { until: addDays(date, 7 * (n - 1)) } : null }
  if (!r.UNTIL) return { until: null }
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(r.UNTIL); if (!m) return null
  const day = m[7] ? ymd(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!)) : `${m[1]}-${m[2]}-${m[3]}`
  return isYmd(day) ? { until: day } : null
}
/** How Bloom's own event reads after a trip through another calendar. null = it no longer fits. */
export function plainOf(x: { title: string; note: string; first: { date: string; start: string | null }; last: { date: string; end: string | null }; rules: string[] }): import('./types.ts').Plain | null {
  const { date, start } = x.first, over = daysBetween(date, x.last.date), rep = x.rules.length ? (x.rules.length === 1 ? weekly(x.rules[0]!, date) : null) : { until: null }
  if (!rep || over < 0) return null
  let end = x.last.end
  // Half an hour that runs past midnight can only be an open end that Bloom sent.
  if (over > 0) { if (start && end && over === 1 && at(x.last.date, end).getTime() - at(date, start).getTime() === HALF * 60_000) end = null; else return null }
  return { title: x.title.trim().slice(0, 200) || 'Busy', note: x.note.trim().slice(0, 2000), date, start, end: start && end !== start ? end : null, weekly: x.rules.length > 0, until: x.rules.length ? rep.until : null }
}
/** Notes come back as a web page from some calendars. */
export const textOf = (s: string) => (/<[a-z/][^>]*>/i.test(s) ? s.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/&amp;/g, '&') : s).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
/** Only web links are ever shown. */
export const webLink = (s: unknown) => (typeof s === 'string' && /^https:\/\//.test(s) ? s : null)
