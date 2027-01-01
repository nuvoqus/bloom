// Local calendar dates only. Never derive a date from a UTC string.
const p2 = (n: number) => String(n).padStart(2, '0')
export const DAY = 86_400_000
export const ymd = (d: Date | number = Date.now()): string => {
  const x = new Date(d)
  return `${String(x.getFullYear()).padStart(4, '0')}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`
}
/** Local noon, so daylight saving changes can never move the date. */
export const fromYmd = (s: string): Date => {
  const [y = 0, m = 1, d = 1] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && ymd(fromYmd(v)) === v
export const isHm = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
export const addDays = (s: string, n: number): string => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
/** Whole calendar days from a to b */
export const daysBetween = (a: string, b: string): number => Math.round((fromYmd(b).getTime() - fromYmd(a).getTime()) / DAY)
/** The next day a repeating thing falls on, always after `after`. The last day of a month stays the last day. */
export function nextRepeat(from: string, every: 'day' | 'week' | 'fortnight' | 'month' | 'quarter' | 'year', after: string): string {
  const step = { day: 1, week: 7, fortnight: 14, month: 0, quarter: 0, year: 0 }[every], months = { month: 1, quarter: 3, year: 12 }[every as 'month'] ?? 0
  if (step) { const n = Math.max(1, Math.floor(daysBetween(from, after) / step) + 1); return addDays(from, n * step) }
  const d = fromYmd(from), day = d.getDate(), last = (y: number, m: number) => new Date(y, m + 1, 0).getDate(), end = day === last(d.getFullYear(), d.getMonth())
  for (let i = 1; ; i++) { const m = d.getMonth() + months * i, most = last(d.getFullYear(), m), x = ymd(new Date(d.getFullYear(), m, end ? most : Math.min(day, most), 12)); if (x > after) return x }
}
/** today, yesterday, or on Tue 29 Dec. */
export const dayWords = (date: string, today: string) => { const n = daysBetween(date, today); return n === 0 ? 'today' : n === 1 ? 'yesterday' : `on ${fromYmd(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(date.slice(0, 4) !== today.slice(0, 4) && n > 300 && { year: 'numeric' }) })}` }
/** One month on, keeping to the wanted day where the month has it (31 Jan, 28 Feb, 31 Mar). */
export const addMonth = (s: string, wantDay = fromYmd(s).getDate()): string => {
  const d = fromYmd(s), y = d.getFullYear(), m = d.getMonth() + 1
  return ymd(new Date(y, m, Math.min(wantDay, new Date(y, m + 1, 0).getDate()), 12))
}
