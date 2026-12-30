// Reads a bank or mobile money file on the device. Nothing is uploaded, and nothing counts until the person has checked it.
import type { Currency, Entry } from './types.ts'
import { daysBetween, isYmd } from './dates.ts'
import { read } from './money.ts'

export const FILE_ROWS = 5000
export function parse(text: string): string[][] {
  const t = text.replace(/^\ufeff/, ''), first = t.slice(0, 5000).split(/\r?\n/).slice(0, 12), sep = [',', ';', '\t', '|'].map((c) => [c, Math.max(...first.map((l) => l.split(c).length))] as const).sort((a, b) => b[1] - a[1])[0]![0]
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < t.length && rows.length <= FILE_ROWS + 50; i++) {
    const c = t[i]!
    if (quoted) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += c }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = '' } else if (c === sep) { row.push(cell.trim()); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = '' } else cell += c
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row)
  return rows
}
export type Order = 'dmy' | 'mdy'
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], p2 = (n: number) => String(n).padStart(2, '0')
export function readDate(v: string, order: Order): string | null {
  const t = v.trim(), out = (y: number, m: number, d: number) => { const s = `${y < 100 ? 2000 + y : y}-${p2(m)}-${p2(d)}`; return isYmd(s) ? s : null }
  let m = /^(\d{4})[-/.]?(\d\d)[-/.]?(\d\d)(?!\d)/.exec(t); if (m) return out(+m[1]!, +m[2]!, +m[3]!)
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d\d)(?!\d)/.exec(t); if (m) return order === 'dmy' ? out(+m[3]!, +m[2]!, +m[1]!) : out(+m[3]!, +m[1]!, +m[2]!)
  m = /^(\d{1,2})[-/. ]?([A-Za-z]{3})[a-z]*[-/., ]*(\d{4}|\d\d)(?!\d)/.exec(t); if (m) return out(+m[3]!, MONTHS.indexOf(m[2]!.toLowerCase()) + 1, +m[1]!)
  m = /^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})/.exec(t); return m ? out(+m[3]!, MONTHS.indexOf(m[1]!.toLowerCase()) + 1, +m[2]!) : null
}
/** Which column holds what. -1 = not in this file. */
export interface Columns { head: number; date: number; what: number; amount: number; out: number; in: number; ref: number; order: Order; sure: boolean }
export function guess(rows: string[][]): Columns {
  const find = (r: string[], re: RegExp, not?: RegExp) => r.findIndex((c) => re.test(c) && !not?.test(c))
  const head = Math.max(0, rows.slice(0, 25).findIndex((r) => find(r, /date|time/i) >= 0 && find(r, /amount|debit|credit|withdraw|deposit|paid|money (in|out)|montant/i) >= 0)), h = rows[head] ?? []
  const date = find(h, /date/i, /value/i) >= 0 ? find(h, /date/i, /value/i) : find(h, /date|time/i), out = find(h, /debit|withdraw|paid out|money out|^out$/i), into = find(h, /credit|deposit|paid in|money in|^in$/i, /card/i), amount = out >= 0 && into >= 0 ? -1 : find(h, /amount|montant|value$/i, /date|balance/i)
  const col = rows.slice(head + 1, head + 400).map((r) => /^(\d{1,2})[-/. ](\d{1,2})[-/. ]\d{2,4}/.exec(r[date] ?? '')).filter((m) => m !== null)
  const mdy = col.some((m) => +m[2]! > 12) && !col.some((m) => +m[1]! > 12)
  return { head, date, what: find(h, /descri|narrat|detail|particular|payee|memo|merchant|to\/from|name/i), amount, out: amount >= 0 ? -1 : out, in: amount >= 0 ? -1 : into, ref: find(h, /ref|transaction id|trans.*id|^id$|receipt/i), order: mdy ? 'mdy' : 'dmy', sure: mdy || col.length === 0 || col.some((m) => +m[1]! > 12) }
}
export interface Line { date: string; what: string; amount: number; key: string }
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 120)
/** The lines Bloom could read exactly, and how many it could not. The key makes the same line recognisable in a later file. */
export function lines(rows: string[][], c: Columns, cur: Currency): { lines: Line[]; bad: number } {
  const out: Line[] = [], seen = new Map<string, number>(); let bad = 0
  for (const r of rows.slice(c.head + 1, c.head + 1 + FILE_ROWS)) {
    const date = readDate(r[c.date] ?? '', c.order), what = (r[c.what] ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), get = (i: number) => (i >= 0 && r[i]?.trim() ? read(r[i]!, cur) : 0)
    let n: number | null
    if (c.amount >= 0) n = r[c.amount]?.trim() ? read(r[c.amount]!, cur) : null
    else { const o = get(c.out), i = get(c.in); n = o === null || i === null ? null : Math.abs(i) - Math.abs(o) }
    if (!date || !n) { bad++; continue }
    const ref = c.ref >= 0 ? norm(r[c.ref] ?? '') : '', base = ref ? `r|${ref}|${n}` : `${date}|${n}|${norm(what)}`, k = (seen.get(base) ?? 0) + 1; seen.set(base, k)
    out.push({ date, what, amount: n, key: `${base}|${k}` })
  }
  return { lines: out, bad }
}
/** An entry the person typed that looks like this bank line: same account and amount, within three days. */
export const twin = (e: Pick<Entry, 'id' | 'accountId' | 'amount' | 'date'>, all: Entry[]) => all.find((x) => x.id !== e.id && !x.gone && !x.review && !x.key && x.accountId === e.accountId && x.amount === e.amount && Math.abs(daysBetween(x.date, e.date)) <= 3)
/** The category used last time for the same words. */
export const categoryFor = (what: string, all: Entry[]) => all.filter((e) => e.category && !e.review && norm(e.what) === norm(what)).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.category ?? ''

/** A cell that a spreadsheet will not run as a formula. */
const cell = (v: string | number) => { const t = String(v), safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe }
export const toCsv = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n')
