// The becoming board: a few lines about who the person is growing into, and the small things that already show it. Pure.
import { sayParts } from './under.ts'
import { readingDays, reads } from './books.ts'
import { doneOn } from './habits.ts'
import { linked } from './items.ts'
import { movesOf } from './steps.ts'
import type { FileRow, Item, Snapshot } from './types.ts'

export const linesOf = (items: Item[]) => { const all = items.filter((i) => i.kind === 'become').sort((a, b) => a.createdAt - b.createdAt), on = all.filter((i) => i.state === 'on'); return { on, rest: all.filter((i) => i.state === 'rest') } }
/** The form already says "I’m becoming someone who", so a person who types it again does not read it twice. */
export const onlyWho = (text: string) => text.trim().replace(/^(?:(?:i\s*(?:['’]?m|am)\s+)?(?:becoming\s+)?(?:someone|a person|somebody)\s+(?:who|that)(?:['’]s\b)?|who)\s+/i, '').replace(/\s*\.+$/, '')
export const sayWho = (i: Pick<Item, 'title'>) => `I’m becoming someone who ${i.title}`
export const habitsOf = (i: Item, items: Item[]) => linked(i, items).filter((x) => x.kind === 'habit')
/** The habit that grew out of its ordinary day. Ticking either is the same act. */
export const grownFrom = (i: Item, items: Item[]) => (i.fields.day ? habitsOf(i, items).find((h) => h.title.toLowerCase() === i.fields.day!.toLowerCase()) ?? null : null)
/** The board picture a line was started from. */
export const wishOf = (i: Item, items: Item[]) => linked(i, items).find((x) => x.kind === 'dream') ?? null
export const isImage = (mime: string) => /^image\/(png|jpe?g|gif|webp|avif|heic)$/.test(mime)
/** Its own picture first, then the wish’s. */
export const pictureOf = (i: Item, s: Pick<Snapshot, 'items' | 'files'>): FileRow | null => { const of = (id?: string) => s.files.find((f) => f.itemId === id && isImage(f.mime)); return of(i.id) ?? of(wishOf(i, s.items)?.id) ?? null }

export interface Proof { key: string; date: string; text: string }
/** What already shows it, newest first: its own small act, habits linked to it, and things written down. It only ever grows, and nothing counts the days between. */
export function proofsOf(i: Item, s: Pick<Snapshot, 'items' | 'ticks' | 'tasks'>): Proof[] {
  const habits = habitsOf(i, s.items), grown = grownFrom(i, s.items), out: Proof[] = []
  for (const t of s.ticks) { const h = habits.find((x) => x.id === t.itemId); if (h ? doneOn(h, s.ticks, t.date) : t.itemId === i.id && !(grown && doneOn(grown, s.ticks, t.date))) out.push({ key: t.id, date: t.date, text: h?.title ?? (i.fields.day || i.title) }) }
  for (const h of habits.filter(reads)) for (const [date, titles] of readingDays(s, h)) if (!doneOn(h, s.ticks, date)) out.push({ key: `${h.id}/read/${date}`, date, text: `Read ${titles.join(', ')}` })
  for (const t of s.tasks) if (t.itemId === i.id) for (const m of movesOf(t)) out.push({ key: `${t.id}/${m.date}`, date: m.date, text: m.finished ? t.title : `${sayParts(m.steps)} (${t.title})` })
  return out.sort((a, b) => b.date.localeCompare(a.date))
}
/** One line a day for Today, in turn. */
export const lineFor = (items: Item[], date: string): Item | null => { const { on } = linesOf(items); return on.length ? on[[...date].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % on.length]! : null }
