// What a saved row may hold, for every table added since version 4. A backup is read through these checks, so a broken or hostile file cannot put anything else in the planner.
import { isHm, isYmd } from './dates.ts'
import { firstState, kindById } from './kinds.ts'
import { moduleById } from './modules.ts'
import { CURRENCIES, freshMoney, LIMIT } from './money.ts'
import type { MoneyPrefs } from './types.ts'

type Check = (v: unknown) => unknown // undefined = this row cannot be used
type Shape = Record<string, Check>
export const words = (max: number): Check => (v) => (typeof v === 'string' ? v.slice(0, max) : '')
export const need = (max: number): Check => (v) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined)
export const flag: Check = (v) => v === true
export const maybe = (min: number, max: number): Check => (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null)
export const whole = (min: number, max: number, or = 0): Check => (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or)
/** Money must be exact, so a bad amount drops the row instead of being guessed. */
export const amount: Check = (v) => (Number.isSafeInteger(v) && Math.abs(v as number) <= LIMIT ? v : undefined)
export const one = <T>(of: readonly T[], or: T | undefined): Check => (v) => of.find((x) => x === v) ?? or
export const dayOrNull: Check = (v) => (isYmd(v) ? v : null)
export const dayOnly: Check = (v) => (isYmd(v) ? v : undefined)
export const texts = (n: number, max: number): Check => (v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.slice(0, max)))].slice(0, n) : [])
const times: Check = (v) => (Array.isArray(v) ? [...new Set(v.filter(isHm))].sort().slice(0, 8) : [])
const levels: Check = (v) => Object.fromEntries(Object.entries(typeof v === 'object' && v && !Array.isArray(v) ? v : {}).filter(([k, n]) => k && k.length <= 40 && [1, 2, 3].includes(n as number)).slice(0, 60))
export const idOrNull: Check = (v) => (typeof v === 'string' && v ? v.slice(0, 120) : null)

const cur = one(CURRENCIES, undefined), above: Check = (v) => { const n = amount(v); return typeof n === 'number' && n >= 0 ? n : undefined }, aboveOrNull: Check = (v) => (v === null || v === undefined ? null : above(v))
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const fixes: Check = (v) => (Array.isArray(v) ? v.filter((f): f is Record<string, unknown> => isObj(f) && amount(f.amount) !== undefined && isYmd(f.date)).slice(-20).map((f) => ({ at: whole(0, 9e15)(f.at), amount: f.amount, date: f.date, what: words(200)(f.what) })) : [])
export function readMoney(v: unknown): MoneyPrefs {
  const o = freshMoney(); if (!isObj(v)) return o
  const c = CURRENCIES.find((x) => x === v.currency); if (c) o.currency = c
  const b = above(v.buffer); if (typeof b === 'number') o.buffer = b
  o.horizon = one(['payday', 'week', 'month'] as const, 'payday')(v.horizon) as MoneyPrefs['horizon']; o.hide = v.hide === true; o.dateOn = isYmd(v.dateOn) ? v.dateOn : null
  if (isObj(v.budgets)) o.budgets = Object.fromEntries(Object.entries(v.budgets).filter(([k, n]) => k && k.length <= 40 && !!above(n)).slice(0, 60)) as Record<string, number>
  if (isObj(v.rates)) for (const k of CURRENCIES) { const r = v.rates[k]; if (isObj(r) && typeof r.rate === 'number' && Number.isFinite(r.rate) && r.rate > 0 && r.rate < 1e9 && isYmd(r.on)) o.rates[k] = { rate: r.rate, on: r.on, from: words(80)(r.from) as string } }
  return o
}
const three = one([1, 2, 3, null], null)
export const SHAPES = {
  checkins: { id: dayOnly, energy: three, mood: three, stress: three, focus: three, sleep: maybe(0, 24), weight: maybe(1, 500), food: three, movement: maybe(0, 1440), bleeding: one(['none', 'spotting', 'light', 'medium', 'heavy', null], null), symptoms: levels, note: words(2000) },
  meds: { id: need(120), name: need(120), dose: words(120), times, startedOn: dayOnly, stoppedOn: dayOrNull, note: words(1000) },
  doses: { id: need(200), medId: need(120), date: dayOnly, time: (v: unknown) => (isHm(v) ? v : undefined), takenAt: whole(0, 9e15) },
  results: { id: need(120), date: dayOnly, name: need(120), value: need(60), unit: words(40), range: words(80), source: words(120) },
  questions: { id: need(120), text: need(500), asked: flag, answer: words(2000) },
  accounts: { id: need(120), name: need(80), kind: one(['cash', 'mobile', 'bank', 'savings', 'debt'], undefined), currency: cur, counted: amount, countedOn: dayOnly, countedAt: whole(0, 9e15), closed: flag },
  entries: { id: need(120), accountId: need(120), date: dayOnly, amount, kind: one(['spend', 'income', 'refund', 'transfer', 'correct'], undefined), what: words(200), category: words(40), pending: flag, clearedAt: maybe(0, 9e15), review: flag, gone: flag, pairId: idOrNull, billId: idOrNull, potId: idOrNull, oops: one(['forgotten', 'late', 'double', 'unused', null], null), key: (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 400) : null), fixes },
  bills: { id: need(120), name: need(120), kind: one(['bill', 'subscription', 'income'], undefined), amount: above, currency: cur, accountId: idOrNull, every: one(['once', 'week', 'month', 'quarter', 'year'], undefined), next: dayOrNull, day: whole(1, 31, 1), category: words(40), seenOn: dayOnly, ended: flag },
  pots: { id: need(120), name: need(80), fun: flag, target: aboveOrNull, by: dayOrNull, put: amount, currency: cur, apart: flag, ended: flag },
  wishes: { id: need(120), name: need(120), price: above, currency: cur, why: words(500), mood: three, until: dayOrNull, state: one(['want', 'bought', 'gone'], undefined) },
  items: { id: need(120), kind: (v: unknown) => (typeof v === 'string' && kindById(v) ? v : undefined), page: (v: unknown) => (typeof v === 'string' && moduleById(v)?.kind === 'page' ? v : null), title: words(500), body: words(400_000), date: dayOrNull, state: words(20), fields: (v: unknown) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[0].length <= 20 && e[1] !== '').map(([k, x]) => [k, x.slice(0, 50_000)]).slice(0, 40)), tags: texts(30, 40), links: texts(500, 120), courseId: idOrNull },
  cards: { id: need(120), topic: words(80), front: need(1000), back: need(2000), due: dayOnly, gap: whole(0, 180), seen: whole(0, 1e6), itemId: idOrNull },
  ticks: { id: need(200), itemId: need(120), date: dayOnly, n: maybe(1, 9999) },
  drafts: { id: need(120), itemId: need(120), body: words(400_000), words: whole(0, 1e6) },
} satisfies Record<string, Shape>
export type ShapedTable = keyof typeof SHAPES
export const SHAPED = Object.keys(SHAPES) as ShapedTable[]

/** A clean row, or null when something it cannot do without is missing. */
export function readRow(table: ShapedTable, raw: Record<string, unknown>, now: number): ({ id: string; updatedAt: number } & Record<string, unknown>) | null {
  const out: Record<string, unknown> = {}
  for (const [k, check] of Object.entries(SHAPES[table] as Shape)) { const v = check(raw[k]); if (v === undefined) return null; out[k] = v }
  if (table === 'items') { const k = kindById(out.kind as string)!; out.fields = Object.fromEntries(Object.entries(out.fields as Record<string, string>).filter(([f]) => k.fields.some((x) => x.id === f))); if (!k.states?.some(([s]) => s === out.state)) out.state = firstState(k.id); if (!out.title && !out.body) return null }
  const time = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(now, Math.max(0, v)) : or)
  return { ...out, createdAt: time(raw.createdAt, now), updatedAt: time(raw.updatedAt, 1) } as unknown as { id: string; updatedAt: number }
}
