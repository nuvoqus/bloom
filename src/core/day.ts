import { isTask } from './guess.ts'
import { inOrder } from './order.ts'
import { isPlan } from './plans.ts'
import type { Day, Energy, Session, Task } from './types.ts'
import { addDays, daysBetween, fromYmd, ymd } from './dates.ts'

/** Plain facts, never blame. */
export function dueText(due: string, today: string): string {
  const n = daysBetween(today, due), d = fromYmd(due)
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  const day = d.toLocaleDateString('en-GB', Math.abs(n) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })
  return n < 0 ? `Was due ${day}` : `Due ${day}`
}

export const blankDay = (id: string): Day => ({ id, energy: null, body: null, room: null, skipped: false, budgetMinutes: null, survival: false, intent: null, attention: null, freeMin: null, freeUntil: null, basicsDone: [], plan: [], dealt: [] })
/** The free time the person gave, until it has passed. */
export const freeNow = (d: Day, now: number): number | null => (d.freeMin && d.freeUntil && d.freeUntil > now ? d.freeMin : null)
export const energyOf = (d: Day | undefined): Energy => d?.energy ?? 'mid'
/** The most Anchors a day holds. */
export const ROOM_MAX = 6
const SIZE = { low: 1, mid: 2, high: 3, scattered: 1, steady: 2, focused: 3 }
/** Our starting guess, not a measurement: the middle of what the person said about mind, body and attention. */
export function suggestedRoom(d: Day | undefined): number {
  const said = [d?.energy, d?.body, d?.attention].flatMap((x) => (x ? [SIZE[x]] : []))
  return said.length ? Math.round(said.reduce((a, b) => a + b, 0) / said.length) : 2
}
/** The person's own number always wins over the suggestion. */
export const capOf = (d: Day | undefined): number => (d?.survival ? 1 : d?.room ?? suggestedRoom(d))
export const budgetOf = (d: Day | undefined): number => d?.budgetMinutes ?? capOf(d && { ...d, survival: false }) * 60
/** Today asks how the person is before it shows a list, unless they have answered, passed, or already begun. */
export const asksFirst = (d: Day, busy: boolean) => !busy && !d.skipped && !d.survival && !d.energy && !d.body && !d.attention && !d.intent && !d.freeMin && !d.room
/** Thoughts, worries, ideas, notes and what someone else is doing are kept, but never offered as something to do. */
export const doable = (t: Task) => isTask(t) && !t.withWho

/** A day's Anchors in order. Finished ones still count: the cap is about the whole day. */
export const anchorsOn = (tasks: Task[], date: string) =>
  tasks.filter((t) => t.anchorDate === date && t.status !== 'dropped').sort((a, b) => a.anchoredAt - b.anchoredAt || a.id.localeCompare(b.id))

/** How many open things a day already holds, and how many it has room for. */
export const roomLeft = (tasks: Task[], d: Day): number => Math.max(0, capOf({ ...d, survival: false }) - tasks.filter((t) => t.status === 'open' && (t.anchorDate === d.id || (d.plan.includes(t.id) && t.anchorDate === null))).length)

/** The most cards one evening's plan holds. More than a day fits, so the morning is a real choice. */
export const DECK = 5
/** Planned cards still waiting for an answer today. Survival mode deals none. */
export const deckOf = (tasks: Task[], d: Day): Task[] => d.survival ? [] : d.plan.filter((id) => !d.dealt.includes(id)).flatMap((id) => tasks.find((t) => t.id === id && t.status === 'open' && (t.anchorDate === null || t.anchorDate <= d.id)) ?? [])

/** Any whole number of minutes, from 1 to a whole day. */
export const TIMER_MAX = 1440
export const timerLength = (n: number) => Math.min(TIMER_MAX, Math.max(1, Math.round(n) || 5))
/** The longest note a task holds. Room for about ten minutes of speech. */
export const NOTE_MAX = 20_000
/** How much a clock without an end can hold: a week. */
export const OPEN_MIN = 7 * 1440
export const liveSession = (sessions: Session[]) => sessions.find((s) => s.outcome === 'live')
/** Always worked out from the finish time, so locking the phone or reloading cannot make it wrong. */
export const leftOf = (s: Session, now: number) => Math.max(0, s.leftMs ?? s.endsAt - now)

/** Put away until a day that has not come. A due task is never asleep once it is close, because it wakes first. */
export const asleep = (t: Task, today: string) => t.wakes !== null && t.wakes > today

/** Leaves out steps whose turn has not come: only the first open step of each assignment counts. */
export const upNext = (tasks: Task[]) => {
  const first = new Map<string, Task>()
  for (const t of tasks) if (t.assessmentId && t.status === 'open') { const had = first.get(t.assessmentId); if (!had || t.createdAt < had.createdAt) first.set(t.assessmentId, t) }
  const open = new Set(tasks.filter((t) => t.status === 'open').map((t) => t.id))
  return tasks.filter((t) => t.status !== 'open' || !t.after || !open.has(t.after)).filter((t) => !t.assessmentId || t.status !== 'open' || first.get(t.assessmentId) === t)
}

/** What to offer when choosing: short things first, then the ones that have waited longest. Never blames. */
export function suggest(tasks: Task[], today: string, now: number): { task: Task; reason: string }[] {
  const open = upNext(tasks).filter((t) => t.status === 'open' && doable(t) && !asleep(t, today) && (!isPlan(t) || t.aim === today) && (t.anchorDate === null || t.anchorDate < today))
  const soon = (t: Task) => (t.due && t.due <= addDays(today, 2) ? 0 : t.aim && t.aim <= today ? 1 : 2)
  return open.sort((a, b) => soon(a) - soon(b) || Number(!a.star) - Number(!b.star) || Number(!a.step) - Number(!b.step) || a.minutes - b.minutes || a.createdAt - b.createdAt)
    .map((task) => ({ task, reason: soon(task) === 0 ? dueText(task.due!, today) : soon(task) === 1 ? (isPlan(task) ? 'You planned it for today' : 'The next step of an assignment') : task.star ? 'You said it matters' : task.step ? 'It has a small first step ready' : task.minutes <= 10 ? 'It is short' : now - task.createdAt > 7 * 86_400_000 ? 'It has been on your mind for a while' : `About ${task.minutes} minutes` }))
}

/** What was finished on that day, in order. */
export const finishedOn = (tasks: Task[], date: string) => tasks.filter((t) => t.status === 'done' && t.completedAt !== null && ymd(t.completedAt) === date).sort((a, b) => a.completedAt! - b.completedAt! || a.createdAt - b.createdAt)

export interface TodayList { /** The one thing to do next. */ next: Task | null; /** Every open task of today, in a steady order, for showing another. */ all: Task[]; /** What else fits a day like this one. */ rest: Task[]; /** Beyond that: only if there's time. */ later: Task[]; done: Task[] }
/** Everything on today, in one list: tasks put on today and the evening's plan together. Today and Now both read this, so they always agree. */
export function todayOf(tasks: Task[], d: Day, nowId: string | null): TodayList {
  const own = anchorsOn(tasks, d.id).filter((t) => t.status === 'open'), all = inOrder([...own, ...deckOf(tasks, d).filter((t) => !own.includes(t))], (t) => t.id, d.order)
  const picked = tasks.find((t) => t.id === nowId && t.status === 'open'); if (picked && !all.includes(picked)) all.unshift(picked)
  const next = picked ?? all[0] ?? null, others = all.filter((t) => t !== next)
  const done = finishedOn(tasks, d.id)
  const room = Math.max(0, capOf(d) - done.length - 1)
  return { next, all, rest: others.slice(0, room), later: others.slice(room), done }
}
/** What the light is like outside, by the clock. */
export type Light = 'morning' | 'day' | 'evening' | 'night'
export const lightAt = (now: number): Light => { const h = new Date(now).getHours(); return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night' }
