// What a task was thought to take, and what it took. Pure. Clocks count, and the person's own word comes before them.
import { ymd } from './dates.ts'
import { TIMER_MAX } from './day.ts'
import type { How, Session, Task } from './types.ts'

/** Every finished timer on the task, together, in whole minutes. */
export const realMinutes = (sessions: Session[], taskId: string) => Math.round(sessions.reduce((n, s) => (s.taskId === taskId && s.outcome !== 'live' ? n + (s.ranMin ?? 0) : n), 0))
/** The longest time a person can write down for one task: 99 hours and 59 minutes. */
export const TOOK_MAX = 99 * 60 + 59
/** What they said, with any clock started since. Without their word, the clocks alone. */
export const tookMinutes = (t: Task, sessions: Session[]) => (t.took ? t.took.min + realMinutes(sessions.filter((s) => s.startedAt >= t.took!.at), t.id) : realMinutes(sessions, t.id))
/** A length to offer for next time, to the nearest five minutes. null when the plan was close enough to say nothing. */
export const worthSaying = (planned: number, real: number): number | null => { const n = Math.min(TIMER_MAX, Math.max(5, Math.round(real / 5) * 5)); return real >= 1 && Math.abs(real - planned) >= 5 && n !== planned ? n : null }
/** Tasks worked on that day and not finished, with the person's own answer: showing up is something done too. */
export function showedUp(tasks: Task[], sessions: Session[], day: string): { task: Task; how: How }[] {
  const out = new Map<string, How>()
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) if (s.how && s.how !== 'all' && s.endedAt && ymd(s.endedAt) === day) out.set(s.taskId, s.how)
  return [...out].flatMap(([id, how]) => { const task = tasks.find((t) => t.id === id && t.status === 'open'); return task ? [{ task, how }] : [] })
}
