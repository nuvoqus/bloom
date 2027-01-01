// My year: a few goals that grow as flowers, a card of small joys, and one gentle question each season. Pure.
import { addDays, ymd } from './dates.ts'
import type { EventRow, Item, Task } from './types.ts'

export type SlotId = 'path' | 'skill' | 'life'
export const SLOTS: { id: SlotId; name: string; hint: string; petal: string; deep: string }[] = [
  { id: 'path', name: 'Work or study', hint: 'Finish my portfolio', petal: '#f5a9bd', deep: '#dd7f9a' },
  { id: 'skill', name: 'A skill', hint: 'Cook ten meals I like', petal: '#f3cc6b', deep: '#d6a53c' },
  { id: 'life', name: 'Life outside work', hint: 'See more of my friends', petal: '#b9a0e6', deep: '#9377cc' },
]
/** The goals of now, each in a bed. A goal from before 0.15 has no bed, so it takes the first free one. Any more than three wait below. */
export function bedsOf(items: Item[]): { beds: { slot: SlotId; goal: Item | null }[]; more: Item[] } {
  const on = items.filter((i) => i.kind === 'goal' && i.state === 'on').sort((a, b) => a.createdAt - b.createdAt), left = new Set(on), beds: { slot: SlotId; goal: Item | null }[] = SLOTS.map(({ id }) => { const goal = on.find((g) => g.fields.slot === id) ?? null; if (goal) left.delete(goal); return { slot: id, goal } })
  for (const b of beds) if (!b.goal) { const g = [...left].find((x) => !x.fields.slot); if (g) { b.goal = g; left.delete(g) } }
  return { beds, more: [...left] }
}
export const stepsOf = (goal: Item, tasks: Task[]) => tasks.filter((t) => t.itemId === goal.id && t.status !== 'dropped').sort((a, b) => a.createdAt - b.createdAt)
/** One petal for each step, between five and ten. They fill as steps are finished, and never empty by themselves. */
export function petalsOf(steps: Task[]): { all: number; full: number } {
  const done = steps.filter((t) => t.status === 'done').length, all = Math.min(10, Math.max(5, steps.length))
  return { all, full: steps.length > 0 && done === steps.length ? all : steps.length <= 10 ? done : Math.min(all - 1, Math.round((done / steps.length) * all)) }
}
export const seasonOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}Q${Math.floor(d.getMonth() / 3) + 1}` }
/** Once in a season, and never about a goal planted in this one. */
export const asksSeason = (g: Item, now: number) => seasonOf(g.createdAt) !== seasonOf(now) && g.fields.checked !== seasonOf(now)
export const QUIET_DAYS = 14
/** The next small step of a goal nothing has happened to for two weeks. Said as an invitation, never as a count of days. */
export function wakes(goal: Item, tasks: Task[], now: number): Task | null {
  const steps = stepsOf(goal, tasks), last = Math.max(goal.createdAt, ...steps.map((t) => Math.max(t.createdAt, t.completedAt ?? 0)))
  return now - last < QUIET_DAYS * 86_400_000 ? null : steps.filter((t) => t.status === 'open' && !t.withWho).sort((a, b) => a.minutes - b.minutes || a.createdAt - b.createdAt)[0] ?? null
}
/** The weekly time booked for a goal, if it is still in the calendar. */
export const bookedFor = (goal: Item, events: EventRow[], today: string) => events.find((e) => e.weekly && e.title === goal.title && (!e.until || e.until >= today))
/** The next date that falls on this weekday, 0 = Sunday. Today counts. */
export const nextOn = (weekday: number, now: number) => addDays(ymd(now), (weekday - new Date(now).getDay() + 7) % 7)

// ---- bingo
export const SIDE = 4, SQUARES = SIDE * SIDE
export interface Square { at: number; item: Item | null }
export const squaresOf = (items: Item[], card: string): Square[] => { const mine = items.filter((i) => i.kind === 'square' && i.fields.card === card); return Array.from({ length: SQUARES }, (_, at) => ({ at, item: mine.find((i) => i.fields.at === String(at)) ?? null })) }
const n = [...Array(SIDE).keys()]
export const LINES: number[][] = [...n.map((r) => n.map((c) => r * SIDE + c)), ...n.map((c) => n.map((r) => r * SIDE + c)), n.map((i) => i * SIDE + i), n.map((i) => i * SIDE + SIDE - 1 - i)]
export function bingo(squares: Square[]): { lines: number; on: Set<number>; near: Square | null } {
  const done = (at: number) => squares[at]!.item?.state === 'done', full = LINES.filter((l) => l.every(done)), close = LINES.map((l) => l.filter((at) => !done(at))).find((l) => l.length === 1 && squares[l[0]!]!.item)
  return { lines: full.length, on: new Set(full.flat()), near: close ? squares[close[0]!]! : null }
}
/** Small, kind, mostly free. Nothing about weight, money or being better. */
export const SPARKS = ['Watch a sunrise', 'Cook something new', 'Send a real letter', 'Dance in the kitchen', 'A morning without my phone', 'Picnic with a friend', 'Grow something', 'Say no without explaining', 'Read a book for fun', 'Learn one song', 'Try a new café', 'See the sea or a lake', 'Ask for help once', 'Draw badly, happily', 'Wear the nice thing', 'Take a photo walk', 'Sleep in, no guilt', 'Visit a museum', 'Make a playlist', 'Go somewhere by train', 'Finish a tiny project', 'Bake for someone', 'Look at the stars', 'Play a board game']
