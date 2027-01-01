// The tiny steps of a task: what is left, what was done, and on which day. Pure.
import { ymd } from './dates.ts'
import type { Task } from './types.ts'

export const STEPS_MAX = 40, DONE_MAX = 100
export interface DoneStep { text: string; /** The day it was done, or '' for steps from before 0.21. */ on: string }
type Steps = Pick<Task, 'step' | 'steps'> & { did?: string[]; didOn?: string[] }
export const leftSteps = (t: Steps): string[] => [...(t.step ? [t.step] : []), ...(t.steps ?? [])]
export const doneSteps = (t: Steps): DoneStep[] => { const did = t.did ?? [], skip = did.length - (t.didOn?.length ?? 0); return did.map((text, n) => ({ text, on: t.didOn?.[n - skip] ?? '' })) }
export const putLeft = (l: string[]): Pick<Task, 'step' | 'steps'> => ({ step: l[0] ?? null, steps: l.slice(1) })
export const putDone = (l: DoneStep[]): Pick<Task, 'did' | 'didOn'> => { const x = l.slice(-DONE_MAX); return { did: x.map((s) => s.text), didOn: x.map((s) => s.on) } }

export interface Move { task: Task; date: string; /** The steps of that day. */ steps: string[]; finished: boolean }
/** The days a task was moved forward. Each day counts once, whether that was one step, five, or finishing it, so a task and its steps are never counted twice. */
export function movesOf(t: Task): Move[] {
  const days = new Map<string, Move>(), on = (date: string) => { let m = days.get(date); if (!m) days.set(date, m = { task: t, date, steps: [], finished: false }); return m }
  for (const s of doneSteps(t)) if (s.on) on(s.on).steps.push(s.text)
  if (t.status === 'done' && t.completedAt !== null) on(ymd(t.completedAt)).finished = true
  return [...days.values()]
}
/** Tasks moved forward by a step that day and not finished that day. */
export const steppedOn = (tasks: Task[], date: string): Move[] => tasks.flatMap(movesOf).filter((m) => m.date === date && !m.finished).sort((a, b) => a.task.createdAt - b.task.createdAt)
