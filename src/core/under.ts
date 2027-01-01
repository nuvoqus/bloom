// Putting tasks that already exist under another one, as its subtasks. Pure.
import { ymd } from './dates.ts'
import { DONE_MAX, type DoneStep, doneSteps, leftSteps, LEVELS, putDone, putLeft, putSubs, STEPS_MAX, SUBS_MAX, subsOf } from './steps.ts'
import type { Sub, Task } from './types.ts'

const depth = (l: Sub[]): number => (l.length ? 1 + Math.max(...l.map((x) => depth(x.subs ?? []))) : 0)
/** A subtask has no due day, repeat or project of its own, so a task that needs one of those stays a task. Nothing urgent can disappear into a list. */
export const canGoUnder = (t: Task, to: Task, liveId: string | null = null): boolean => t.id !== to.id && t.status !== 'dropped' && t.id !== liveId && !t.assessmentId && !t.withWho && (!t.itemId || t.itemId === to.itemId)
  && (t.status === 'done' || (!t.due && !t.repeat && !t.wakes && !t.after)) && leftSteps(t).length + doneSteps(t).length <= SUBS_MAX && (t.subs ?? []).every((s) => depth(s.list) < LEVELS)
export const canHold = (t: Task) => t.status === 'open' && (!t.kind || t.kind === 'task')

/** The task with the others under it. Each keeps the day it was done and its own small steps, and its notes join the notes. What does not fit is left alone. */
export function putUnder(to: Task, kids: Task[], noteMax: number): { task: Task; moved: string[] } {
  let task = to; const moved: string[] = []
  for (const k of kids) {
    const left = leftSteps(task), done = doneSteps(task), names = new Set([...left, ...done.map((s) => s.text)]); let name = k.title; for (let n = 2; names.has(name); n++) name = `${k.title.slice(0, 190)} (${n})`
    const words = [k.note, k.leftOff].filter((x) => x.trim()).join('\n'), note = words ? [task.note, `${name}: ${words}`].filter(Boolean).join('\n\n') : task.note
    if ((k.status === 'done' ? done.length >= DONE_MAX : left.length >= STEPS_MAX) || note.length > noteMax) continue
    const last = ymd(k.completedAt ?? k.updatedAt), list: Sub[] = [...doneSteps(k).map((s) => ({ ...s, on: s.on || last })), ...leftSteps(k).map((text): DoneStep => ({ text, on: '' }))].map(({ text, on }) => { const subs = subsOf(k, text); return { text, ...(on && { on }), ...(subs.length && { subs }) } })
    const at = k.status === 'done' ? { ...putLeft(left), ...putDone([...done, { text: name, on: last }].sort((a, b) => a.on.localeCompare(b.on))) } : { ...putLeft([...left, name]) }
    task = { ...task, ...at, note, ...(list.length && putSubs(task, name, list)) }; moved.push(k.id)
  }
  return { task, moved }
}
/** A day with many parts, said in one breath. */
export const sayParts = (steps: string[]) => (steps.length <= 3 ? steps.join(', ') : `${steps.length} subtasks`)
