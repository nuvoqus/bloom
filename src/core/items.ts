// Reading the life spaces. Pure.
import { kindById } from './kinds.ts'
import type { Card, Item, Session, Snapshot, Task } from './types.ts'
import { addDays, daysBetween, fromYmd } from './dates.ts'
import { tookMinutes } from './honest.ts'

/** The space an item lives in. */
export const pageOf = (i: Pick<Item, 'kind' | 'page'>) => i.page ?? kindById(i.kind)!.page
export const cleanTags = (t: string[]) => [...new Set(t.map((x) => x.replace(/^#/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 30)
export const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length
export const over = (i: Item) => !!kindById(i.kind)?.over?.includes(i.state)
/** This year's or next year's birthday on or after a day. 29 February is kept on the 28th in other years. */
export function birthdayFrom(date: string, today: string): string {
  const on = (y: number) => { const s = `${y}-${date.slice(5)}`; return date.slice(5) === '02-29' && fromYmd(s).getMonth() !== 1 ? `${y}-02-28` : s }, y = Number(today.slice(0, 4)); return on(y) >= today ? on(y) : on(y + 1)
}
/** Comes back every year: birthdays, and events that say so. */
export const yearly = (i: Item) => i.kind === 'moment' ? i.fields.every === 'year' : kindById(i.kind)?.date?.when === 'birthday'
/** The day an item asks for attention on or after today, or its passed deadline. null = it never does. */
export function calls(i: Item, today: string): string | null {
  const w = kindById(i.kind)?.date?.when; if (!i.date || !w || w === 'plain' || over(i)) return null
  // A first wedding day next year is not already an anniversary this year.
  if (w === 'moment') return yearly(i) ? birthdayFrom(i.date, i.date > today ? i.date : today) : i.date >= today ? i.date : null
  return w === 'birthday' ? birthdayFrom(i.date, today) : i.date
}
const LEAD = { by: 7, day: 1, expires: 30, birthday: 3, moment: 7 } as const
/** Items Today must show: deadlines a week ahead or passed, meetings today or tomorrow, papers running out within a month, birthdays within three days, other events of people within a week. */
export const itemsSoon = (items: Item[], today: string) => items.flatMap((item) => {
  const d = calls(item, today), w = kindById(item.kind)?.date?.when; if (!d || !w || w === 'plain') return []
  const n = daysBetween(today, d); if (n > LEAD[w] || (w === 'day' && n < 0) || n < -60) return []
  return [{ item, date: d }]
}).sort((a, b) => a.date.localeCompare(b.date))
export const itemsOnDay = (items: Item[], date: string) => items.filter((i) => { const w = kindById(i.kind)?.date?.when; return i.date && w && w !== 'plain' && !over(i) && (w === 'birthday' || w === 'moment' ? calls(i, date) === date : i.date === date) })

/** Everything joined to an item, in either direction. */
export const linked = (i: Item, all: Item[]) => all.filter((x) => x.id !== i.id && (i.links.includes(x.id) || x.links.includes(i.id)))
/** People to say hello to, only for those the person asked about. */
export const hellos = (s: Pick<Snapshot, 'items' | 'ticks'>, today: string) => s.items.filter((p) => {
  const gap = { 'Every month': 30, 'Every 3 months': 91, 'Every 6 months': 182 }[p.kind === 'person' ? p.fields.often ?? '' : '']; if (!gap) return false
  const last = s.ticks.filter((t) => t.itemId === p.id).map((t) => t.date).sort().at(-1); return !last || daysBetween(last, today) >= gap
})
/** How often in the last four weeks. No streaks: a gap takes nothing away. */
export const lately = (s: Pick<Snapshot, 'ticks'>, itemId: string, today: string) => s.ticks.filter((t) => t.itemId === itemId && t.date > addDays(today, -28) && t.date <= today).length
export const ticked = (s: Pick<Snapshot, 'ticks'>, itemId: string, date: string) => s.ticks.some((t) => t.itemId === itemId && t.date === date)

// ---- cards: each good answer waits longer before it comes back
export type Recall = 'again' | 'nearly' | 'yes'
export const nextGap = (gap: number, how: Recall) => (how === 'again' ? 1 : how === 'nearly' ? Math.max(1, Math.round(gap * 1.2)) : Math.min(180, gap < 1 ? 2 : Math.max(gap + 1, Math.round(gap * 2.2))))
/** A short round, mixed across topics. Cards that waited longer than planned simply come next. */
export function round(cards: Card[], today: string, topic: string | null, size = 10): Card[] {
  const ready = cards.filter((c) => c.due <= today && (!topic || c.topic === topic)).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)), piles = new Map<string, Card[]>()
  for (const c of ready) piles.set(c.topic, [...(piles.get(c.topic) ?? []), c])
  const out: Card[] = []; while (out.length < size && [...piles.values()].some((p) => p.length)) for (const p of piles.values()) { const c = p.shift(); if (c && out.length < size) out.push(c) }
  return out
}
/** "question :: answer" on each line, or two columns copied from a sheet. */
export const readCards = (text: string) => text.split(/\r?\n/).map((l) => { const [a, ...b] = l.includes('::') ? l.split('::') : l.split('\t'); return { front: (a ?? '').trim().slice(0, 1000), back: b.join(' ').trim().slice(0, 2000) } }).filter((c) => c.front && c.back).slice(0, 500)

// ---- tasks: time, order and repeats
/** How long finished things really took beside the plan, once there are eight with a known time. The middle one, so one long day does not count too much. */
export function realTime(tasks: Task[], sessions: Session[]): { ratio: number; n: number } | null {
  const r = tasks.filter((t) => t.status === 'done').map((t) => ({ t, m: tookMinutes(t, sessions) })).filter((x) => x.m >= 1).map((x) => x.m / x.t.minutes).sort((a, b) => a - b)
  return r.length >= 8 ? { ratio: r[Math.floor(r.length / 2)]!, n: r.length } : null
}
/** Would `id` waiting for `after` go round in a circle? */
export function circles(tasks: Task[], id: string, after: string): boolean { const by = new Map(tasks.map((t) => [t.id, t.after])); let x: string | null | undefined = after; for (let i = 0; x && i < 500; i++) { if (x === id) return true; x = by.get(x) } return false }

// ---- out of Bloom
/** One item as plain Markdown, readable without Bloom. */
export function toMarkdown(i: Item, all: Item[]): string {
  const k = kindById(i.kind)!, near = linked(i, all), state = k.states?.find(([s]) => s === i.state)?.[1]
  return [`# ${i.title || k.one}`, [k.one, state, i.date && `${k.date?.label}: ${i.date}`, i.tags.map((t) => `#${t.replace(/ /g, '-')}`).join(' ')].filter(Boolean).join(' · '), i.body, i.kind === 'person' ? all.filter((x) => x.kind === 'moment' && x.fields.who === i.id).map((x) => `- ${x.title}: ${x.date}${yearly(x) ? ', every year' : ''}`).join('\n') : '', ...k.fields.filter((f) => !f.quiet && i.fields[f.id]).map((f) => `## ${f.label}\n\n${i.fields[f.id]}`), near.length ? `## Linked to\n\n${near.map((x) => `- ${x.title || x.body.slice(0, 60)} (${kindById(x.kind)!.one})`).join('\n')}` : ''].filter(Boolean).join('\n\n') + '\n'
}
/** A table a spreadsheet can open. Cells that a spreadsheet would run as a formula are made plain text. */
export const toCsv = (rows: string[][]) => '\ufeff' + rows.map((r) => r.map((c) => `"${(/^[=+\-@\t\r]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`).join(',')).join('\r\n')
