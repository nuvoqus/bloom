// The wheel of life: a few parts of a life on one board, each with a 1 to 10 that fills from what the person logs. Pure.
import { sayParts } from './under.ts'
import { linesOf } from './become.ts'
import { readingDays, reads } from './books.ts'
import { addDays, ymd } from './dates.ts'
import { hintFor } from './guess.ts'
import { doneOn, guess, onlyFace } from './habits.ts'
import { realMinutes, tookMinutes } from './honest.ts'
import { learntAll, trackOf } from './learn.ts'
import { linked, pageOf } from './items.ts'
import { movesOf } from './steps.ts'
import type { AreaSet, Item, Snapshot, Task } from './types.ts'
import { seasonOf } from './year.ts'

export interface Area { id: string; name: string; emoji: string; tint: string; pages: string[]; who: string[]; focus: boolean; off: boolean; own: boolean }
/** Eight at most, so every name fits on a phone. */
export const AREAS_MAX = 8, FOCUS_MAX = 3, NAME_MAX = 24
const TINTS = ['lilac', 'mint', 'butter', 'pink', 'sky', 'peach']
/** The usual eight. `pages` are the spaces whose finished tasks plainly belong to it. Ideas are about how a day is lived, never about weight, earning more or being better than others. */
const USUAL: Omit<Area, 'focus' | 'off' | 'own'>[] = [
  { id: 'career', name: 'Career', emoji: '💼', tint: 'lilac', pages: ['work'], who: ['finishes small things', 'asks for help early', 'stops when the day is over'] },
  { id: 'growth', name: 'Growth', emoji: '📚', tint: 'sky', pages: ['study', 'research', 'garden'], who: ['stays curious', 'learns a little at a time', 'is fine with being a beginner'] },
  { id: 'health', name: 'Health', emoji: '🌿', tint: 'mint', pages: ['body', 'meals'], who: ['rests before it hurts', 'listens to their body', 'gets outside most days'] },
  { id: 'money', name: 'Money', emoji: '🪙', tint: 'butter', pages: ['money', 'papers'], who: ['looks at their money calmly', 'opens the letter the same day', 'is kind to their future self'] },
  { id: 'people', name: 'People', emoji: '💛', tint: 'peach', pages: ['people'], who: ['replies in small ways', 'says no without explaining', 'lets friends in when it’s messy'] },
  { id: 'fun', name: 'Fun', emoji: '🎈', tint: 'pink', pages: ['create', 'trips'], who: ['makes things for fun', 'says yes to play', 'plans one nice thing a week'] },
  { id: 'home', name: 'Home', emoji: '🏡', tint: 'mint', pages: ['home'], who: ['makes home easy to live in', 'clears one small corner', 'lets good enough be enough'] },
  { id: 'calm', name: 'Calm', emoji: '🌙', tint: 'lilac', pages: ['journal'], who: ['keeps small promises to themselves', 'notices good moments', 'slows down on purpose'] },
]
const OWN_WHO = ['finishes small things', 'keeps small promises to themselves', 'notices good moments']
export function allAreas(set: AreaSet[] = []): Area[] {
  const of = (id: string) => set.find((x) => x.id === id), usual = USUAL.map((a): Area => { const s = of(a.id); return { ...a, name: s?.name ?? a.name, focus: s?.focus ?? false, off: s?.off ?? false, own: false } })
  return [...usual, ...set.filter((s) => s.id.startsWith('own-') && s.name).map((s, n): Area => ({ id: s.id, name: s.name!, emoji: onlyFace(s.name!) || guess(s.name!).emoji, tint: TINTS[(n + 4) % 6]!, pages: [], who: OWN_WHO, focus: s.focus ?? false, off: s.off ?? false, own: true }))]
}
export const areasOf = (set?: AreaSet[]) => allAreas(set).filter((a) => !a.off).slice(0, AREAS_MAX)
export const validWheel = (v: unknown): AreaSet[] => (Array.isArray(v) ? v : []).flatMap((x: Partial<AreaSet> | null): AreaSet[] => {
  if (!x || typeof x.id !== 'string' || !(USUAL.some((a) => a.id === x.id) || /^own-[\w-]{1,60}$/.test(x.id))) return []
  const name = typeof x.name === 'string' ? x.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : ''
  return x.id.startsWith('own-') && !name ? [] : [{ id: x.id, ...(name && { name }), ...(x.off === true && { off: true }), ...(x.focus === true && x.off !== true && { focus: true }) }]
}).filter((x, n, l) => l.findIndex((y) => y.id === x.id) === n).slice(0, 24).map((x, n, l) => { if (!x.focus || l.slice(0, n).filter((y) => y.focus).length < FOCUS_MAX) return x; const { focus: _, ...rest } = x; return rest })

/** Where a habit plainly belongs, by the picture its name gives it. */
const FACES: Record<string, string> = { '💧': 'health', '🍎': 'health', '🍳': 'health', '🍲': 'health', '💊': 'health', '🪥': 'health', '🚿': 'health', '🛁': 'health', '🧴': 'health', '👗': 'health', '💇': 'health', '💄': 'health', '🏃': 'health', '🚶': 'health', '🏋️': 'health', '💪': 'health', '🏊': 'health', '🚲': 'health', '☀️': 'health', '🌙': 'health', '📖': 'growth', '📚': 'growth', '🗣️': 'growth', '🛏️': 'home', '🧹': 'home', '🧺': 'home', '🍽️': 'home', '🗑️': 'home', '🪴': 'home', '💰': 'money', '💬': 'people', '🎨': 'fun', '🎵': 'fun', '💃': 'fun', '🧘': 'calm', '🙏': 'calm', '✍️': 'calm', '📵': 'calm', '⏰': 'calm' }
/** Where something belongs: what the person said, else what is plain from its space or its name. Null when it is not plain. */
export function areaOf(i: Item, areas: Area[], items: Item[] = []): Area | null {
  const by = (id?: string) => areas.find((a) => a.id === id) ?? null; if (i.fields.area) return by(i.fields.area)
  if (i.kind === 'goal') return by(i.fields.slot === 'path' ? 'career' : i.fields.slot === 'skill' ? 'growth' : undefined)
  if (i.kind === 'habit') { const line = linked(i, items).find((x) => x.kind === 'become'); return (line && areaOf(line, areas)) ?? by(FACES[guess(i.title).emoji]) }
  return areas.find((a) => a.pages.includes(pageOf(i))) ?? null
}
/** A task follows the thing it belongs to, then its space, then plain words in its title. */
export function areaOfTask(t: Pick<Task, 'title' | 'itemId' | 'areaId' | 'assessmentId'>, areas: Area[], items: Map<string, Item>): Area | null {
  const i = t.itemId ? items.get(t.itemId) : undefined, page = (id: string | null) => areas.find((a) => id !== null && a.pages.includes(id)) ?? null
  return (i && areaOf(i, areas, [...items.values()])) ?? page(t.assessmentId ? 'study' : t.areaId ?? null) ?? page(hintFor(t.title))
}
/** The one line growing in an area. */
export const lineIn = (a: Area, s: Pick<Snapshot, 'items'>, areas: Area[]) => linesOf(s.items).on.find((i) => areaOf(i, areas)?.id === a.id) ?? null

// ---- the score. Everything starts a season at 1. Each thing logged is a point, and each next number takes one point more than the last, so a quiet slice lifts at once and a full one slowly. Nothing is ever taken away for a day without.
export const HALF_HOUR = 30, MILESTONE = 5
export interface Filled { key: string; date: string; text: string; points: number }
export interface Score { score: number; points: number; /** Points to the next number, or 0 at ten. */ next: number; filled: Filled[] }
export const scoreFor = (points: number) => { let score = 1; while (score < 10 && points >= (score * (score + 1)) / 2) score++; return score }
type Logs = Pick<Snapshot, 'items' | 'tasks' | 'ticks' | 'sessions'> & Partial<Pick<Snapshot, 'courses'>>
/** What filled each slice between two days, both included. */
export function scores(s: Logs, areas: Area[], from: string, to: string): { by: Map<string, Score>; /** Finished things that plainly belong nowhere yet. */ loose: Task[] } {
  const filled = new Map(areas.map((a) => [a.id, [] as Filled[]])), time = new Map(areas.map((a) => [a.id, 0])), within = (d: string) => d >= from && d <= to, items = new Map(s.items.map((i) => [i.id, i])), put = (a: Area | null, f: Filled) => { if (a) filled.get(a.id)!.push(f) }, loose: Task[] = []
  for (const t of s.tasks) {
    const day = t.status === 'done' && t.completedAt ? ymd(t.completedAt) : null, done = day !== null && within(day), worked = t.took && done ? tookMinutes(t, s.sessions) : realMinutes(s.sessions.filter((x) => x.taskId === t.id && x.endedAt !== null && within(ymd(x.endedAt))), t.id)
    const moves = movesOf(t).filter((m) => within(m.date)); if (!moves.length && !worked) continue
    const a = areaOfTask(t, areas, items); if (a) for (const m of moves) put(a, { key: `${t.id}/${m.date}`, date: m.date, text: m.finished ? t.title : `${sayParts(m.steps)} (${t.title})`, points: 1 }); else if (moves.length && (!t.kind || t.kind === 'task')) loose.push(t)
    if (a) time.set(a.id, time.get(a.id)! + worked)
  }
  for (const t of s.ticks) { const i = items.get(t.itemId); if (i && within(t.date) && (i.kind === 'become' || (i.kind === 'habit' && doneOn(i, s.ticks, t.date)))) put(areaOf(i, areas, s.items), { key: t.id, date: t.date, text: i.kind === 'become' ? i.fields.day || i.title : i.title, points: 1 }) }
  // A day of reading is one point, however many books, and only when the reading habit has not given that day its point already.
  const reader = s.items.filter(reads), home = (b?: Item) => (b?.fields.area ? areaOf(b, areas) : null) ?? (reader[0] && areaOf(reader[0], areas, s.items)) ?? areas.find((a) => a.id === 'growth') ?? null
  for (const [date, titles] of readingDays(s)) if (within(date) && !reader.some((h) => doneOn(h, s.ticks, date))) put(home(s.items.find((i) => (i.kind === 'book' || i.kind === 'paper') && i.title === titles[0])), { key: `read/${date}`, date, text: `Read ${titles.join(', ')}`, points: 1 })
  for (const l of learntAll(s.courses ?? [])) if (within(l.date)) put((trackOf(l.course) === 'career' && areas.find((a) => a.id === 'career')) || (areas.find((a) => a.pages.includes('study')) ?? null), { key: l.key, date: l.date, text: l.text, points: 1 })
  for (const i of s.items) if (i.kind === 'book' && i.state === 'done' && i.fields.ended && within(i.fields.ended)) put(home(i), { key: i.id, date: i.fields.ended, text: `Finished ${i.title}`, points: 1 })
  for (const i of s.items) if ((i.kind === 'goal' || i.kind === 'dream') && i.state === 'done') { const d = i.fields.reached ?? ymd(i.updatedAt); if (within(d)) put(areaOf(i, areas, s.items), { key: i.id, date: d, text: i.title, points: MILESTONE }) }
  return { loose, by: new Map(areas.map((a) => {
    const list = filled.get(a.id)!.sort((x, y) => y.date.localeCompare(x.date)), halves = Math.floor(time.get(a.id)! / HALF_HOUR); if (halves) list.push({ key: 'time', date: '', text: 'Time you logged', points: halves })
    const points = list.reduce((n, f) => n + f.points, 0), score = scoreFor(points); return [a.id, { score, points, next: score === 10 ? 0 : (score * (score + 1)) / 2 - points, filled: list }]
  })) }
}
const MONTHS = ['January to March', 'April to June', 'July to September', 'October to December']
/** The season this moment is in, or one before it. */
export function season(now: number, back = 0): { id: string; name: string; from: string; to: string } {
  const d = new Date(now), q = Math.floor(d.getMonth() / 3) - back, start = new Date(d.getFullYear(), q * 3, 1, 12), end = new Date(d.getFullYear(), q * 3 + 3, 0, 12)
  return { id: seasonOf(start.getTime()), name: `${MONTHS[Math.floor(start.getMonth() / 3)]} ${start.getFullYear()}`, from: ymd(start), to: ymd(end) }
}
/** One part taking most of the last four weeks while one of the chosen three is quieter. Without three chosen, Bloom says nothing. */
export function crowded(s: Logs, areas: Area[], today: string): { big: Area; small: Area } | null {
  const { by } = scores(s, areas, addDays(today, -27), today), of = (a: Area) => by.get(a.id)!.points, all = areas.reduce((n, a) => n + of(a), 0), big = [...areas].sort((a, b) => of(b) - of(a))[0], small = areas.filter((a) => a.focus && a !== big).sort((a, b) => of(a) - of(b))[0]
  return big && small && all >= 8 && of(big) / all >= .5 ? { big, small } : null
}
/** A slice of a circle as a path. Angles start at the top and go round like a clock. */
export function slice(n: number, of: number, r: number, c = 180): string {
  const p = (k: number) => { const a = (k / of) * 2 * Math.PI - Math.PI / 2; return `${(c + r * Math.cos(a)).toFixed(1)} ${(c + r * Math.sin(a)).toFixed(1)}` }
  return `M${c} ${c}L${p(n)}A${r} ${r} 0 ${1 / of > .5 ? 1 : 0} 1 ${p(n + 1)}Z`
}
