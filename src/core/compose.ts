// Builds the Today workspace from approved blocks. Pure and rule-based: the same day always gives the same screen.
// The header, "What do you want from today?", the weather and the main menu never move. Only the blocks below them do.
import type { AnchorView, Block, BlockId, BlockVariant, Day, Intent, Snapshot, Task } from './types.ts'
import { addDays, DAY } from './dates.ts'
import { coming } from './study.ts'
import { dosesOn } from './health.ts'
import { safe } from './money.ts'
import { asleep, doable, freeNow, upNext } from './day.ts'

export interface BlockDef { id: BlockId; name: string; about: string; variants: BlockVariant[]; canPin: boolean }
/** The only things Today can be made of. */
export const BLOCKS: BlockDef[] = [
  { id: 'due', name: 'Coming up', about: 'Shown when something is due or booked soon', variants: ['list'], canPin: false },
  { id: 'meds', name: 'Medicine today', about: 'Always shown while a dose is waiting to be ticked', variants: ['list'], canPin: false },
  { id: 'money', name: 'Money today', about: 'What is good to spend, and a quick way to add spending', variants: ['list'], canPin: true },
  { id: 'checkin', name: 'Check-in', about: 'How you are, in a few taps. Skip it any time', variants: ['list'], canPin: true },
  { id: 'anchors', name: 'Next up', about: 'Always shown', variants: ['cards', 'single', 'clock'], canPin: false },
  { id: 'basics', name: 'Essentials', about: 'Food, water, rest', variants: ['list'], canPin: true },
  { id: 'budget', name: 'Time bar', about: 'How full today is, in minutes', variants: ['list'], canPin: true },
  { id: 'capture', name: 'Brain dump', about: 'Get it out of your head', variants: ['list'], canPin: true },
  { id: 'study', name: 'Study', about: 'Assignments and the next step of each', variants: ['cards', 'single', 'timeline', 'recover'], canPin: true },
  { id: 'ideas', name: 'Latest thoughts', about: 'What you saved last', variants: ['list'], canPin: true },
  { id: 'small', name: 'Small jobs', about: 'Fifteen minutes or less, or whatever fits your free time', variants: ['list'], canPin: true },
  { id: 'triage', name: 'Does this still matter?', about: 'Sort a long list, one thing at a time', variants: ['list'], canPin: true },
  { id: 'garden', name: 'Habit garden', about: 'A tap each time. Gaps cost nothing', variants: ['list'], canPin: true },
  { id: 'lately', name: 'Finished lately', about: 'Things you did this week', variants: ['list'], canPin: true },
]
export const blockById = (id: string) => BLOCKS.find((b) => b.id === id)

export const INTENTS: { id: Intent; label: string; why: string; blocks: BlockId[]; view: BlockVariant; study?: BlockVariant }[] = [
  { id: 'plan', label: 'Plan my day', why: 'your whole day, because you chose Plan my day', blocks: ['anchors'], view: 'cards' },
  { id: 'start', label: 'Help me start', why: 'one thing at a time, because you chose Help me start', blocks: ['anchors'], view: 'single' },
  { id: 'focus', label: 'Focus', why: 'your tasks along the clock, because you chose Focus', blocks: ['anchors'], view: 'clock' },
  { id: 'create', label: 'Explore ideas', why: 'your thoughts first, because you chose Explore ideas', blocks: ['capture', 'ideas', 'anchors'], view: 'cards' },
  { id: 'admin', label: 'Sort life admin', why: 'small jobs first, because you chose Sort life admin', blocks: ['small', 'money', 'anchors'], view: 'cards' },
  { id: 'study', label: 'Study', why: 'your assignments, because you chose Study', blocks: ['study', 'anchors'], view: 'cards', study: 'cards' },
  { id: 'catchup', label: 'Catch up on study', why: 'the nearest deadlines and a fresh plan, because you chose Catch up on study', blocks: ['study', 'anchors'], view: 'single', study: 'recover' },
  { id: 'sort', label: 'Make my list smaller', why: 'one thing to sort at a time, because you chose Make my list smaller', blocks: ['triage', 'anchors'], view: 'single' },
  { id: 'slow', label: 'Take it slowly', why: 'a soft start, because you chose Take it slowly', blocks: ['checkin', 'basics', 'anchors', 'ideas'], view: 'single' },
  { id: 'reflect', label: 'Look back', why: 'what you have done, because you chose Look back', blocks: ['lately', 'capture', 'anchors'], view: 'cards' },
]

/** Due today, tomorrow, or in the past week and still open. Nothing may hide these. */
export const dueSoon = (tasks: Task[], today: string) =>
  tasks.filter((t) => t.status === 'open' && t.due !== null && t.due <= addDays(today, 1)).sort((a, b) => a.due!.localeCompare(b.due!) || a.createdAt - b.createdAt)

/** Open things nobody has looked at for a week, longest wait first. Due things and today's Anchors are already on screen. */
export const toSort = (tasks: Task[], today: string, now: number) => {
  const due = dueSoon(tasks, today)
  return tasks.filter((t) => t.status === 'open' && doable(t) && !asleep(t, today) && !t.assessmentId && t.anchorDate !== today && !due.includes(t) && (now - t.updatedAt >= 7 * DAY || t.updatedAt === t.createdAt)).sort((a, b) => a.updatedAt - b.updatedAt || a.createdAt - b.createdAt)
}
/** Short things, or what fits the free time the person gave. */
export const fits = (tasks: Task[], today: string, free: number | null) => {
  const due = dueSoon(tasks, today)
  return upNext(tasks).filter((t) => t.status === 'open' && doable(t) && !asleep(t, today) && t.minutes <= (free ?? 15) && t.anchorDate !== today && !due.includes(t)).sort((a, b) => a.minutes - b.minutes || a.createdAt - b.createdAt)
}

/** Drops anything that is not an approved block or variant, so a saved or imported layout can never break the screen. */
export function validBlocks(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return []
  const out: Block[] = []
  for (const r of raw as { id?: unknown; variant?: unknown }[]) {
    const def = blockById(String(r?.id)); if (!def || out.some((b) => b.id === def.id)) continue
    out.push({ id: def.id, variant: def.variants.includes(r.variant as BlockVariant) ? (r.variant as BlockVariant) : def.variants[0]! })
  }
  return out
}

export interface Workspace { blocks: Block[]; why: string }
export function compose(s: Snapshot, day: Day, today: string, tools: { budget: boolean; body?: boolean; money?: boolean; now: number }): Workspace {
  const p = s.prefs, low = day.energy === 'low', scattered = day.attention === 'scattered', focused = day.attention === 'focused', free = freeNow(day, tools.now)
  const intent = INTENTS.find((i) => i.id === day.intent) ?? INTENTS[0]!
  const view = (auto: BlockVariant): BlockVariant => (p.anchorView === 'auto' ? auto : (p.anchorView satisfies Exclude<AnchorView, 'auto'>))
  const variantOf = (id: BlockId): BlockVariant => id === 'anchors' ? view(low || scattered ? 'single' : intent.view)
    : id === 'study' ? (intent.study === 'recover' ? 'recover' : low || scattered ? 'single' : p.studyView === 'auto' ? 'cards' : p.studyView) : 'list'
  let blocks: Block[], why: string
  if (day.survival) { blocks = [{ id: 'basics', variant: 'list' }, { id: 'anchors', variant: view('cards') }]; why = 'only the essentials, because Survival mode is on' }
  else if (p.lockedLayout) { blocks = validBlocks(p.lockedLayout); why = 'the layout you locked' }
  else {
    let ids = [...intent.blocks]
    if (scattered && !ids.includes('capture')) ids.push('capture')
    if (focused) ids = ids.filter((b, i) => i === 0 || b === 'anchors')
    if (free !== null) ids = ['small', ...ids.filter((b) => b !== 'small')]
    blocks = ids.map((id) => ({ id, variant: variantOf(id) }))
    why = low ? 'less today, because your head is misty' : scattered ? 'one thing and a place for stray thoughts, because your attention is scattered' : focused ? 'no extras, because you are locked in' : day.intent ? intent.why : 'your usual day'
    if (free !== null) why = `what fits in ${free} minutes first, then ${why}`
  }
  if (!tools.budget) blocks = blocks.filter((b) => b.id !== 'budget')
  if (!tools.body) blocks = blocks.filter((b) => b.id !== 'checkin')
  const cash = !!tools.money && safe(s, today) !== null
  if (!cash) blocks = blocks.filter((b) => b.id !== 'money')
  const grows = s.items.some((i) => i.kind === 'habit' && i.state === 'on')
  // Pins come first, in the order they were pinned, and stay whatever the day is like.
  const pins = p.pins.map(blockById).filter((b) => b?.canPin && (b.id !== 'money' || cash) && (b.id !== 'garden' || grows)).map((b): Block => ({ id: b!.id, variant: variantOf(b!.id) }))
  blocks = [...pins, ...blocks.filter((b) => !pins.some((x) => x.id === b.id))]
  // Three promises hold in every layout: today's Anchors are here, and so are waiting medicines and anything due.
  if (!blocks.some((b) => b.id === 'anchors')) blocks.push({ id: 'anchors', variant: view('cards') })
  blocks = blocks.filter((b) => b.id !== 'due' && b.id !== 'meds')
  if (dosesOn(s, today).some((d) => !d.taken)) blocks.unshift({ id: 'meds', variant: 'list' })
  if (coming(s, today).length) blocks.unshift({ id: 'due', variant: 'list' })
  return { blocks, why }
}
