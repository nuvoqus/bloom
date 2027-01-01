// Where something from the Inbox might belong. Plain rules on this device: a few words, and what the person sorted before. Never sent anywhere, and never acted on without a yes.
import { moduleById } from './modules.ts'
import type { Snapshot, Task, TaskKind } from './types.ts'

const HINTS: Record<string, string> = {
  home: 'clean|laundry|dishes|repair|fix|tap|bin|bins|rubbish|kitchen|bathroom|bedroom|furniture|landlord|plumber|electrician|parcel|garden|plants?|vacuum|iron|tidy',
  money: 'pay|bill|bills|rent|bank|invoice|budget|salary|refund|tax|loan|savings?|insurance|subscription',
  meals: 'cook|dinner|lunch|breakfast|groceries|recipe|supermarket|snacks?|food|milk|bread|vegetables',
  study: 'essay|assignment|exam|lecture|module|homework|coursework|revise|revision|tutor|seminar|library|campus|class',
  research: 'thesis|supervisor|dataset|experiment|literature|hypothesis|ethics|participants|proposal|dissertation',
  work: 'client|manager|meeting|boss|cv|interview|application|payslip|colleague|slides|job',
  body: 'doctor|dentist|clinic|medicine|prescription|pharmacy|blood|period|gym|run|walk|therapy|appointment|sleep',
  trips: 'flight|hotel|visa|passport|pack|suitcase|airport|train|trip|travel',
  people: 'birthday|gift|visit|mum|mom|dad|sister|brother|friend|aunt|uncle|grandma|cousin',
  create: 'paint|draw|crochet|knit|sew|music|song|photo|craft|sketch|poem',
  garden: 'podcast|article|book|video|documentary|learn',
  me: 'hair|nails|rest|shower|skincare',
}
/** The space a title plainly names, by Bloom’s own word list. */
export const hintFor = (title: string): string | null => Object.entries(HINTS).find(([, list]) => new RegExp(`\\b(?:${list})\\b`, 'i').test(title))?.[0] ?? null
const DO = /^(?:(?:i )?(?:need|have|must|should|remember|want) (?:to )?)?(?:call|ring|email|buy|pay|book|send|clean|wash|finish|write|read|fix|return|order|ask|submit|get|pick|make|renew|print|reply|apply|cancel|collect|check|take|go|plan|text|message|schedule|do|study|start|find|bring|tidy|prepare|review|sign|post|cook|practise|practice|arrange|update|visit|pack|sort|look)\b/i
const WORRY = /\b(?:worr(?:y|ied|ying)|afraid|scared|anxious|nervous|what if|dreading)\b/i, IDEA = /\b(?:idea|imagine|what about|maybe (?:i|we) could|could (?:make|build|start)|one day)\b/i
const wordsOf = (t: string) => new Set(t.toLowerCase().match(/[\p{L}]{4,}/gu) ?? [])

export interface Guess { kind: TaskKind; areaId: string | null; /** What the guess rests on, in words the person can check. */ why: string | null }
export function guessKind(t: Pick<Task, 'title' | 'kind' | 'due'>): TaskKind {
  if (t.kind) return t.kind
  if (WORRY.test(t.title)) return 'worry'
  if (IDEA.test(t.title)) return 'idea'
  return t.due || DO.test(t.title) || t.title.split(/\s+/).length <= 6 ? 'task' : 'thought'
}
export function guess(t: Task, s: Pick<Snapshot, 'tasks'>): Guess {
  const kind = guessKind(t), mine = wordsOf(t.title), seen = new Map<string, { n: number; why: string; at: number }>()
  // What the person did before counts for more than Bloom's own word list.
  for (const x of s.tasks) {
    if (x.id === t.id || !x.areaId || !moduleById(x.areaId)) continue
    const same = [...wordsOf(x.title)].filter((w) => mine.has(w)).length, had = seen.get(x.areaId)
    if (same) seen.set(x.areaId, { n: (had?.n ?? 0) + same * 2, ...(had && had.at > x.updatedAt ? { why: had.why, at: had.at } : { why: `like “${x.title.slice(0, 40)}”`, at: x.updatedAt }) })
  }
  for (const [id, list] of Object.entries(HINTS)) { const hit = t.title.match(new RegExp(`\\b(?:${list})\\b`, 'i')); if (hit) { const had = seen.get(id); seen.set(id, { n: (had?.n ?? 0) + 3, why: had?.why ?? `because it says “${hit[0].toLowerCase()}”`, at: had?.at ?? 0 }) } }
  const [best] = [...seen].sort((a, b) => b[1].n - a[1].n)
  return { kind, areaId: best?.[0] ?? null, why: best?.[1].why ?? null }
}
/** Still to sort: no space yet, and nobody has said it is fine without one. */
export const unsorted = (tasks: Task[]) => tasks.filter((t) => t.status === 'open' && !t.areaId && !t.sorted && !t.part && isDo(t)).sort((a, b) => b.createdAt - a.createdAt)
/** The Inbox holds both: things to do and things that may only be thoughts. */
export const inboxOf = (s: Pick<Snapshot, 'tasks' | 'thoughts'>) => unsorted([...s.tasks, ...(s.thoughts ?? [])])
/** Tasks kept on purpose without a space or a part. */
export const kept = (tasks: Task[]) => tasks.filter((t) => t.status === 'open' && !t.areaId && t.sorted && isDo(t) && (!t.part || t.part === 'none')).sort((a, b) => b.updatedAt - a.updatedAt)
export const isDo = (t: Pick<Task, 'kind'>) => !t.kind || t.kind === 'task'
/** Nobody has touched it since it was written down: no space, day, part, step or anything else that only a task has. */
const bare = (t: Task) => t.status === 'open' && !t.kind && !t.areaId && !t.sorted && !t.part && !t.anchorDate && !t.due && !t.aim && !t.itemId && !t.assessmentId && !t.step && !t.steps?.length && !t.did?.length && !t.repeat && !t.wakes && !t.withWho && !t.star && !t.role
/** A task, not a thought. What the person called a thought, idea, worry or note never is. Something just written down that reads like a thought is not one either, until it is sorted. */
export const isTask = (t: Task) => isDo(t) && !(bare(t) && guessKind(t) !== 'task')
/** Two lists out of one: what there is to do, and what was only on the mind. `held` are ones already in use today, which stay where they are. */
export function parted(all: Task[], held: (id: string) => boolean = () => false): { tasks: Task[]; thoughts: Task[] } {
  const tasks: Task[] = [], thoughts: Task[] = []; for (const t of all) (isTask(t) || held(t.id) ? tasks : thoughts).push(t); return { tasks, thoughts }
}
/** The brain dump, newest first. Something ticked off before is a thought again. */
export const dumped = (thoughts: Task[]) => thoughts.filter((t) => t.kind && t.status !== 'dropped').sort((a, b) => b.createdAt - a.createdAt)
/** Two months without a touch, no day on it, nothing waiting on it. */
export const oldOnes = (tasks: Task[], now: number) => unsorted(tasks).filter((t) => now - t.updatedAt > 60 * 86_400_000 && !t.due && !t.anchorDate && !t.repeat && !t.withWho)
