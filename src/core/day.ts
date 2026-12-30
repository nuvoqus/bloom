import type { Day, Energy, Session, Task } from './types.ts'
import { addDays, daysBetween, fromYmd } from './dates.ts'

/** Plain facts, never blame. */
export function dueText(due: string, today: string): string {
  const n = daysBetween(today, due), d = fromYmd(due)
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  const day = d.toLocaleDateString('en-GB', Math.abs(n) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })
  return n < 0 ? `Was due ${day}` : `Due ${day}`
}

export const blankDay = (id: string): Day => ({ id, energy: null, budgetMinutes: null, survival: false, intent: null, attention: null, freeMin: null, freeUntil: null, basicsDone: [], plan: [], dealt: [] })
/** The free time the person gave, until it has passed. */
export const freeNow = (d: Day, now: number): number | null => (d.freeMin && d.freeUntil && d.freeUntil > now ? d.freeMin : null)
export const energyOf = (d: Day | undefined): Energy => d?.energy ?? 'mid'
/** The most Anchors a day holds. */
export const capOf = (d: Day | undefined): number => d?.survival ? 1 : { low: 1, mid: 2, high: 3 }[energyOf(d)]
export const budgetOf = (d: Day | undefined): number => d?.budgetMinutes ?? { low: 60, mid: 120, high: 180 }[energyOf(d)]

/** A day's Anchors in order. Finished ones still count: the cap is about the whole day. */
export const anchorsOn = (tasks: Task[], date: string) =>
  tasks.filter((t) => t.anchorDate === date && t.status !== 'dropped').sort((a, b) => a.anchoredAt - b.anchoredAt || a.id.localeCompare(b.id))

/** The most cards one evening's plan holds. More than a day fits, so the morning is a real choice. */
export const DECK = 5
/** Planned cards still waiting for an answer today. Survival mode deals none. */
export const deckOf = (tasks: Task[], d: Day): Task[] => d.survival ? [] : d.plan.filter((id) => !d.dealt.includes(id)).flatMap((id) => tasks.find((t) => t.id === id && t.status === 'open' && (t.anchorDate === null || t.anchorDate <= d.id)) ?? [])
/** After the weather drops there can be more Anchors than the day holds. Finished ones keep their place; the rest can wait. */
export function splitAnchors(anchors: Task[], cap: number): { active: Task[]; waiting: Task[] } {
  const done = anchors.filter((t) => t.status === 'done').length
  let room = Math.max(0, cap - done)
  const active: Task[] = [], waiting: Task[] = []
  for (const t of anchors) { if (t.status === 'done') active.push(t); else if (room > 0) { active.push(t); room-- } else waiting.push(t) }
  return { active, waiting }
}

/** Any whole number of minutes, from 1 to 180. */
export const TIMER_MAX = 180
export const timerLength = (n: number) => Math.min(TIMER_MAX, Math.max(1, Math.round(n) || 5))
/** The longest note a task holds. Room for about ten minutes of speech. */
export const NOTE_MAX = 20_000
export const liveSession = (sessions: Session[]) => sessions.find((s) => s.outcome === 'live')
/** Always worked out from the finish time, so locking the phone or reloading cannot make it wrong. */
export const leftOf = (s: Session, now: number) => Math.max(0, s.leftMs ?? s.endsAt - now)

/** Leaves out steps whose turn has not come: only the first open step of each assignment counts. */
export const upNext = (tasks: Task[]) => {
  const first = new Map<string, Task>()
  for (const t of tasks) if (t.assessmentId && t.status === 'open') { const had = first.get(t.assessmentId); if (!had || t.createdAt < had.createdAt) first.set(t.assessmentId, t) }
  return tasks.filter((t) => !t.assessmentId || t.status !== 'open' || first.get(t.assessmentId) === t)
}

/** What to offer when choosing: short things first, then the ones that have waited longest. Never blames. */
export function suggest(tasks: Task[], today: string, now: number): { task: Task; reason: string }[] {
  const open = upNext(tasks).filter((t) => t.status === 'open' && (t.anchorDate === null || t.anchorDate < today))
  const soon = (t: Task) => (t.due && t.due <= addDays(today, 2) ? 0 : t.aim && t.aim <= today ? 1 : 2)
  return open.sort((a, b) => soon(a) - soon(b) || Number(!a.step) - Number(!b.step) || a.minutes - b.minutes || a.createdAt - b.createdAt)
    .map((task) => ({ task, reason: soon(task) === 0 ? dueText(task.due!, today) : soon(task) === 1 ? 'The next step of an assignment' : task.step ? 'It has a small first step ready' : task.minutes <= 10 ? 'It is short' : now - task.createdAt > 7 * 86_400_000 ? 'It has been on your mind for a while' : `About ${task.minutes} minutes` }))
}
