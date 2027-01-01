// A jar for each month that fills with what was logged, and firsts that turn up by themselves.
// Nothing is stored about it: it is worked out from the logs, so something put on an earlier day lands in the jar of that day. Pure.
import { addDays, ymd } from './dates.ts'
import { isDo } from './guess.ts'
import { countOf, guess } from './habits.ts'
import { realMinutes, tookMinutes } from './honest.ts'
import { learntAll } from './learn.ts'
import { sayPass } from './papers.ts'
import { movesOf } from './steps.ts'
import type { Snapshot } from './types.ts'
import { type Area, scores } from './wheel.ts'

export type DropKind = 'task' | 'step' | 'water' | 'habit' | 'chapter' | 'book' | 'paper' | 'module' | 'course' | 'goal' | 'become'
export interface Drop { key: string; date: string; kind: DropKind; /** A habit brings its own picture. */ face?: string; text: string; open: { kind: 'task' | 'item' | 'goal' | 'course'; id: string } }
export const LOOKS: Record<DropKind, { face: string; one: string; many: string }> = {
  task: { face: '⭐', one: 'thing finished', many: 'things finished' }, step: { face: '🌸', one: 'small step', many: 'small steps' }, habit: { face: '🍃', one: 'habit day', many: 'habit days' }, water: { face: '💧', one: 'day of enough water', many: 'days of enough water' },
  module: { face: '🧩', one: 'module', many: 'modules' }, course: { face: '🎓', one: 'course finished', many: 'courses finished' },
  chapter: { face: '🔖', one: 'day with a book', many: 'days with a book' }, book: { face: '📕', one: 'book finished', many: 'books finished' }, paper: { face: '📄', one: 'day with a paper', many: 'days with a paper' }, goal: { face: '🌻', one: 'goal or wish come true', many: 'goals and wishes come true' }, become: { face: '✨', one: 'day of becoming', many: 'days of becoming' },
}
type Logs = Pick<Snapshot, 'items' | 'tasks' | 'ticks' | 'sessions'> & Partial<Pick<Snapshot, 'courses'>>
/** Everything that was ever put in a jar, oldest first. */
export function dropsOf(s: Pick<Snapshot, 'items' | 'tasks' | 'ticks'> & Partial<Pick<Snapshot, 'courses'>>): Drop[] {
  const out: (Drop & { at: number })[] = [], items = new Map(s.items.map((i) => [i.id, i]))
  for (const t of s.tasks) if (isDo(t)) for (const m of movesOf(t)) {
    const open = { kind: 'task' as const, id: t.id }; m.steps.forEach((text, n) => out.push({ key: `${t.id}/${m.date}/${n}`, date: m.date, kind: 'step', text, open, at: 0 })); if (m.finished) out.push({ key: t.id, date: m.date, kind: 'task', text: t.title, open, at: t.completedAt ?? 0 })
  }
  for (const t of s.ticks) {
    const i = items.get(t.itemId); if (!i) continue; const put = (kind: DropKind, text: string, face?: string) => out.push({ key: t.id, date: t.date, kind, text, ...(face && { face }), open: { kind: 'item', id: i.id }, at: t.updatedAt })
    if (i.kind === 'habit') { if ((t.n ?? 1) >= (countOf(i)?.goal ?? 1)) put(guess(i.title).emoji === '💧' ? 'water' : 'habit', i.title, guess(i.title).emoji) }
    else if (i.kind === 'become') put('become', i.fields.day || i.title)
    else if (i.kind === 'book') put('chapter', `${i.title}, to chapter ${t.n ?? 1}`)
    else if (i.kind === 'paper') put('paper', sayPass(i.title, t.n ?? null))
  }
  for (const l of learntAll(s.courses ?? [])) out.push({ key: l.key, date: l.date, kind: l.whole ? 'course' : 'module', text: l.text, open: { kind: 'course', id: l.course.id }, at: l.course.updatedAt })
  for (const i of s.items) {
    if (i.kind === 'book' && i.state === 'done' && i.fields.ended) out.push({ key: `${i.id}/end`, date: i.fields.ended, kind: 'book', text: `Finished ${i.title}`, open: { kind: 'item', id: i.id }, at: i.updatedAt })
    if ((i.kind === 'goal' || i.kind === 'dream') && i.state === 'done') out.push({ key: i.id, date: i.fields.reached ?? ymd(i.updatedAt), kind: 'goal', text: i.title, open: { kind: i.kind === 'goal' ? 'goal' : 'item', id: i.id }, at: i.updatedAt })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).map(({ at: _, ...d }) => d)
}
export const inMonth = (all: Drop[], month: string) => all.filter((d) => d.date.startsWith(month))
export const monthOf = (day: string) => day.slice(0, 7)
export const monthBefore = (month: string) => monthOf(addDays(`${month}-01`, -1))
/** How many of each, only the ones there are. */
export const contents = (drops: Drop[]) => (Object.keys(LOOKS) as DropKind[]).flatMap((kind) => { const n = drops.filter((d) => d.kind === kind).length; return n ? [{ kind, n, face: LOOKS[kind].face, words: n === 1 ? LOOKS[kind].one : LOOKS[kind].many }] : [] })
/** Time on the clocks, or as the person put it, and the part of life that grew most. Nothing is compared with another month. */
export function monthFacts(s: Logs, areas: Area[], month: string): { minutes: number; grew: Area | null } {
  const from = `${month}-01`, to = `${month}-31`, within = (ms: number) => ymd(ms).startsWith(month)
  const minutes = s.tasks.reduce((n, t) => n + (t.took && t.status === 'done' && t.completedAt && within(t.completedAt) ? tookMinutes(t, s.sessions) : t.took && t.status === 'done' ? 0 : realMinutes(s.sessions.filter((x) => x.taskId === t.id && x.endedAt !== null && within(x.endedAt)), t.id)), 0)
  const { by } = scores(s, areas, from, to), best = [...areas].sort((a, b) => by.get(b.id)!.points - by.get(a.id)!.points)[0]
  return { minutes, grew: best && by.get(best.id)!.points > 0 ? best : null }
}

// ---- firsts. They are never listed ahead of time, so there is nothing to miss.
export interface First { id: string; date: string; face: string; text: string }
export const AWAY = 7
const ONCE: [DropKind, string][] = [['task', 'Your first finished thing'], ['step', 'Your first small step'], ['habit', 'Your first habit day'], ['water', 'Your first day of enough water'], ['chapter', 'Your first day with a book'], ['book', 'Your first finished book'], ['paper', 'Your first research paper'], ['module', 'Your first module'], ['course', 'Your first finished course'], ['goal', 'Your first goal or wish come true'], ['become', 'Your first day of becoming']]
/** `all` must be oldest first. Coming back after a quiet week is there too, and it says nothing about how long that was. */
export function firsts(all: Drop[]): First[] {
  const out: First[] = ONCE.flatMap(([kind, text]) => { const d = all.find((x) => x.kind === kind); return d ? [{ id: kind, date: d.date, face: LOOKS[kind].face, text }] : [] })
  const days = [...new Set(all.map((d) => d.date))], back = days.find((d, n) => n > 0 && addDays(days[n - 1]!, AWAY) < d); if (back) out.push({ id: 'back', date: back, face: '🌱', text: 'You came back, and coming back is the hard part' })
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
/** Something good from the jar, and not the same one twice running. `pick` is a number from 0 up to 1. */
export function shaken(drops: Drop[], last: string | null, pick: number): Drop | null { const from = drops.length > 1 ? drops.filter((d) => d.key !== last) : drops; return from[Math.min(from.length - 1, Math.floor(pick * from.length))] ?? null }

// ---- how it looks: pieces lie in rows from the bottom up, and get smaller when there are many, so a jar never runs over
export const ROOM = { w: 176, h: 196 }, SHOWN = 240
export interface Piece { key: string; face: string; x: number; y: number; size: number; turn: number }
/** A steady number from a key, so that a piece lies the same way every time. */
const chance = (key: string, salt: number) => { let h = 2166136261 ^ salt; for (let n = 0; n < key.length; n++) h = Math.imul(h ^ key.charCodeAt(n), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
export function pile(drops: Drop[]): Piece[] {
  const newest = drops.slice(-SHOWN), size = Math.max(11, Math.min(31, Math.sqrt((ROOM.w * ROOM.h * .92) / Math.max(1, newest.length)))), across = Math.floor(ROOM.w / size), step = ROOM.w / across
  // Mixed within a row, so that the same habits don't stand in columns.
  const list = Array.from({ length: Math.ceil(newest.length / across) }, (_, r) => newest.slice(r * across, (r + 1) * across).sort((a, b) => chance(a.key, 4) - chance(b.key, 4))).flat()
  return list.map((d, n) => { const row = Math.floor(n / across), at = n % across, shift = row % 2 ? step / 4 : -step / 4; return { key: d.key, face: d.face ?? LOOKS[d.kind].face, size, x: Math.max(size / 2, Math.min(ROOM.w - size / 2, (at + .5) * step + shift + (chance(d.key, 1) - .5) * step * .5)), y: ROOM.h - size / 2 - row * size * .88 + (chance(d.key, 2) - .5) * size * .35, turn: Math.round((chance(d.key, 3) - .5) * 70) } })
}
export const validProud = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(typeof v === 'object' && v && !Array.isArray(v) ? v : {}).filter((e): e is [string, string] => /^[12]\d{3}-(0[1-9]|1[0-2])$/.test(e[0]) && typeof e[1] === 'string' && !!e[1].trim()).map(([k, t]): [string, string] => [k, t.slice(0, 500)]).slice(-240))
