// Books: a chapter for each day it was read, and what that says about how long a book takes. Pure. Nothing here counts the days without reading.
import { daysBetween } from './dates.ts'
import { doneOn, guess } from './habits.ts'
import { ticked } from './items.ts'
import type { Item, Snapshot, Tick } from './types.ts'

export const CHAPTERS_MAX = 999, COVER_MAX = 48_000
export const FORMS = ['Kindle', 'Paper', 'Audio']
export const GENRES = ['Fiction', 'Non-fiction'] as const
export const genreOf = (i: Pick<Item, 'fields'>) => GENRES.find((g) => g === i.fields.genre) ?? null
export const booksOf = (items: Item[], state?: string) => items.filter((i) => i.kind === 'book' && (!state || i.state === state)).sort((a, b) => b.updatedAt - a.updatedAt)
const number = (v: string | undefined, max: number) => { const n = Math.round(Number(v)); return n >= 1 ? Math.min(max, n) : null }
export const chaptersOf = (i: Pick<Item, 'fields'>) => number(i.fields.chapters, CHAPTERS_MAX)
export const starsOf = (i: Pick<Item, 'fields'>) => number(i.fields.stars, 5)
/** Only a small picture the person added here is ever shown, so a backup cannot make the app fetch something from elsewhere. */
export const coverOf = (i: Pick<Item, 'fields'>) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(i.fields.cover ?? '') ? i.fields.cover! : null)
/** One line for each day, oldest first: the chapter they stopped at. */
export const logOf = (ticks: Tick[], id: string) => ticks.filter((t) => t.itemId === id).map((t) => ({ date: t.date, n: t.n ?? 1 })).sort((a, b) => a.date.localeCompare(b.date))

export interface Facts { /** The chapter they stopped at last, or null. */ at: number | null; of: number | null; /** Days they read it. */ days: number; /** From the first day to the last, both counted. */ span: number | null; from: string | null; to: string | null; /** Reading days still to come at their own pace, or null while it is too early to say. */ left: number | null }
export function factsOf(i: Item, ticks: Tick[]): Facts {
  const log = logOf(ticks, i.id), first = log[0], last = log.at(-1), done = i.state === 'done', of = chaptersOf(i), from = [i.fields.began, first?.date].filter((d): d is string => !!d).sort()[0] ?? null, to = (done && i.fields.ended) || null
  // Measured between the first and the last day, so a book that was already half read when it was added is not taken for a fast one.
  const pace = log.length >= 3 ? (last!.n - first!.n) / (log.length - 1) : 0
  return { at: last?.n ?? null, of, days: log.length, from, to, span: from && to && to >= from ? daysBetween(from, to) + 1 : null, left: !done && of && last && pace > 0 && of > last.n ? Math.ceil((of - last.n) / pace) : null }
}
/** How much of the cover is in colour, 0 to 1. With no number of chapters nobody can say how far along it is, so each chapter lifts it a little and only finishing fills it. */
export function filled(i: Item, ticks: Tick[]): number { const { at, of } = factsOf(i, ticks); return i.state === 'done' ? 1 : !at ? 0 : of ? Math.min(1, at / of) : Math.min(.85, 1 - .93 ** at) }
const MONTH = /^[12]\d{3}-(0[1-9]|1[0-2])$/
/** The month a waiting book is hoped for. One that has gone by is simply this month: a plan is a wish, never a deadline. */
export const planOf = (i: Pick<Item, 'state' | 'fields'>, today: string): string | null => { const p = i.fields.plan ?? '', here = today.slice(0, 7); return i.state !== 'want' || !MONTH.test(p) ? null : p < here ? here : p }
/** Waiting books by month, soonest first. Ones without a month are left out. */
export function planned(items: Item[], today: string): Map<string, Item[]> {
  const all = booksOf(items, 'want').flatMap((i) => { const m = planOf(i, today); return m ? [{ i, m }] : [] }).sort((a, b) => a.m.localeCompare(b.m) || a.i.fields.plan!.localeCompare(b.i.fields.plan!) || a.i.createdAt - b.i.createdAt), out = new Map<string, Item[]>()
  for (const { i, m } of all) out.set(m, [...(out.get(m) ?? []), i]); return out
}
/** This month and the ones after it, to choose from. */
export const monthsFrom = (today: string, n = 18) => Array.from({ length: n }, (_, k) => { const m = Number(today.slice(5, 7)) - 1 + k; return `${Number(today.slice(0, 4)) + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}` })
/** The shelf of one month: what was finished in it and, this month, what is being read. */
export const onShelf = (items: Item[], month: string, now = false) => [...booksOf(items, 'done').filter((i) => i.fields.ended?.startsWith(month)).sort((a, b) => a.fields.ended!.localeCompare(b.fields.ended!)), ...(now ? booksOf(items, 'now').sort((a, b) => a.createdAt - b.createdAt) : [])]
/** What was read on a day, for the lists of things done. */
export function readOn(s: Pick<Snapshot, 'items' | 'ticks'>, date: string): { book: Item; n: number | null; finished: boolean }[] {
  return s.items.filter((i) => i.kind === 'book').flatMap((book) => { const n = s.ticks.find((t) => t.itemId === book.id && t.date === date)?.n ?? null, finished = book.state === 'done' && book.fields.ended === date; return n !== null || finished ? [{ book, n, finished }] : [] })
}
export const sayRead = (r: { book: Item; n: number | null; finished: boolean }) => (r.finished ? `Finished ${r.book.title}` : `${r.book.title}, to chapter ${r.n}`)

// ---- reading is logged once: a chapter also ticks a habit that is plainly about reading books
export const reads = (i: Pick<Item, 'kind' | 'title'>) => i.kind === 'habit' && guess(i.title).emoji === '📖'
type Read = Pick<Snapshot, 'items' | 'ticks'>
export const tickedByBook = (i: Item, s: Read, date: string) => reads(i) && !ticked(s, i.id, date) && readOn(s, date).some((r) => r.n !== null)
export const habitDone = (i: Item, s: Read, date: string) => doneOn(i, s.ticks, date) || (reads(i) && readOn(s, date).some((r) => r.n !== null))
/** Each day with a chapter, once, whatever number of books. */
export function readingDays(s: Read): Map<string, string[]> {
  const out = new Map<string, string[]>(), books = new Map(s.items.filter((i) => i.kind === 'book').map((i) => [i.id, i]))
  for (const t of s.ticks) { const b = books.get(t.itemId); if (b) out.set(t.date, [...(out.get(t.date) ?? []), b.title]) }
  return out
}

// ---- a year in books
export interface BookYear { list: Item[]; months: Item[][]; /** From first page to last, on average. */ span: number | null; /** Days of reading, on average, and the chapters they held. */ days: number | null; chapters: number | null; stars: number | null; author: { name: string; n: number } | null; longest: { book: Item; n: number } | null; forms: { name: string; n: number }[]; /** Finished books of each kind, and the ones nobody has marked. */ genres: { name: string; n: number }[]; unmarked: number }
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
export function yearOf(s: Read, year: string): BookYear {
  const list = booksOf(s.items, 'done').filter((i) => i.fields.ended?.startsWith(`${year}-`)).sort((a, b) => b.fields.ended!.localeCompare(a.fields.ended!)), facts = list.map((i) => factsOf(i, s.ticks))
  const names = new Map<string, { name: string; n: number }>(); for (const i of list) { const name = i.fields.author?.trim(); if (name) { const k = name.toLowerCase(), x = names.get(k) ?? { name, n: 0 }; x.n++; names.set(k, x) } }
  const author = [...names.values()].sort((a, b) => b.n - a.n)[0], long = [...list].sort((a, b) => (chaptersOf(b) ?? 0) - (chaptersOf(a) ?? 0))[0], logged = facts.filter((f) => f.days > 0 && f.of)
  return {
    list, months: Array.from({ length: 12 }, (_, m) => list.filter((i) => Number(i.fields.ended!.slice(5, 7)) === m + 1)),
    span: mean(facts.flatMap((f) => f.span ?? [])), days: mean(logged.map((f) => f.days)), chapters: mean(logged.map((f) => f.of!)), stars: mean(list.flatMap((i) => starsOf(i) ?? [])),
    author: author && author.n > 1 ? author : null, longest: long && chaptersOf(long) && list.length > 1 ? { book: long, n: chaptersOf(long)! } : null,
    forms: FORMS.map((name) => ({ name, n: list.filter((i) => i.fields.form === name).length })).filter((f) => f.n),
    genres: GENRES.map((name) => ({ name, n: list.filter((i) => genreOf(i) === name).length })), unmarked: list.filter((i) => !genreOf(i)).length,
  }
}
export const validGoals = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(typeof v === 'object' && v && !Array.isArray(v) ? v : {}).filter((e): e is [string, number] => /^[12]\d{3}(\/(Fiction|Non-fiction))?$/.test(e[0]) && Number.isInteger(e[1]) && e[1] >= 1 && e[1] <= 999).slice(-120))
