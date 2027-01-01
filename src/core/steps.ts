// The tiny steps of a task: what is left, what was done, and on which day. Pure.
import { ymd } from './dates.ts'
import type { Sub, Task } from './types.ts'

export const STEPS_MAX = 40, DONE_MAX = 100
export interface DoneStep { text: string; /** The day it was done, or '' for steps from before 0.21. */ on: string }
type Steps = Pick<Task, 'step' | 'steps'> & { did?: string[]; didOn?: string[] }
export const leftSteps = (t: Steps): string[] => [...(t.step ? [t.step] : []), ...(t.steps ?? [])]
export const doneSteps = (t: Steps): DoneStep[] => { const did = t.did ?? [], skip = did.length - (t.didOn?.length ?? 0); return did.map((text, n) => ({ text, on: t.didOn?.[n - skip] ?? '' })) }
export const putLeft = (l: string[]): Pick<Task, 'step' | 'steps'> => ({ step: l[0] ?? null, steps: l.slice(1) })
export const putDone = (l: DoneStep[]): Pick<Task, 'did' | 'didOn'> => { const x = l.slice(-DONE_MAX); return { did: x.map((s) => s.text), didOn: x.map((s) => s.on) } }

// ---- smaller to-dos under a step: two levels, so a to-do can sit under a part of a subtask, and no deeper
export const SUBS_MAX = 30, LEVELS = 2
type Held = Pick<Task, 'subs'>
export const subsOf = (t: Held, step: string): Sub[] => t.subs?.find((x) => x.of === step)?.list ?? []
export const putSubs = (t: Held, step: string, list: Sub[]): Pick<Task, 'subs'> => ({ subs: [...(t.subs ?? []).filter((x) => x.of !== step), ...(list.length ? [{ of: step, list }] : [])] })
/** Changes the list at a place: the to-dos of the step itself, or of the one at `path[0]` under it. */
export function within(list: Sub[], path: number[], fn: (l: Sub[]) => Sub[]): Sub[] { if (!path.length) return fn(list); const [n, ...rest] = path; return list.map((x, k) => { if (k !== n) return x; const { subs: _, ...bare } = x, subs = within(x.subs ?? [], rest, fn); return subs.length ? { ...bare, subs } : bare }) }
/** When steps are worded anew in place, what was under each one stays under it. */
export function keepSubs(was: Steps & Held, next: Steps & Held): Pick<Task, 'subs'> {
  const a = leftSteps(was), b = leftSteps(next); if (!was.subs?.length || a.length !== b.length) return { ...(was.subs && { subs: was.subs }) }
  const still = new Set([...b, ...(next.did ?? [])]); return { subs: was.subs.map((x) => { const n = a.indexOf(x.of), to = b[n]; return n >= 0 && to && !still.has(x.of) && !was.subs!.some((y) => y.of === to) ? { ...x, of: to } : x }) }
}
/** All the same to-dos, none of them done: for a task that comes round again. */
export const undone = (list: Sub[]): Sub[] => list.map((x) => ({ text: x.text, ...(x.subs && { subs: undone(x.subs) }) }))
export const readSubs = (v: unknown, word: (v: unknown) => string, day: (v: unknown) => boolean, level = 1): Sub[] => (Array.isArray(v) ? v : []).slice(0, SUBS_MAX).flatMap((x: Partial<Sub> | null): Sub[] => { const t = word(x?.text); if (!t) return []; const subs = level < LEVELS ? readSubs(x!.subs, word, day, level + 1) : []; return [{ text: t, ...(day(x!.on) && { on: x!.on! }), ...(subs.length && { subs }) }] })
/** The smallest thing to do next inside a step, or null when it has nothing smaller left. */
export const smallest = (t: Held, step: string | null): string | null => { const into = (l: Sub[]): string | null => { const x = l.find((y) => !y.on); return x ? into(x.subs ?? []) ?? x.text : null }; return step ? into(subsOf(t, step)) : null }
/** What was done on each day, named once by the biggest part: if a to-do was finished that day, the ones under it that day go without saying. */
function dated(list: Sub[], over: string, put: (date: string, text: string) => void) { for (const x of list) { if (x.on && x.on !== over) put(x.on, x.text); dated(x.subs ?? [], x.on || over, put) } }

export interface Move { task: Task; date: string; /** The steps of that day. */ steps: string[]; finished: boolean }
/** The days a task was moved forward. Each day counts once, whether that was one step, five, or finishing it, so a task and its steps are never counted twice. */
export function movesOf(t: Task): Move[] {
  const days = new Map<string, Move>(), on = (date: string) => { let m = days.get(date); if (!m) days.set(date, m = { task: t, date, steps: [], finished: false }); return m }
  const done = doneSteps(t), here = new Set([...leftSteps(t), ...done.map((s) => s.text)]); for (const s of done) if (s.on) on(s.on).steps.push(s.text)
  for (const x of t.subs ?? []) if (here.has(x.of)) dated(x.list, done.find((s) => s.text === x.of)?.on ?? '', (date, text) => on(date).steps.push(text))
  if (t.status === 'done' && t.completedAt !== null) on(ymd(t.completedAt)).finished = true
  return [...days.values()]
}
/** Tasks moved forward by a step that day and not finished that day. */
export const steppedOn = (tasks: Task[], date: string): Move[] => tasks.flatMap(movesOf).filter((m) => m.date === date && !m.finished).sort((a, b) => a.task.createdAt - b.task.createdAt)
