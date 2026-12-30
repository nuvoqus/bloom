// Money rules. Pure. Every amount is a whole number of the currency's smallest unit, so nothing is ever rounded by accident. Bloom never moves money.
import type { Account, Bill, Currency, Entry, MoneyPrefs, Pot, Snapshot, Wish } from './types.ts'
import { addDays, addMonth, daysBetween, fromYmd } from './dates.ts'

/** Digits after the point. Kept here, not read from the browser, because a change there would change what saved numbers mean. */
export const DIGITS: Record<Currency, 0 | 2> = { RWF: 0, UGX: 0, BIF: 0, KES: 2, TZS: 2, USD: 2, EUR: 2, GBP: 2, ZAR: 2, NGN: 2, GHS: 2, ETB: 2, CDF: 2, INR: 2, CAD: 2, AUD: 2, CHF: 2, AED: 2, CNY: 2, JPY: 0 }
export const CURRENCIES = Object.keys(DIGITS) as Currency[]
export const LIMIT = 1e14
export const CATEGORIES = ['Food', 'Home', 'Transport', 'Health', 'Study', 'Phone and internet', 'Family', 'Fun', 'Clothes and beauty', 'Giving', 'Work', 'Debt', 'Other']
export const freshMoney = (): MoneyPrefs => ({ currency: 'RWF', buffer: 0, horizon: 'payday', budgets: {}, rates: {}, hide: false, dateOn: null })

export function show(n: number, c: Currency, sign = false): string {
  const d = DIGITS[c], a = Math.abs(n), base = 10 ** d, whole = String(Math.floor(a / base)).replace(/\B(?=(\d{3})+$)/g, ','), cents = d && a % base ? `.${String(a % base).padStart(d, '0')}` : ''
  return `${n < 0 ? '−' : sign && n > 0 ? '+' : ''}${whole}${cents} ${c}`
}
/** For a text box: digits only, with a point where the currency has one. */
export const plain = (n: number, c: Currency) => show(n, c).replace(/[^\d.−]/g, '').replace('−', '-')
/** Reads what a person or a bank wrote: 12,500 or 12.500,00 or (300). null when it cannot be read exactly. */
export function read(text: string, c: Currency): number | null {
  let t = text.replace(/[\s\u00a0\u202f']/g, '').replace(/[−–]/g, '-').replace(/^[A-Za-z$€£₹.]*(?=[-+(\d])|[A-Za-z$€£₹]+$/g, ''), sign = 1
  if (/^\(.*\)$/.test(t)) { sign = -1; t = t.slice(1, -1) }
  if (/^[-+]/.test(t)) { if (t[0] === '-') sign = -sign; t = t.slice(1) } else if (/-$/.test(t)) { sign = -sign; t = t.slice(0, -1) }
  t = t.replace(/^[A-Za-z$€£₹]+/, '')
  if (!/^\d[\d.,]*$/.test(t)) return null
  const point = t.lastIndexOf('.'), comma = t.lastIndexOf(','), last = Math.max(point, comma), mark = t[last]
  let whole = t, cents = ''
  // Both marks: the last one is the decimal. One mark: a decimal only when it stands once with one or two digits after it.
  if (last >= 0 && ((point >= 0 && comma >= 0) || (t.indexOf(mark!) === last && t.length - last - 1 <= 2))) { whole = t.slice(0, last); cents = t.slice(last + 1) }
  if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole) && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(whole)) return null
  if (/^0[.,]/.test(whole)) return null
  whole = whole.replace(/[.,]/g, ''); const d = DIGITS[c]
  if (/[1-9]/.test(cents.slice(d))) return null
  const n = Number(whole + cents.slice(0, d).padEnd(d, '0'))
  return Number.isSafeInteger(n) && n <= LIMIT ? (n === 0 ? 0 : sign * n) : null
}

export const SPENDABLE = ['cash', 'mobile', 'bank'] as const
const spendable = (a: Account) => !a.closed && (SPENDABLE as readonly string[]).includes(a.kind)
/** Entries that count: not taken out, not waiting for a check. */
export const real = (e: Entry) => !e.gone && !e.review
/** Did this happen after the person last said what was in the account? Anything older was already in that number, even when it is written down late or changed. */
const since = (e: Entry, a: Account) => (e.clearedAt !== null ? e.clearedAt > a.countedAt : e.date > a.countedOn || (e.date === a.countedOn && e.createdAt > a.countedAt))
/** What the account holds: the last amount the person gave, and every cleared entry since, up to today. */
export const balance = (a: Account, entries: Entry[], today: string) => entries.reduce((n, e) => (e.accountId === a.id && e.kind !== 'correct' && real(e) && !e.pending && e.date <= today && since(e, a) ? n + e.amount : n), a.counted)
/** In a pot: what was put in, less what was spent from it. */
export const held = (p: Pot, entries: Entry[]) => entries.reduce((n, e) => (e.potId === p.id && real(e) ? n + e.amount : n), p.put)

export const nextDate = (b: Pick<Bill, 'every' | 'day'>, from: string): string | null => {
  if (b.every === 'once') return null
  if (b.every === 'week') return addDays(from, 7)
  let d = from; for (let i = 0; i < { month: 1, quarter: 3, year: 12 }[b.every]; i++) d = addMonth(d, b.day); return d
}
/** Every time a bill falls due up to a day, missed ones included. */
export function dates(b: Bill, end: string): string[] {
  const out: string[] = []; let d: string | null = b.ended ? null : b.next
  while (d && d <= end && out.length < 400) { out.push(d); d = nextDate(b, d) }
  return out
}
export const payday = (s: Snapshot, today: string): string | null => s.bills.filter((b) => b.kind === 'income' && !b.ended && b.next && b.next > today).map((b) => b.next!).sort()[0] ?? null
export function horizonEnd(s: Snapshot, today: string): string {
  const h = s.prefs.money.horizon
  if (h === 'week') return addDays(today, 6)
  const p = h === 'payday' ? payday(s, today) : null
  return p ? addDays(p, -1) : addDays(today, 29)
}
/** An amount in the main currency, using only a rate the person entered. */
export function inMain(n: number, c: Currency, m: MoneyPrefs): number | null {
  if (c === m.currency) return n
  const r = m.rates[c]; if (!r) return null
  return Math.round((n / 10 ** DIGITS[c]) * r.rate * 10 ** DIGITS[m.currency])
}

export const STALE = 14
export interface Safe { amount: number; until: string; have: number; bills: number; pending: number; pots: number; buffer: number; sure: boolean; doubts: string[]; billsList: { bill: Bill; date: string }[] }
/** Cleared money in cash, mobile money and bank accounts, less bills before the end day, payments on their way, pots and the cushion. null until there is an account. */
export function safe(s: Snapshot, today: string): Safe | null {
  const m = s.prefs.money, mine = s.accounts.filter((a) => spendable(a) && a.currency === m.currency); if (!mine.length) return null
  const ids = new Set(mine.map((a) => a.id)), until = horizonEnd(s, today), doubts: string[] = []
  const have = mine.reduce((n, a) => n + balance(a, s.entries, today), 0)
  // A transfer on its way between two of these accounts changes nothing, so it is left out.
  const pairs = new Map<string, number>(); for (const e of s.entries) if (e.pairId && ids.has(e.accountId) && real(e)) pairs.set(e.pairId, (pairs.get(e.pairId) ?? 0) + 1)
  const pending = -s.entries.filter((e) => ids.has(e.accountId) && real(e) && e.pending && e.amount < 0 && e.date <= until && !(e.pairId && pairs.get(e.pairId) === 2)).reduce((n, e) => n + e.amount, 0)
  const billsList = s.bills.filter((b) => b.kind !== 'income').flatMap((bill) => dates(bill, until).map((date) => ({ bill, date }))).sort((a, b) => a.date.localeCompare(b.date))
  let bills = 0; const odd = new Set<string>(), free = new Set<string>()
  for (const { bill } of billsList) { const n = inMain(bill.amount, bill.currency, m); if (n === null) odd.add(bill.name); else bills += n; if (!bill.amount) free.add(bill.name) }
  const pots = s.pots.filter((p) => !p.ended && !p.apart && p.currency === m.currency).reduce((n, p) => n + Math.max(0, held(p, s.entries)), 0)
  const old = mine.filter((a) => daysBetween(a.countedOn, today) > STALE)
  if (old.length) doubts.push(`${old.map((a) => a.name).join(', ')} not checked for over two weeks`)
  const wait = s.entries.filter((e) => e.review && !e.gone).length; if (wait) doubts.push(wait === 1 ? '1 bank line waiting to be checked' : `${wait} bank lines waiting to be checked`)
  if (odd.size) doubts.push(`no exchange rate for ${[...odd].join(', ')}`)
  if (free.size) doubts.push(`${[...free].join(', ')} has no fixed amount`)
  return { amount: have - bills - pending - pots - m.buffer, until, have, bills, pending, pots, buffer: m.buffer, sure: doubts.length === 0, doubts, billsList }
}

/** Counted as spending: money out that is not a transfer or a balance correction, less refunds. Times of day and moods are never looked at. */
const spends = (e: Entry) => real(e) && !e.pairId && (e.kind === 'spend' || e.kind === 'refund')
export function spent(s: Snapshot, from: string, to: string): Record<string, number> {
  const cur = new Map(s.accounts.map((a) => [a.id, a.currency])), out: Record<string, number> = {}
  for (const e of s.entries) if (spends(e) && e.date >= from && e.date <= to) { const n = inMain(-e.amount, cur.get(e.accountId) ?? s.prefs.money.currency, s.prefs.money); if (n !== null) out[e.category || 'Other'] = (out[e.category || 'Other'] ?? 0) + n }
  return out
}
export const monthStart = (d: string) => `${d.slice(0, 8)}01`
const back = (d: string, n: number) => { const x = fromYmd(monthStart(d)); x.setMonth(x.getMonth() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01` }
/** This month so far beside the same number of days in the person's own last three months. Months with hardly any entries are left out. null = not enough yet. */
export function usual(s: Snapshot, today: string): { months: number; now: Record<string, number>; before: Record<string, number> } | null {
  const day = Number(today.slice(8)), months: Record<string, number>[] = []
  for (let i = 1; i <= 3; i++) {
    const from = back(today, i), last = addDays(back(today, i - 1), -1), to = addDays(from, day - 1) < last ? addDays(from, day - 1) : last
    if (s.entries.filter((e) => spends(e) && e.date >= from && e.date <= last).length >= 8) months.push(spent(s, from, to))
  }
  if (months.length < 2) return null
  const keys = new Set(months.flatMap(Object.keys)), before: Record<string, number> = {}; for (const k of keys) before[k] = Math.round(months.reduce((n, m) => n + (m[k] ?? 0), 0) / months.length)
  return { months: months.length, now: spent(s, monthStart(today), today), before }
}

/** How to share out money that came in. Bills until the next payday are already kept back by safe(), so this only looks at what is left. A proposal, never a rule. */
export function propose(s: Snapshot, today: string): { pot: Pot; amount: number }[] {
  const r = safe(s, today); if (!r || r.amount <= 0) return []
  let left = r.amount; const out: { pot: Pot; amount: number }[] = []
  for (const pot of s.pots.filter((p) => !p.ended && p.currency === s.prefs.money.currency && p.target).sort((a, b) => (a.by ?? '9').localeCompare(b.by ?? '9') || a.createdAt - b.createdAt)) {
    const need = pot.target! - held(pot, s.entries); if (need <= 0) continue
    const months = pot.by && pot.by > today ? Math.max(1, Math.ceil(daysBetween(today, pot.by) / 30)) : pot.by || pot.fun ? 1 : 6
    // Never more than half of what is left, so there is always something to live on.
    const amount = Math.min(need, Math.ceil(need / months), Math.floor(left / 2)); if (amount > 0) { out.push({ pot, amount }); left -= amount }
  }
  return out
}

/** What a wish means beside the allowance and the nearest savings goal. */
export function weigh(w: Pick<Wish, 'price' | 'currency'>, s: Snapshot, today: string): { price: number | null; left: number | null; fun: { name: string; left: number } | null; goal: { name: string; share: number } | null } {
  const m = s.prefs.money, price = inMain(w.price, w.currency, m), r = safe(s, today), pots = s.pots.filter((p) => !p.ended && p.currency === m.currency), fun = pots.find((p) => p.fun && held(p, s.entries) > 0)
  const goal = pots.filter((p) => !p.fun && p.target && held(p, s.entries) < p.target).sort((a, b) => (a.by ?? '9').localeCompare(b.by ?? '9'))[0]
  return { price, left: price === null || !r ? null : r.amount - price, fun: fun && price !== null ? { name: fun.name, left: held(fun, s.entries) - price } : null, goal: goal && price ? { name: goal.name, share: Math.round((price / goal.target!) * 100) } : null }
}
/** Costs the person marked themselves, in the last twelve months. */
export const AVOID = { forgotten: 'A forgotten subscription', late: 'A late fee', double: 'Something I already had', unused: 'Something I didn’t use' } as const
export const TIPS: Record<keyof typeof AVOID, string> = { forgotten: 'Add the subscriptions you keep below, so they show up before they renew.', late: 'Add the bill below. It then shows on Today before it is due.', double: 'A photo of the cupboard or wardrobe before shopping can save a second one.', unused: 'Next time, try putting it on the wishlist for a few days first.' }
export function avoidable(s: Snapshot, today: string): { kind: keyof typeof AVOID; count: number; total: number }[] {
  const cur = new Map(s.accounts.map((a) => [a.id, a.currency]))
  return (Object.keys(AVOID) as (keyof typeof AVOID)[]).map((kind) => { const l = s.entries.filter((e) => e.oops === kind && real(e) && daysBetween(e.date, today) <= 365); return { kind, count: l.length, total: l.reduce((n, e) => n + (inMain(-e.amount, cur.get(e.accountId)!, s.prefs.money) ?? 0), 0) } }).filter((x) => x.count)
}
export const billsDue = (s: Snapshot, today: string, days: number) => s.bills.filter((b) => !b.ended && b.next && b.next <= addDays(today, days)).sort((a, b) => a.next!.localeCompare(b.next!))
/** Subscriptions nobody has looked at for three months. */
export const toReview = (s: Snapshot, today: string) => s.bills.filter((b) => b.kind === 'subscription' && !b.ended && daysBetween(b.seenOn, today) >= 90)
