// The tiny step a task shows now: the person's own words first, then a rule's guess, never one that is already done.
import type { Task } from '../core/types.ts'
import { shrink } from './shrink.ts'

export interface Tiny { step: string | null; /** Why there is none. */ why: 'medical' | 'ask' | null }
export function tinyStep(t: Task): Tiny {
  if (t.step) return { step: t.step, why: null }
  const r = shrink(t.title, 'normal')
  if (r.result === 'step' && !t.did?.length) return { step: r.step, why: null }
  return { step: null, why: r.result === 'medical' ? 'medical' : 'ask' }
}
/** Where a list of tiny steps stands. of counts done, current and planned ones. */
export const progress = (t: Task) => { const done = t.did?.length ?? 0, of = done + (t.step ? 1 : 0) + (t.steps?.length ?? 0); return { done, of, listed: of > 1 && of > done } }
/** The same step made smaller, or null when it is already as small as it gets. */
export function smaller(t: Task, step: string | null): string | null {
  const r = shrink(t.title, step ? 'smaller' : 'normal', step ?? undefined)
  return r.result === 'step' && r.step !== step ? r.step : null
}
export const MEDICAL = 'Changes to medicine are best made with a doctor or pharmacist, so there’s no step here.'
