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
/** One month on, keeping to the wanted day where the month has it (31 Jan, 28 Feb, 31 Mar). */
export const addMonth = (s: string, wantDay = fromYmd(s).getDate()): string => {
  const d = fromYmd(s), y = d.getFullYear(), m = d.getMonth() + 1
  return ymd(new Date(y, m, Math.min(wantDay, new Date(y, m + 1, 0).getDate()), 12))
}
