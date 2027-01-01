import { grownFrom, linesOf, onlyWho } from './become.ts'
import type { CoursePart, Track } from './types.ts'
import type { AreaSet, DayBlock, Role, Card, How, Item, AnchorView, Assessment, Attention, CheckIn, HealthPrefs, LabResult, Med, Question, Course, EventRow, StillPrefs, StudyView, Block, BlockId, Day, Energy, Intent, Prefs, Session, Sub, Task, TaskKind, VoiceRow } from './types.ts'
import { db, freshPrefs } from './db.ts'
import { isDo } from './guess.ts'
import { change, showGrew, type Writer } from './change.ts'
import { addDays, dayWords, daysBetween, fromYmd, nextRepeat, ymd } from './dates.ts'
import { cleanTags, countWords, circles, nextGap, pageOf, readCards, type Recall } from './items.ts'
import { COUNT_MAX } from './habits.ts'
import { TOOK_MAX, tookMinutes } from './honest.ts'
import { type DoneStep, doneSteps, keepSubs, leftSteps, LEVELS, putDone, putLeft, putSubs, STEPS_MAX, SUBS_MAX, subsOf, undone, within } from './steps.ts'
import { validProud } from './jar.ts'
import { asCertificate, HOURS_MAX, PARTS_MAX, type Row, settle, trackOf } from './learn.ts'
import { sameThing, shoppingIn } from './meals.ts'
import { planDay } from './plans.ts'
import { inOrder, keepOrder, moved, validOrder } from './order.ts'
import { CHAPTERS_MAX, chaptersOf, COVER_MAX, type GENRES, validGoals } from './books.ts'
import { areaOfTask, areasOf, grewBy, pageFor, validWheel, type Area } from './wheel.ts'
import { validBlocksOfDay } from './blocks.ts'
import { firstState, kindById } from './kinds.ts'
import { isBirthday, MOMENTS, readMoment } from './people.ts'
import { canGoUnder, canHold, putUnder } from './under.ts'
import { MANUAL, manualId } from './joys.ts'
import { sameSource, type Source } from './cite.ts'
import { AWAY, backAgain, carryOn, countedTo, ranMs, type Ask } from './still.ts'
import { anchorsOn, blankDay, capOf, DECK, deckOf, leftOf, NOTE_MAX, OPEN_MIN, ROOM_MAX, TIMER_MAX, timerLength } from './day.ts'
import { blankCheckIn, doseId, isBlank } from './health.ts'
import { blockById, INTENTS } from './compose.ts'
import { moduleById } from './modules.ts'
import { playerFor } from './music.ts'
import { spread } from './study.ts'
import type { Offer } from './shape.ts'
import { device, setDevice } from './device.ts'
import { vetted } from '../safety/index.ts'

const uid = () => crypto.randomUUID()
const tidy = (s: string, max = 200) => s.replace(/\s+/g, ' ').trim().slice(0, max)
const day = (id: string): PromiseLike<Day> => db.days.get(id).then((d) => ({ ...blankDay(id), ...d }))
const task = (id: string): PromiseLike<Task> => db.tasks.get(id).then((t) => { if (!t) throw new Error('That task is not here any more.'); return t })

/** The day already holds as many Anchors as its weather allows. */
export class DayFull extends Error { constructor(readonly cap: number) { super(cap === 1 ? 'Today holds one. Move one out first, or adjust today.' : `Today holds ${cap}. Move one out first, or adjust today.`) } }

async function roomOn(date: string, except?: string) {
  const all = anchorsOn(await db.tasks.where('anchorDate').equals(date).toArray(), date).filter((t) => t.id !== except && isDo(t))
  const cap = capOf(await db.days.get(date))
  // Two taps in the same millisecond must still keep their order.
  const next = (now: number) => Math.max(now, ...all.map((t) => t.anchoredAt + 1))
  return { full: all.length >= cap, cap, next }
}
/** A page opens by itself when something is put on it. */
async function openPage(w: Writer, areaId: string | null, now: number) {
  const m = moduleById(areaId); if (!m || m.kind !== 'page') return
  const row = await db.modules.get(m.id)
  if ((row?.size ?? (m.starts === 'open' ? 'simple' : 'tucked')) === 'tucked') await w.put('modules', { ...row, id: m.id, size: 'simple', changedAt: now })
}

/** Keeps a short, plain record of layout changes. Task words never go in it. */
const note = (w: Writer, text: string, at = Date.now()) => w.put('history', { id: uid(), at, text })

const sayPlan = (day: string | null, now: number) => `Planned for ${planDay({ aim: day } as Task, ymd(now)).replace(/^(?:Someday|Today|Tomorrow)$/, (x) => x.toLowerCase())}`
export interface NewTask { title: string; areaId?: string | null; minutes?: number; due?: string | null; anchorDate?: string | null; step?: string | null; note?: string; assessmentId?: string | null; aim?: string | null; kind?: TaskKind | null; itemId?: string | null; sorted?: boolean; part?: string; plan?: true; /** Already done, on this day. */ doneOn?: string }
/** Long speech or a pasted paragraph: a short name from its beginning, with every word kept in the note. */
function nameLong(line: string): { title: string; note: string } {
  if (line.length <= 200) return { title: line, note: '' }
  const first = /^.{12,120}?[.!?](?=\s)/.exec(line)?.[0]
  return { title: first ?? `${line.slice(0, 100).replace(/\s+\S*$/, '')}…`, note: line }
}
/** One line is one task. A pasted list becomes one task per line. Something the person calls a thought, idea, worry or note stays in one piece. */
export async function capture(text: string, more: Omit<NewTask, 'title'> = {}, now = Date.now()): Promise<Task[]> {
  const whole = !!more.kind && more.kind !== 'task' && !more.doneOn, titles = (whole ? [text] : text.split(/\n/)).map((x) => tidy(x, NOTE_MAX)).filter(Boolean).slice(0, 50).map((x) => (whole ? { ...nameLong(x), ...(/\n/.test(text.trim()) ? { note: text.trim().slice(0, NOTE_MAX) } : {}) } : nameLong(x)))
  if (!titles.length) return []
  return vetted([text], () => change((made: Task[]) => (made.length > 1 ? `Saved ${made.length} things` : whole ? 'In your brain dump' : more.doneOn ? `Logged as done ${dayWords(more.doneOn, ymd(now))}` : more.anchorDate ? 'Added to today' : more.plan ? sayPlan(more.aim ?? null, now) : 'Saved'), async (w) => {
    const out: Task[] = [], p = await prefs(), base = p.timerByHand ? p.timerMin : 15, known = more.minutes === undefined ? (await db.tasks.toArray()).filter((t) => t.usual) : []
    for (const [i, { title, note: rest }] of titles.entries()) {
      let at = now + i
      if (more.anchorDate) { const r = await roomOn(more.anchorDate); if (r.full) throw new DayFull(r.cap); at = r.next(at) }
      const usual = known.filter((t) => t.title.toLowerCase() === title.toLowerCase()).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.usual ?? base
      const t: Task = { id: uid(), title, step: more.step ?? null, note: [more.note, rest].filter(Boolean).join('\n').slice(0, NOTE_MAX), areaId: more.areaId ?? null, status: 'open', minutes: more.minutes ?? usual, due: more.due ?? null, anchorDate: more.anchorDate ?? null, anchoredAt: at, createdAt: now + i, updatedAt: now + i, completedAt: null, assessmentId: more.assessmentId ?? null, aim: more.aim ?? null, leftOff: '', leftAt: null, kind: more.kind ?? null, did: [], steps: [], itemId: more.itemId ?? null, repeat: null, wakes: null, after: null, star: false, ...(more.sorted && { sorted: true }), ...(more.part && { part: more.part }), ...(more.plan && { plan: true }) }
      await w.put('tasks', more.doneOn ? { ...t, status: 'done', ...doneAt(more.doneOn, now) } : t); out.push(t)
    }
    await openPage(w, more.areaId ?? null, now)
    return out
  }))
}

export type TaskEdit = Partial<Pick<Task, 'title' | 'step' | 'note' | 'areaId' | 'minutes' | 'due' | 'aim' | 'kind' | 'steps' | 'repeat' | 'wakes' | 'after' | 'star' | 'sorted' | 'plan'>>
export async function editTask(id: string, p: TaskEdit, now = Date.now()) {
  const next: TaskEdit = { ...p }
  if (p.title !== undefined) { next.title = tidy(p.title); if (!next.title) return }
  if (p.step !== undefined) next.step = p.step ? tidy(p.step) || null : null
  if (p.steps) { const all = [...(p.step === undefined ? [] : [p.step ?? '']), ...p.steps].map((x) => tidy(x)).filter(Boolean).slice(0, 40); if (p.step !== undefined) next.step = all.shift() ?? null; next.steps = all }
  if (p.note !== undefined) next.note = p.note.trim().slice(0, NOTE_MAX)
  if (p.minutes !== undefined) next.minutes = Math.min(TIMER_MAX, Math.max(1, Math.round(p.minutes) || 15))
  await vetted([next.title, next.step, next.note, ...(next.steps ?? [])], () => change('Changed', async (w) => {
    const had = await task(id), t = { ...had, ...next, ...keepSubs(had, { ...had, ...next }), updatedAt: now }
    if (t.wakes && t.due && t.wakes > t.due) t.wakes = t.due
    // A space chosen by hand says which part of life it is, so an older answer goes.
    if (p.areaId && p.areaId !== had.areaId) delete t.part
    if (next.after && circles(await db.tasks.toArray(), id, next.after)) throw new Error('circle')
    await w.put('tasks', t); if (p.areaId) await openPage(w, p.areaId, now)
  }))
}

export const setAnchor = (id: string, date = ymd(), now = Date.now()) => change('Added to today', async (w) => {
  const t = await task(id); if (t.anchorDate === date && t.status !== 'dropped') return
  const r = await roomOn(date, id); if (r.full) throw new DayFull(r.cap)
  await w.put('tasks', { ...t, status: 'open', completedAt: null, anchorDate: date, anchoredAt: r.next(now), updatedAt: now })
  await dealt(w, date, [id])
})
export const letWait = (id: string, now = Date.now()) => change('Not today. It’s kept in My Life.', async (w) => { await w.put('tasks', { ...(await task(id)), anchorDate: null, updatedAt: now }); const p = await prefs(); if (p.nowTaskId === id) await w.put('prefs', { ...p, nowTaskId: null }); await dealt(w, ymd(now), [id]) })

const ended = (s: Session, outcome: 'done' | 'stopped', now: number, at = now): Session =>
  ({ ...s, outcome, endedAt: at, ranMin: Math.max(0, Math.round((s.plannedMin * 60_000 - leftOf(s, now)) / 6000) / 10) })
const live = () => db.sessions.where('outcome').equals('live').first()

const asDone = (date: string, now: number) => (date > ymd(now) ? ymd(now) : date)
/** The hour is not known for a day gone by, so it is noon, and marked so that nothing is read from it. */
const doneAt = (date: string, now: number): Pick<Task, 'completedAt' | 'noHour'> => (asDone(date, now) === ymd(now) ? { completedAt: now, noHour: false } : { completedAt: fromYmd(date).getTime(), noHour: true })
/** It no longer takes up room on today when it was done before. */
const onThatDay = (t: Task, did: string, now: number): Partial<Task> => (t.anchorDate === ymd(now) && did < ymd(now) ? { anchorDate: did } : {})
/** The next copy of a repeating task. It sleeps until it is close, so the list does not fill up with the future. */
function again(t: Task, now: number, did = ymd(now)): Task {
  const today = ymd(now), day = nextRepeat(t.due ?? did, t.repeat!, t.due ? today : did), lead = { day: 0, week: 1, fortnight: 2, month: 5, quarter: 10, year: 21 }[t.repeat!], wakes = t.due ? addDays(day, -lead) : day
  const { took: _, ...rest } = t
  return { ...rest, id: uid(), status: 'open', due: t.due ? day : null, wakes: wakes > today ? wakes : null, anchorDate: null, aim: null, leftOff: '', leftAt: null, completedAt: null, after: null, copyId: null, ...fresh(t), createdAt: now, updatedAt: now }
}
/** A repeating task starts its list of tiny steps from the top each time. */
const fresh = (t: Task) => { const all = [...(t.did ?? []), ...(t.step ? [t.step] : []), ...(t.steps ?? [])]; return { step: all[0] ?? null, steps: all.slice(1), did: [], didOn: [], ...(t.subs && { subs: t.subs.map((x) => ({ of: x.of, list: undone(x.list) })) }) } }
/** Every way of finishing a task comes through here, so a repeating one always gets its next copy, and only one. Answers with when it comes back. */
async function finish(w: Writer, id: string, now: number, did = ymd(now)): Promise<string | null> {
  const t = await task(id), next = t.repeat && t.status === 'open' ? again(t, now, did) : null, when = doneAt(did, now)
  await w.put('tasks', { ...t, status: 'done', repeat: next ? null : t.repeat, ...(next && { copyId: next.id, repeated: t.repeat }), ...onThatDay(t, did, now), ...when, updatedAt: now })
  if (!next) return null
  await w.put('tasks', next); const n = daysBetween(ymd(now), next.due ?? next.wakes ?? ymd(now)); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`
}
/** Opening a finished task again takes back the copy made for next time, unless that one has been touched since. */
async function openAgain(w: Writer, t: Task, now: number, p: Partial<Task> = {}) {
  const copy = t.copyId ? await db.tasks.get(t.copyId) : undefined, back = !!copy && copy.status === 'open' && copy.updatedAt === copy.createdAt && copy.anchorDate === null
  if (back) await w.remove('tasks', copy.id)
  await w.put('tasks', { ...t, ...p, status: 'open', completedAt: null, ...(back && { repeat: t.repeated ?? null, copyId: null }), updatedAt: now })
}
/** Finished on a day gone by, by the person's word. Later than today is taken as today. */
export const doneOn = (id: string, date: string, now = Date.now()) => feeding(now, () => change((back: string | null) => `Done ${dayWords(asDone(date, now), ymd(now))}.${back ? ` It comes back ${back}.` : ''}`, async (w) => {
  const t = await task(id), did = asDone(date, now)
  if (t.status === 'open') { const s = await live(); if (s?.taskId === id) { await w.put('sessions', { ...ended(s, 'done', now), how: 'all' }); await rested(w) } return finish(w, id, now, did) }
  if (t.status !== 'done') return null
  await w.put('tasks', { ...t, ...onThatDay(t, did, now), ...doneAt(did, now), updatedAt: now })
  // The copy made for next time moves along, unless it has been touched.
  const copy = t.copyId && t.repeated ? await db.tasks.get(t.copyId) : undefined
  if (copy?.status === 'open' && copy.updatedAt === copy.createdAt) { const { due, wakes } = again({ ...t, repeat: t.repeated! }, now, did); await w.put('tasks', { ...copy, due, wakes }) }
  return null
}))
/** Does it, then says which part of life got more from it. */
async function feeding<T>(now: number, work: () => Promise<T>): Promise<T> {
  const look = async () => { const [tasks, items, ticks, sessions, courses] = await Promise.all([db.tasks.toArray(), db.items.toArray(), db.ticks.toArray(), db.sessions.toArray(), db.courses.toArray()]); return { tasks, items, ticks, sessions, courses } }
  const was = await look(), out = await work(), g = grewBy(was, await look(), (await prefs()).wheel, now); if (g) showGrew(g); return out
}
const doneNote = (back: string | null) => (back ? `Done. Sticker added. It comes back ${back}.` : 'Done. Sticker added.')
export const complete = (id: string, now = Date.now()) => feeding(now, () => change(doneNote, async (w) => {
  const back = await finish(w, id, now), s = await live(); if (s?.taskId === id) { await w.put('sessions', { ...ended(s, 'done', now), how: 'all' }); await rested(w) }
  return back
}))
/** This time does not matter; the next one still comes. */
export const skipOnce = (id: string, now = Date.now()) => change('Skipped. The next one still comes.', async (w) => { const t = await task(id); if (!t.repeat) return; await w.put('tasks', { ...again(t, now), id: t.id, createdAt: t.createdAt }) })
export const reopen = (id: string, now = Date.now()) => change('Open again', async (w) => {
  const t = await task(id); await openAgain(w, t, now, { minutes: t.usual ?? t.minutes })
})
/** Really deletes a task: the words, its timer records and its place in any plan. Undo brings all of it back. */
export const remove = (id: string) => change('Deleted', async (w) => {
  const t = await task(id), p = await prefs()
  for (const s of await db.sessions.where('taskId').equals(t.id).toArray()) await w.remove('sessions', s.id)
  for (const d of await db.days.toArray()) if (d.plan?.includes(id)) await w.put('days', { ...d, plan: d.plan.filter((x) => x !== id), dealt: (d.dealt ?? []).filter((x) => x !== id) })
  if (p.nowTaskId === id) await w.put('prefs', { ...p, nowTaskId: null })
  await w.remove('tasks', id)
})
/** Reset's "Clear today": the day starts again from blank. Tasks go to My Life, deadlines and ticked essentials stay. Nothing is deleted. */
export const clearToday = (now = Date.now()) => change('Today is clear. Your tasks are in My Life.', async (w) => {
  const date = ymd(now), d = await day(date), s = await live(), p = await prefs()
  for (const t of await db.tasks.toArray()) if (t.status === 'open' && t.anchorDate !== null && t.anchorDate <= date) await w.put('tasks', { ...t, anchorDate: null, updatedAt: now })
  if (s) await w.put('sessions', ended(s, 'stopped', now))
  await w.put('days', { ...blankDay(date), basicsDone: d.basicsDone })
  if (p.nowTaskId) await w.put('prefs', { ...p, nowTaskId: null })
})
/** Sorting a long list: it still matters, so leave it and do not ask again for a week. */
export const keepTask = (id: string, now = Date.now()) => change('Kept for later', async (w) => w.put('tasks', { ...(await task(id)), updatedAt: now }))
/** Moves a task to a day the person chose. Their choice wins, so a full day takes it too. */
export const moveTo = (id: string, date: string, now = Date.now()) => change(date === ymd(now) ? 'Kept for today' : `Moved to ${date === addDays(ymd(now), 1) ? 'tomorrow' : fromYmd(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`, async (w) => {
  const t = await task(id), r = await roomOn(date, id); await w.put('tasks', { ...t, status: 'open', anchorDate: date, anchoredAt: r.next(now), updatedAt: now })
  await dealt(w, ymd(now), [id]); if (date > ymd(now)) await intoPlan(w, date, id)
})
/** Takes a task off every list without deleting a word of it. */
const setAside = async (w: Writer, t: Task, p: Partial<Task>, now: number) => {
  await w.put('tasks', { ...t, ...p, anchorDate: null, updatedAt: now }); await dealt(w, ymd(now), [t.id])
  const s = await live(); if (s?.taskId === t.id) await w.put('sessions', ended(s, 'stopped', now)); const had = await prefs(); if (had.nowTaskId === t.id) await w.put('prefs', { ...had, nowTaskId: null })
}
export const archive = (id: string, now = Date.now()) => change('Archived. It’s at the bottom of My Life.', async (w) => setAside(w, await task(id), { status: 'dropped' }, now))
export const unarchive = (id: string, now = Date.now()) => change('Back in My Life', async (w) => w.put('tasks', { ...(await task(id)), status: 'open', completedAt: null, updatedAt: now }))
/** Someone else has it. Bloom only notes the name; it sends nothing. */
export const handTo = (id: string, who: string, now = Date.now()) => { const name = tidy(who, 60); return vetted([name], () => change(`With ${name || 'someone else'} now`, async (w) => setAside(w, await task(id), { withWho: name || 'someone else' }, now))) }
export const takeOver = (id: string, now = Date.now()) => change('It’s yours again', async (w) => w.put('tasks', { ...(await task(id)), withWho: null, updatedAt: now }))
/** Reset: move to tomorrow, or to My Life if tomorrow is already full. */
export const toTomorrow = (id: string, now = Date.now()) => change((to: 'tomorrow' | 'vault') => (to === 'tomorrow' ? 'Moved to tomorrow' : 'Tomorrow is full, so it’s in My Life'), async (w) => {
  const t = await task(id), date = addDays(ymd(now), 1), r = await roomOn(date, id)
  await w.put('tasks', { ...t, anchorDate: r.full ? null : date, anchoredAt: r.next(now), updatedAt: now })
  if (!r.full) await intoPlan(w, date, id)
  return r.full ? 'vault' : 'tomorrow'
})

// ---- the evening plan and the morning cards
/** Marks cards as answered, if they are in that day's plan. */
const dealt = (w: Writer, date: string, ids: string[]): PromiseLike<void> => day(date).then((d) => { const more = ids.filter((id) => d.plan.includes(id) && !d.dealt.includes(id)); return more.length ? w.put('days', { ...d, dealt: [...d.dealt, ...more] }) : undefined })
const intoPlan = (w: Writer, date: string, id: string): PromiseLike<void> => day(date).then((d) => w.put('days', { ...d, plan: [...d.plan.filter((x) => x !== id), id], dealt: d.dealt.filter((x) => x !== id) }))
/** Picks a task for a day ahead. The first ones also take that day's Anchor places, so the calendar shows them. */
export const planTask = (id: string, date: string, now = Date.now()) => change(null, async (w) => {
  const t = await task(id), d = await day(date), waiting = deckOf(await db.tasks.toArray(), { ...d, survival: false })
  if (waiting.some((x) => x.id === id)) return true
  if (waiting.length >= DECK) return false
  const r = await roomOn(date, id)
  await w.put('tasks', { ...t, anchorDate: r.full ? null : date, anchoredAt: r.next(now), updatedAt: now })
  await intoPlan(w, date, id); return true
})
export const unplanTask = (id: string, date: string, now = Date.now()) => change(null, async (w) => {
  const t = await task(id), d = await day(date); if (t.anchorDate === date) await w.put('tasks', { ...t, anchorDate: null, updatedAt: now })
  await w.put('days', { ...d, plan: d.plan.filter((x) => x !== id), dealt: d.dealt.filter((x) => x !== id) })
})

// ---- the day
export const setEnergy = (energy: Energy, date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), energy, room: null, budgetMinutes: null, survival: false }))
export const setBody = (body: Energy | null, date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), body, room: null, budgetMinutes: null }))
/** The person's own number. It stands until an answer in the check-in changes. */
export const setRoom = (room: number, date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), room: Math.min(ROOM_MAX, Math.max(1, Math.round(room))), budgetMinutes: null }))
export const skipCheckIn = (date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), skipped: true }))
export const setIntent = (intent: Intent, date = ymd()) => change((t: string) => t, async (w) => { await w.put('days', { ...(await day(date)), intent }); const label = INTENTS.find((i) => i.id === intent)!.label; await note(w, `You chose ${label}`); return `Today is set to: ${label}` })
export const setAttention = (attention: Attention | null, date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), attention, room: null }))
export const setFree = (freeMin: number | null, now = Date.now(), date = ymd(now)) => change(null, async (w) => w.put('days', { ...(await day(date)), freeMin, freeUntil: freeMin ? now + freeMin * 60_000 : null }))
export const setSurvival = (on: boolean, date = ymd()) => change(on ? 'Survival mode until midnight' : 'Back to your usual day', async (w) => w.put('days', { ...(await day(date)), survival: on }))
export const setBudget = (minutes: number, date = ymd()) => change(null, async (w) => w.put('days', { ...(await day(date)), budgetMinutes: Math.min(960, Math.max(15, minutes)) }))
export const tickBasic = (id: string, date = ymd()) => change(null, async (w) => { const d = await day(date); await w.put('days', { ...d, basicsDone: d.basicsDone.includes(id) ? d.basicsDone.filter((x) => x !== id) : [...d.basicsDone, id] }) })
export async function addBasic(text: string, now = Date.now()) { const t = tidy(text, 80); if (t) await vetted([t], () => change('Added', (w) => w.put('basics', { id: uid(), text: t, order: now }))) }
export const removeBasic = (id: string) => change('Removed', (w) => w.remove('basics', id))

// ---- the timer
const prefs = (): PromiseLike<Prefs> => db.prefs.get('prefs').then((p) => ({ ...freshPrefs(), ...p }))
/** minutes = null starts a clock that counts up and has no end. */
const begin = async (w: Writer, taskId: string, length: number | null, now: number, stopAt = now) => {
  await task(taskId); const minutes = length === null ? OPEN_MIN : timerLength(length)
  for (const s of await db.sessions.where('outcome').equals('live').toArray()) await w.put('sessions', ended(s, 'stopped', stopAt))
  await w.put('sessions', { id: uid(), taskId, startedAt: now, plannedMin: minutes, endsAt: now + minutes * 60_000, leftMs: null, outcome: 'live', endedAt: null, ranMin: null, ...(length === null && { open: true }) })
  await w.put('prefs', { ...(await prefs()), nowTaskId: taskId, rest: null }); return minutes
}
export const startTimer = (taskId: string, minutes: number, now = Date.now()) => change(null, async (w) => { await begin(w, taskId, minutes, now) })
/** Running again after a pause. */
const awake = (s: Session, now: number): Session => { const { pausedAt: _, nudgeAt: __, ...rest } = s; return s.leftMs === null ? s : { ...rest, endsAt: now + s.leftMs, leftMs: null, seenAt: now } }
/** A clock that counts up from nothing. Pressing it again on the same task carries on with the one that is there. */
export const startClock = (taskId: string, now = Date.now()) => change((fresh: boolean) => (fresh ? 'Clock started' : null), async (w) => {
  const s = await live(); if (s?.taskId === taskId) { await w.put('sessions', awake(s, now)); await rested(w); return false }
  await begin(w, taskId, null, now); await onToday(w, taskId, now); return true
})
/** Time's up, but they are not done: the same timer goes on counting, with no end. Minutes since it rang count only if they are still here. */
export const countOn = (now = Date.now()) => change(null, async (w) => {
  const s = await live(); if (!s || s.open) return; const since = s.leftMs === null ? now - s.endsAt : 0, ran = ranMs(s, now) + (since > 0 && since <= AWAY ? since : 0)
  await w.put('sessions', { ...awake(s, now), open: true, plannedMin: OPEN_MIN, endsAt: now + OPEN_MIN * 60_000 - ran, seenAt: now }); await rested(w)
})
/** Puts a running clock right, for when it was started late or left on. */
export const setRan = (minutes: number, now = Date.now()) => onLive((s) => { const left = (OPEN_MIN - Math.min(TOOK_MAX, Math.max(0, Math.round(minutes) || 0))) * 60_000; return s.open ? { ...s, seenAt: now, ...(s.leftMs !== null ? { leftMs: left } : { endsAt: now + left }) } : s })
/** How long it really took, in the person's own word. null goes back to what the clocks say. */
export const setTook = (id: string, minutes: number | null, now = Date.now()) => change('Saved', async (w) => { const { took: _, ...t } = await task(id); await w.put('tasks', { ...t, ...(minutes !== null && { took: { min: Math.min(TOOK_MAX, Math.max(1, Math.round(minutes) || 1)), at: now } }), updatedAt: now }) })
/** Choosing what you are doing starts its timer, for as long as the task is thought to take. Undo is there for a slip. A timer already running for it is left alone. */
export const startNow = (taskId: string, now = Date.now()) => change((m: number) => (m ? `Timer started: ${m} minutes` : null), async (w) => {
  const s = await live(); if (s?.taskId === taskId) { await w.put('sessions', awake(s, now)); await rested(w); return 0 }
  const m = await begin(w, taskId, (await task(taskId)).minutes, now); await onToday(w, taskId, now); return m
})
const rested = async (w: Writer) => { const p = await prefs(); if (p.rest) await w.put('prefs', { ...p, rest: null }) }
/** Puts a task on today if there is room. */
const onToday = async (w: Writer, id: string, now: number) => {
  const t = await task(id), date = ymd(now), r = await roomOn(date, id); if (t.anchorDate === date) return dealt(w, date, [id]); if (r.full) return
  await dealt(w, date, [id]); await w.put('tasks', { ...t, anchorDate: date, anchoredAt: r.next(now), updatedAt: now })
}
/** Adds a task to today. Once the day holds enough, it waits under "If there's time". */
export const addToday = (id: string, now = Date.now()) => change((full: boolean) => (full ? 'Added to today, for if there’s time' : 'Added to today'), async (w) => {
  const t = await task(id), date = ymd(now), r = await roomOn(date, id)
  await w.put('tasks', { ...t, status: 'open', completedAt: null, anchorDate: r.full ? null : date, anchoredAt: r.next(now), updatedAt: now })
  if (r.full) await intoPlan(w, date, id); else await dealt(w, date, [id])
  return r.full
})
/** Puts a task on today in one of the three places. Whatever held that place by the person's word gives it up. */
export const aimToday = (id: string, role: Role, now = Date.now()) => change((full: boolean) => (full ? 'Added to today, for if there’s time' : 'Added to today'), async (w) => {
  const t = await task(id), date = ymd(now), r = await roomOn(date, id)
  for (const x of await db.tasks.toArray()) if (x.id !== id && x.status === 'open' && x.role === role && x.anchorDate === date) { const { role: _, ...rest } = x; await w.put('tasks', { ...rest, updatedAt: now }) }
  await w.put('tasks', { ...t, role, status: 'open', completedAt: null, anchorDate: r.full ? null : date, anchoredAt: t.anchorDate === date ? t.anchoredAt : r.next(now), updatedAt: now })
  if (r.full) await intoPlan(w, date, id); else await dealt(w, date, [id])
  return r.full
})
/** One tiny step is done. It is kept on the task, the task joins today, and the next step is open again. */
export const didStep = (id: string, step: string, now = Date.now()) => vetted([step], () => change('Step done. Logged today.', async (w) => {
  await onToday(w, id, now); const t = await task(id), s = tidy(step)
  await w.put('tasks', { ...t, ...putLeft(leftSteps(t).slice(t.step ? 1 : 0)), ...(s && putDone([...doneSteps(t), { text: s, on: ymd(now) }])), updatedAt: now }); await w.put('prefs', { ...(await prefs()), nowTaskId: id })
}))
/** Changes the steps of a task in one go. `at` and the words must still match, so a late tap never hits the wrong one. */
const onSteps = async (w: Writer, id: string, now: number, fn: (left: string[], done: DoneStep[]) => void) => { const t = await task(id), left = leftSteps(t), done = doneSteps(t); fn(left, done); await w.put('tasks', { ...t, ...putLeft(left), ...putDone(done), updatedAt: now }) }
/** Tasks that were on their own become subtasks of another. Their days, timers and notes come along, and nothing is counted twice. */
export const bringUnder = (id: string, ids: string[], now = Date.now()) => change((n: number) => (n ? `Put ${n === 1 ? 'it' : `${n} tasks`} underneath` : null), async (w) => {
  const to = await task(id), running = (await live())?.taskId ?? null, kids = (await Promise.all(ids.map((x) => db.tasks.get(x)))).filter((k): k is Task => !!k && canGoUnder(k, to, running)); if (!canHold(to)) return 0
  const { task: next, moved } = putUnder(to, kids, NOTE_MAX), gone = new Set(moved), all = await db.sessions.toArray(), mine = kids.filter((k) => gone.has(k.id)); if (!moved.length) return 0
  // A time in the person's own words already holds the clocks before it, so the sum is written down the same way.
  const took = to.took || mine.some((k) => k.took) ? { min: Math.min(TOOK_MAX, [to, ...mine].reduce((n, t) => n + tookMinutes(t, all), 0)), at: now } : undefined
  await w.put('tasks', { ...next, ...(took && { took }), updatedAt: now })
  for (const s of all) if (gone.has(s.taskId)) await w.put('sessions', { ...s, taskId: id })
  for (const d of await db.days.toArray()) if (d.plan?.some((x) => gone.has(x))) await w.put('days', { ...d, plan: d.plan.filter((x) => !gone.has(x)), dealt: (d.dealt ?? []).filter((x) => !gone.has(x)) })
  for (const t of await db.tasks.toArray()) if (t.after && gone.has(t.after) && !gone.has(t.id)) await w.put('tasks', { ...(t.id === id ? { ...next, ...(took && { took }) } : t), after: null, updatedAt: now })
  const p = await prefs(); if (p.nowTaskId && gone.has(p.nowTaskId)) await w.put('prefs', { ...p, nowTaskId: null })
  for (const x of moved) await w.remove('tasks', x); return moved.length
})
/** Adds one step, or one for each line. */
export const plusSteps = (id: string, text: string, now = Date.now()) => vetted([text], () => change(null, async (w) => onSteps(w, id, now, (left) => { left.push(...text.split('\n').map((x) => tidy(x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))).filter(Boolean).slice(0, Math.max(0, STEPS_MAX - left.length))) })))
/** A step done, on today or a day gone by. The task stays as it is. */
export const tickStep = (id: string, at: number, text: string, date = ymd(), now = Date.now()) => feeding(now, () => change(`Logged as done ${dayWords(asDone(date, now), ymd(now))}`, async (w) => onSteps(w, id, now, (left, done) => { if (left[at] === text) { left.splice(at, 1); done.push({ text, on: asDone(date, now) }) } })))
/** Not done after all: it is the next one again. */
export const untickStep = (id: string, at: number, text: string, now = Date.now()) => change(null, async (w) => onSteps(w, id, now, (left, done) => { if (done[at]?.text === text) { done.splice(at, 1); left.unshift(text) } }))
export const dateStep = (id: string, at: number, text: string, date: string, now = Date.now()) => change(`Done ${dayWords(asDone(date, now), ymd(now))}.`, async (w) => onSteps(w, id, now, (_, done) => { if (done[at]?.text === text) done[at] = { text, on: asDone(date, now) } }))
/** New words, or none to take it away. */
export const writeStep = (id: string, done: boolean, at: number, text: string, to: string, now = Date.now()) => vetted([to], () => change(tidy(to) ? null : 'Step deleted', async (w) => {
  const x = tidy(to), t = await task(id), left = leftSteps(t), did = doneSteps(t); if (done ? did[at]?.text !== text : left[at] !== text) return; if (done) did.splice(at, 1, ...(x ? [{ ...did[at]!, text: x }] : [])); else left.splice(at, 1, ...(x ? [x] : []))
  // What is under it follows the new words, or goes with it, unless another step has the same words.
  const list = subsOf(t, text), twin = [...left, ...did.map((s) => s.text)].includes(text), moved = list.length && !twin && x !== text ? { ...t, ...putSubs(t, text, []) } : t
  await w.put('tasks', { ...moved, ...(moved !== t && x && putSubs(moved, x, [...subsOf(moved, x), ...list])), ...putLeft(left), ...putDone(did), updatedAt: now })
}))
/** To-dos under a step. `path` leads to the one that holds them; the words must still match, as with steps. */
const onSubs = async (w: Writer, id: string, step: string, path: number[], now: number, fn: (l: Sub[]) => Sub[]) => { const t = await task(id); if (![...leftSteps(t), ...(t.did ?? [])].includes(step)) return; await w.put('tasks', { ...t, ...putSubs(t, step, within(subsOf(t, step), path, fn)), updatedAt: now }) }
export const addSub = (id: string, step: string, path: number[], text: string, now = Date.now()) => vetted([text], () => change(null, async (w) => { if (path.length < LEVELS) await onSubs(w, id, step, path, now, (l) => [...l, ...text.split('\n').map((x) => tidy(x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))).filter(Boolean).slice(0, Math.max(0, SUBS_MAX - l.length)).map((x): Sub => ({ text: x }))]) }))
/** Done on a day, or with null not done after all. */
export const tickSub = (id: string, step: string, path: number[], at: number, text: string, date: string | null = ymd(), now = Date.now()) => feeding(now, () => change(date ? `Logged as done ${dayWords(asDone(date, now), ymd(now))}` : null, async (w) => onSubs(w, id, step, path, now, (l) => l.map((x, n) => { if (n !== at || x.text !== text) return x; const { on: _, ...rest } = x; return date ? { ...rest, on: asDone(date, now) } : rest }))))
export const writeSub = (id: string, step: string, path: number[], at: number, text: string, to: string, now = Date.now()) => vetted([to], () => change(tidy(to) ? null : 'Deleted', async (w) => onSubs(w, id, step, path, now, (l) => l.flatMap((x, n) => (n !== at || x.text !== text ? [x] : tidy(to) ? [{ ...x, text: tidy(to) }] : [])))))
export const stepFirst = (id: string, at: number, text: string, now = Date.now()) => change(null, async (w) => onSteps(w, id, now, (left) => { if (left[at] === text) left.unshift(...left.splice(at, 1)) }))
/** A subtask taken to another place among the ones still to do. What is under it goes along. */
export const moveStep = (id: string, at: number, text: string, to: number, now = Date.now()) => change('Moved', async (w) => onSteps(w, id, now, (left) => { if (left[at] === text) left.splice(0, left.length, ...moved(left, at, to)) }))
/** Today's tasks in the person's own order. The first is the next one, unless a clock is running. */
export const orderToday = (ids: string[], now = Date.now()) => change('Moved', async (w) => {
  const date = ymd(now), d = await day(date), p = await prefs(), on = p.nowTaskId ? await db.tasks.get(p.nowTaskId) : undefined; await w.put('days', { ...d, order: validOrder(ids, 200) })
  if (p.nowTaskId && !(await live()) && (!on || on.status !== 'open' || on.anchorDate === date || d.plan.includes(on.id))) await w.put('prefs', { ...p, nowTaskId: null })
})
/** The tasks of a space in the person's own order, or back to the usual one. */
export const orderTasks = (ids: string[], usual = false, now = Date.now()) => change(usual ? 'Back to the usual order' : 'Moved', async (w) => { for (const [n, id] of ids.entries()) { const t = await db.tasks.get(id); if (!t) continue; const { rank: _, ...rest } = t; await w.put('tasks', usual ? { ...rest, updatedAt: now } : { ...t, rank: n, updatedAt: now }) } })
/** Waiting books or papers in the person's own order. */
export const orderItems = (ids: string[], usual = false) => change(usual ? 'Back to the usual order' : 'Moved', async (w) => { for (const [n, id] of ids.entries()) { const i = await db.items.get(id); if (!i) continue; const { rank: _, ...fields } = i.fields; await w.put('items', { ...i, fields: usual ? fields : { ...fields, rank: String(n) } }) } })
/** Which task Today and Now put first. */
export const showFirst = (id: string) => change(null, async (w) => { await task(id); await w.put('prefs', { ...(await prefs()), nowTaskId: id }) })
/** How long a task takes: one number, used on every screen. */
export const setMinutes = (id: string, minutes: number, now = Date.now()) => change(null, async (w) => w.put('tasks', { ...(await task(id)), minutes: timerLength(minutes), updatedAt: now }))

// ---- "Still there?"
const answered = (label: string | null, fn: (w: Writer, s: Session) => Promise<void>) => change(label, async (w) => { const s = await live(); if (s) await fn(w, s) })
export const stillOn = (a: Ask, more: number, now = Date.now()) => answered(null, (w, s) => w.put('sessions', carryOn(s, a, timerLength(more), now)))
export const backOn = (a: Ask, more: number, now = Date.now()) => answered(null, (w, s) => w.put('sessions', backAgain(s, a, timerLength(more), now)))
export const stopAt = (a: Ask, now = Date.now()) => answered('Stopped. Your place is kept.', (w, s) => w.put('sessions', ended(s, 'stopped', countedTo(s, a, now), now)))
export const finishAt = (a: Ask, now = Date.now()) => change(doneNote, async (w) => {
  const s = await live(); if (!s) return null; await w.put('sessions', { ...ended(s, 'done', countedTo(s, a, now), now), how: 'all' }); return (await db.tasks.get(s.taskId)) ? finish(w, s.taskId, now) : null
})
/** They moved on: the first task keeps its place, and the timer follows. */
export const switchTo = (taskId: string, a: Ask, now = Date.now()) => change('Timer moved with you', async (w) => { const s = await live(); await begin(w, taskId, s?.open ? null : (await task(taskId)).minutes, now, s ? countedTo(s, a, now) : now); await onToday(w, taskId, now) })
export const setStill = (p: Partial<StillPrefs>) => change(null, async (w) => { const had = await prefs(); await w.put('prefs', { ...had, still: { ...had.still, ...p } }) })
const onLive = (fn: (s: Session) => Session) => change(null, async (w) => { const s = await live(); if (s) await w.put('sessions', fn(s)) })
export const pauseTimer = (now = Date.now()) => onLive((s) => (s.leftMs === null ? { ...s, leftMs: leftOf(s, now), pausedAt: now } : s))
/** Not yet: ask about carrying on again in a while. */
export const askLater = (minutes: number, now = Date.now()) => onLive((s) => (s.leftMs === null ? s : { ...s, nudgeAt: now + timerLength(minutes) * 60_000 }))
export const resumeTimer = (now = Date.now()) => change(null, async (w) => { const s = await live(); if (s && s.leftMs !== null) await w.put('sessions', awake(s, now)); await rested(w) })
export const extendTimer = (minutes: number, now = Date.now()) => onLive((s) => (s.leftMs !== null ? { ...s, plannedMin: s.plannedMin + minutes, leftMs: s.leftMs + minutes * 60_000 } : { ...s, plannedMin: s.plannedMin + minutes, endsAt: Math.max(now, s.endsAt) + minutes * 60_000 }))
/** Sets how many minutes are left, running or paused. What has already run still counts. */
export const setTimeLeft = (minutes: number, now = Date.now()) => onLive((s) => { const ms = timerLength(minutes) * 60_000, ran = Math.max(0, s.plannedMin * 60_000 - leftOf(s, now)); return { ...s, plannedMin: (ran + ms) / 60_000, ...(s.leftMs !== null ? { leftMs: ms } : { endsAt: now + ms }) } })
export const stopTimer = (now = Date.now()) => change(null, async (w) => { const s = await live(); if (s) await w.put('sessions', ended(s, 'stopped', now)); await rested(w) })
/** A rest is its own thing: the timer waits, and nothing counts it as time lost. minutes = null means no set length. */
export const takeRest = (minutes: number | null, now = Date.now(), what?: string) => change(null, async (w) => {
  const s = await live(), p = await prefs(); if (s && s.leftMs === null) await w.put('sessions', { ...s, leftMs: leftOf(s, now) })
  await w.put('prefs', { ...p, rest: { from: p.rest?.from ?? now, until: minutes === null ? null : now + timerLength(minutes) * 60_000, ...((what ?? p.rest?.what) && { what: what ?? p.rest!.what }) } })
})
/** How far they got, in their own words. All of it finishes the task, and changing the answer opens it again. */
export const howFar = (sessionId: string, how: How, now = Date.now()) => change(null, async (w) => {
  const s = await db.sessions.get(sessionId); if (!s || s.outcome === 'live') return
  await w.put('sessions', { ...s, how, outcome: how === 'all' ? 'done' : 'stopped' })
  const t = await task(s.taskId); if (how === 'all' && t.status === 'open') await finish(w, t.id, now); if (how !== 'all' && t.status === 'done') await openAgain(w, t, now)
})
/** What to suggest when this comes up again. Only ever set by the person. */
export const setUsual = (id: string, minutes: number | null, now = Date.now()) => change(null, async (w) => w.put('tasks', { ...(await task(id)), usual: minutes === null ? null : timerLength(minutes), updatedAt: now }))
export const setTimerMin = (timerMin: number) => change(null, async (w) => w.put('prefs', { ...(await prefs()), timerMin: timerLength(timerMin), timerByHand: true }))

// ---- music and voice notes
export const addMusic = async (url: string, name: string): Promise<boolean> => {
  const p = playerFor(url); if (!p) return false
  await vetted([name], () => change('Music saved', async (w) => { const had = await prefs(); await w.put('prefs', { ...had, music: [...had.music, { id: uid(), url: url.trim().slice(0, 500), name: tidy(name, 60) || p.service }].slice(-50) }) }))
  return true
}
export const removeMusic = (id: string) => change('Removed', async (w) => { const had = await prefs(); await w.put('prefs', { ...had, music: had.music.filter((m) => m.id !== id) }) })
/** The recording is saved before anything else happens to it, so no failure can lose it. */
export const saveVoice = (r: Omit<VoiceRow, 'id' | 'used'>, data: ArrayBuffer) => change(null, async (w) => { const id = uid(); await w.put('voice', { ...r, id, used: false }); await w.put('audio', { id, data }); return id })
export const voiceUsed = (id: string) => change(null, async (w) => { const v = await db.voice.get(id); if (v) await w.put('voice', { ...v, used: true }) })
export const removeVoice = (ids: string[]) => change(ids.length === 1 ? 'Recording deleted' : 'Recordings deleted', async (w) => { for (const id of ids) { await w.remove('voice', id); await w.remove('audio', id) } })

// ---- the health journal
/** Every field is optional. A day with nothing left on it is removed, so an empty day never looks recorded. */
export const checkIn = (id: string, p: Partial<Omit<CheckIn, 'id' | 'createdAt' | 'updatedAt'>>, now = Date.now()) => vetted([p.note], () => change(null, async (w) => {
  const had = await db.checkins.get(id), next = { ...blankCheckIn(id), createdAt: now, ...had, ...p, updatedAt: now }
  if (isBlank(next)) { if (had) await w.remove('checkins', id) } else await w.put('checkins', next)
}))
export const removeCheckIn = (id: string) => change('Check-in deleted', (w) => w.remove('checkins', id))
type Kept = 'id' | 'createdAt' | 'updatedAt'
const kept = (had: { id: string; createdAt: number } | undefined, now: number) => ({ id: had?.id ?? uid(), createdAt: had?.createdAt ?? now, updatedAt: now })
export const saveMed = (id: string | null, p: Omit<Med, Kept>, now = Date.now()) => vetted([p.name, p.note], () => change('Medicine saved', async (w) => w.put('meds', { ...p, name: tidy(p.name, 120), dose: tidy(p.dose, 120), times: [...new Set(p.times)].sort().slice(0, 8), ...kept(id ? await db.meds.get(id) : undefined, now) })))
export const removeMed = (id: string) => change('Medicine deleted', async (w) => { await w.remove('meds', id); for (const d of await db.doses.filter((x) => x.medId === id).toArray()) await w.remove('doses', d.id) })
export const tickDose = (medId: string, date: string, time: string, now = Date.now()) => change(null, async (w) => { const id = doseId(medId, date, time); if (await db.doses.get(id)) await w.remove('doses', id); else await w.put('doses', { id, medId, date, time, takenAt: now, createdAt: now, updatedAt: now }) })
export const saveResult = (id: string | null, p: Omit<LabResult, Kept>, now = Date.now()) => change('Result saved', async (w) => w.put('results', { ...p, ...kept(id ? await db.results.get(id) : undefined, now) }))
export const removeResult = (id: string) => change('Result deleted', (w) => w.remove('results', id))
export const saveQuestion = (id: string | null, p: Partial<Pick<Question, 'text' | 'asked' | 'answer'>>, now = Date.now()) => vetted([p.text, p.answer], () => change(id ? null : 'Question saved', async (w) => { const had = id ? await db.questions.get(id) : undefined; await w.put('questions', { text: '', asked: false, answer: '', ...had, ...p, ...kept(had, now) }) }))
export const removeQuestion = (id: string) => change('Question deleted', (w) => w.remove('questions', id))
export const backedUp = (on = ymd()) => change(null, async (w) => w.put('prefs', { ...(await prefs()), backupOn: on }))
export const setHealth = (p: Partial<HealthPrefs>) => change(null, async (w) => { const had = await prefs(); await w.put('prefs', { ...had, health: { ...had.health, ...p } }) })

// ---- the shape
export const setModule = (id: string, isOpen: boolean, now = Date.now()) => change(`${moduleById(id)?.name ?? 'It'} ${isOpen ? 'added' : 'hidden'}`, async (w) => { await w.put('modules', { ...(await db.modules.get(id)), id, size: isOpen ? 'simple' : 'tucked', changedAt: now }); await note(w, `You ${isOpen ? 'added' : 'hid'} ${moduleById(id)?.name}`, now) })
const RHYTHM: Record<string, string> = { morning: 'I finish most things in the morning.', afternoon: 'I finish most things in the afternoon.', evening: 'I finish most things in the evening.', night: 'I finish most things at night.' }
export const setAsk = (askFirst: boolean) => change(null, async (w) => w.put('prefs', { ...(await prefs()), askFirst }))
export const answerOffer = (o: Offer, yes: boolean, now = Date.now()) => change(yes ? 'Changed to fit you' : 'Kept as it is', async (w) => {
  const p = await prefs()
  if (yes && o.id === 'timer') await w.put('prefs', { ...p, timerMin: Number(o.value), timerByHand: true })
  if (yes && o.id === 'ask') await w.put('prefs', { ...p, askFirst: false })
  if (yes && o.id === 'pin-garden' && !p.pins.includes('garden')) await w.put('prefs', { ...p, pins: [...p.pins, 'garden'] })
  if (yes && o.id === 'rhythm' && !(await db.items.get(manualId('best')))) await w.put('items', { ...made('howto', { title: MANUAL.find((m) => m.id === 'best')!.ask, body: RHYTHM[o.value] ?? o.value }, now), id: manualId('best') })
  if (yes && o.id.startsWith('tuck-')) await w.put('modules', { ...(await db.modules.get(o.id.slice(5))), id: o.id.slice(5), size: 'tucked', changedAt: now })
  await note(w, `${yes ? 'You said yes' : 'You said no'}: ${o.title} ${o.reason}`, now)
  await w.put('offers', { id: o.id, yes, value: o.value, previous: o.id === 'timer' ? String(p.timerMin) : 'simple', answeredOn: ymd(now) })
})
/** Switch off a change that was accepted. */
export const takeBack = (id: string, now = Date.now()) => change('Changed back', async (w) => {
  const o = await db.offers.get(id); if (!o?.yes) return
  if (id === 'timer') await w.put('prefs', { ...(await prefs()), timerMin: Number(o.previous) || 5, timerByHand: false })
  else if (id === 'ask') await w.put('prefs', { ...(await prefs()), askFirst: true })
  else if (id === 'pin-garden') { const p = await prefs(); await w.put('prefs', { ...p, pins: p.pins.filter((x) => x !== 'garden') }) }
  // Only Bloom's own sentence goes. Words the person changed stay.
  else if (id === 'rhythm') { const i = await db.items.get(manualId('best')); if (i && i.body === RHYTHM[o.value]) await w.remove('items', i.id) }
  else if (id.startsWith('tuck-')) await w.put('modules', { ...(await db.modules.get(id.slice(5))), id: id.slice(5), size: 'simple', changedAt: now })
  await note(w, 'You changed one back', now)
  await w.put('offers', { ...o, yes: false, answeredOn: ymd(now) })
})
export const resetShape = () => change('Layout reset', async (w) => {
  // The names are the person's own words, so they stay.
  for (const r of await db.modules.toArray()) { if (r.name) await w.put('modules', { ...r, size: moduleById(r.id)?.starts === 'open' ? 'simple' : 'tucked' }); else await w.remove('modules', r.id) }
  for (const r of await db.offers.toArray()) await w.remove('offers', r.id)
  await w.put('prefs', { ...(await prefs()), timerMin: 5, timerByHand: false, askFirst: true, glance: true, targets: true, pins: [], lockedLayout: null, anchorView: 'auto', studyView: 'auto' })
  await note(w, 'You reset the layout')
})
export const finishWelcome = (pageId: string | null, now = Date.now()) => change(null, async (w) => { if (pageId) await openPage(w, pageId, now); await w.put('prefs', { ...(await prefs()), welcomed: true }) })
export const togglePin = (id: BlockId) => change((on: boolean) => `${blockById(id)?.name} ${on ? 'pinned to Today' : 'unpinned'}`, async (w) => {
  const p = await prefs(), on = !p.pins.includes(id)
  await w.put('prefs', { ...p, pins: on ? [...p.pins, id] : p.pins.filter((x) => x !== id) }); await note(w, `You ${on ? 'pinned' : 'unpinned'} ${blockById(id)?.name}`)
  return on
})
/** Locking keeps today's layout exactly as it is, on every kind of day except Survival mode. */
export const lockLayout = (blocks: Block[] | null) => change(blocks ? 'Layout locked' : 'Layout can adapt again', async (w) => { await w.put('prefs', { ...(await prefs()), lockedLayout: blocks }); await note(w, blocks ? 'You locked the layout' : 'You unlocked the layout') })
export const setAnchorView = (anchorView: AnchorView) => change(null, async (w) => w.put('prefs', { ...(await prefs()), anchorView }))
export const setStudyView = (studyView: StudyView) => change(null, async (w) => w.put('prefs', { ...(await prefs()), studyView }))
export const setCalendarView = (calendarView: Prefs['calendarView']) => change(null, async (w) => w.put('prefs', { ...(await prefs()), calendarView }))
export const setLook = (p: Partial<Pick<Prefs, 'theme' | 'mode' | 'calm' | 'moving' | 'glance' | 'targets' | 'shelf' | 'weekends' | 'letters' | 'size' | 'offers'>>) => change(null, async (w) => w.put('prefs', { ...(await prefs()), ...p }))

// ---- study
/** Keeps the person's own words about where they got to. null = asked, and they skipped. */
export const leaveNote = (taskId: string, text: string | null, now = Date.now()) => vetted([text], () => change(text ? 'Kept for next time' : null, async (w) => { const t = await task(taskId); await w.put('tasks', { ...t, leftOff: text ? tidy(text, 500) : t.leftOff, leftAt: now, updatedAt: now }) }))

const amount = (n: number | null, max: number) => (n === null || !Number.isFinite(n) ? null : Math.min(max, Math.max(0, n)))
export type CourseEdit = Partial<Pick<Course, 'name' | 'term' | 'credits' | 'teacher' | 'finished' | 'hours' | 'url' | 'track'>>
export async function saveCourse(id: string | null, p: CourseEdit, now = Date.now()): Promise<string | null> {
  const name = p.name === undefined ? undefined : tidy(p.name, 120); if (name === '' || (!id && !name)) return null
  return vetted([p.name, p.term, p.teacher], () => change(id ? 'Changed' : 'Course added', async (w) => {
    const had: Course = (id && (await db.courses.get(id))) || { id: uid(), name: '', term: '', credits: null, teacher: '', finished: false, createdAt: now, updatedAt: now }
    await w.put('courses', { ...had, ...p, track: p.track ?? (id ? trackOf(had) : 'degree'), name: name ?? had.name, term: tidy(p.term ?? had.term, 80), teacher: tidy(p.teacher ?? had.teacher, 200), credits: amount(p.credits === undefined ? had.credits : p.credits, 1000), updatedAt: now })
    if (!id) await openPage(w, 'study', now)
    return had.id
  }))
}
/** Only a course with no assignments or classes on it can be removed. Otherwise it is marked as finished and kept. */
export const removeCourse = (id: string) => change('Course removed', async (w) => {
  if ((await db.assessments.toArray()).some((a) => a.courseId === id) || (await db.events.toArray()).some((e) => e.courseId === id)) throw new Error('This course still holds something.')
  await w.remove('courses', id)
})

/** Its side is written down with the first change, so adding a module or a teacher never moves it. */
const course = async (id: string): Promise<Course> => { const c = await db.courses.get(id); if (!c) throw new Error('That course is not here any more.'); return { ...c, track: trackOf(c) } }
const asParts = (rows: Row[], had: CoursePart[] = []): CoursePart[] => { const names = new Set(had.map((p) => p.name.toLowerCase())); return rows.flatMap((r) => { const name = tidy(r.name, 120); if (!name || names.has(name.toLowerCase())) return []; names.add(name.toLowerCase()); const hours = amount(r.hours, HOURS_MAX); return [{ id: uid(), name, ...(hours && { hours }) }] }).slice(0, Math.max(0, PARTS_MAX - had.length)) }
/** One course with its modules, or a programme with its courses. Ones already in the programme are left as they are. Gives back the first course. */
export const addLearning = (p: { name: string; rows: Row[]; programme: boolean; track?: Track }, now = Date.now()) => vetted([p.name, ...p.rows.map((r) => r.name)], () => change(p.programme ? 'Programme added' : 'Course added', async (w) => {
  const name = tidy(p.name, 120); if (!name) return null; const old = (await db.courses.toArray()).find((c) => p.programme && c.group === name), track = old ? trackOf(old) : p.track ?? 'career', fresh = (title: string, n: number): Course => ({ id: uid(), name: title, term: '', credits: null, teacher: '', finished: false, track, createdAt: now + n, updatedAt: now })
  await openPage(w, 'study', now); if (!p.programme) { const c = { ...fresh(name, 0), parts: asParts(p.rows) }; await w.put('courses', c); return c.id }
  const had = (await db.courses.toArray()).filter((c) => c.group === name), at = Math.max(-1, ...had.map((c) => c.rank ?? -1)) + 1, rows = asParts(p.rows, had.map((c) => ({ id: c.id, name: c.name }))); let first: string | null = had[0]?.id ?? null
  for (const [n, r] of rows.entries()) { const c: Course = { ...fresh(r.name, n), group: name, rank: at + n, ...(r.hours && { hours: r.hours }) }; await w.put('courses', c); first ??= c.id } return first
}))
/** A task that was a certificate all along: its subtasks become courses, and their to-dos become modules, ticks and days included. Its words go to a note in Learning, and its logged time still counts. */
export const toCertificate = (id: string, as: 'courses' | 'modules' = 'courses', now = Date.now()) => change('Now a certificate', async (w) => {
  const s = await live(); if (s?.taskId === id) { await w.put('sessions', ended(s, 'stopped', now)); await rested(w) }
  const t = await task(id), c = asCertificate(t, as), groups = new Set((await db.courses.toArray()).map((x) => x.group)); let name = c.name; for (let n = 2; c.programme && groups.has(name); n++) name = `${c.name} ${n}`
  let first = ''; for (const [n, x] of c.courses.entries()) {
    const one: Course = { id: uid(), name: x.name, term: '', credits: null, teacher: '', finished: x.finished, ...(x.ended && { ended: x.ended }), track: 'career', parts: x.parts.map((p) => ({ id: uid(), name: p.name, ...(p.on && { on: p.on === '?' ? ymd(t.updatedAt) : p.on }) })), ...(c.programme && { group: name, rank: n }), createdAt: now + n, updatedAt: now }
    await w.put('courses', x.finished ? one : settle(one)); first ||= one.id
  }
  const words = [c.note, t.leftOff && `Where you left off: ${t.leftOff}`, t.due && `It had a day: ${t.due}`].filter(Boolean).join('\n\n'); if (words) await w.put('items', made('note', { title: name, body: words }, now, 'study'))
  const all = await db.sessions.where('taskId').equals(id).toArray(), p = await prefs()
  for (const d of await db.days.toArray()) if (d.plan?.includes(id)) await w.put('days', { ...d, plan: d.plan.filter((x) => x !== id), dealt: (d.dealt ?? []).filter((x) => x !== id) })
  for (const x of await db.tasks.toArray()) if (x.after === id) await w.put('tasks', { ...x, after: null, updatedAt: now })
  if (p.nowTaskId === id) await w.put('prefs', { ...p, nowTaskId: null })
  // The clocks stay with an empty shell of the task. Without any, nothing is left behind.
  if (all.length || t.took) { const { subs: _, ...rest } = t; await w.put('tasks', { ...rest, step: null, steps: [], did: [], didOn: [], note: '', leftOff: '', status: 'dropped', anchorDate: null, due: null, aim: null, wakes: null, after: null, itemId: null, star: false, turned: true, part: areasOf(p.wheel).some((x) => x.id === 'career') ? 'career' : t.part ?? 'none', updatedAt: now }) } else await w.remove('tasks', id)
  await openPage(w, 'study', now); return { first, programme: c.programme ? name : null }
})
/** Degree courses, one for each name, in one semester. Gives back their ids. */
export const addDegreeCourses = (p: { names: string[]; term: string; credits?: number | null; teacher?: string }, now = Date.now()) => vetted([...p.names, p.term, p.teacher], () => change((ids: string[]) => (ids.length === 1 ? 'Course added' : `Added ${ids.length} courses`), async (w) => {
  const names = [...new Set(p.names.map((x) => tidy(x, 120)).filter(Boolean))].slice(0, 30), ids: string[] = []; for (const [n, name] of names.entries()) { const c: Course = { id: uid(), name, term: tidy(p.term, 80), credits: amount(p.credits ?? null, 1000), teacher: tidy(p.teacher ?? '', 200), finished: false, track: 'degree', createdAt: now + n, updatedAt: now }; await w.put('courses', c); ids.push(c.id) }
  if (ids.length) await openPage(w, 'study', now); return ids
}))
/** Certificate or degree. A programme moves as a whole. */
export const setTrack = (id: string, track: Track, now = Date.now()) => change(track === 'career' ? 'Moved to Certificates' : 'Moved to Academic', async (w) => { const c = await course(id); for (const x of await db.courses.toArray()) if (x.id === id || (c.group && x.group === c.group)) await w.put('courses', { ...x, track, updatedAt: now }) })
export const addParts = (id: string, rows: Row[], now = Date.now()) => vetted(rows.map((r) => r.name), () => change((n: number) => (n === 1 ? 'Module added' : `Added ${n} modules`), async (w) => { const c = await course(id), had = c.parts ?? [], more = asParts(rows, had); if (more.length) await w.put('courses', settle({ ...c, parts: [...had, ...more], updatedAt: now })); return more.length }))
/** Done on a day, or with null not done after all. The course is finished with its last module. */
export const tickPart = (id: string, part: string, date: string | null = ymd(), now = Date.now()) => change(date ? `Module done ${dayWords(asDone(date, now), ymd(now))}` : null, async (w) => {
  // In a course finished as a whole, undoing one module leaves the others done.
  const c = await course(id), day = date && asDone(date, now), parts = (c.parts ?? []).map((p) => { const { on, ...rest } = p; return p.id === part ? { ...rest, ...(day && { on: day }) } : on || !c.finished ? p : { ...p, on: c.ended ?? ymd(c.updatedAt) } }), next = settle({ ...c, parts, updatedAt: now }); await w.put('courses', next); return next.finished && !c.finished
})
/** New words or hours, or null to take it away. */
export const editPart = (id: string, part: string, p: { name: string; hours: number | null } | null, now = Date.now()) => vetted([p?.name], () => change(p ? null : 'Module deleted', async (w) => { const c = await course(id), name = p && tidy(p.name, 120), h = p && amount(p.hours, HOURS_MAX); if (p && !name) return; await w.put('courses', settle({ ...c, parts: (c.parts ?? []).flatMap((x) => { if (x.id !== part) return [x]; if (!p) return []; const { hours: _, ...rest } = x; return [{ ...rest, name: name!, ...(h && { hours: h }) }] }), updatedAt: now })) }))
export const orderParts = (id: string, ids: string[], now = Date.now()) => change('Moved', async (w) => { const c = await course(id); await w.put('courses', { ...c, parts: inOrder(c.parts ?? [], (p) => p.id, ids), updatedAt: now }) })
export const orderCourses = (ids: string[], now = Date.now()) => change('Moved', async (w) => { for (const [rank, id] of ids.entries()) { const c = await db.courses.get(id); if (c) await w.put('courses', { ...c, rank, updatedAt: now }) } })
/** The whole course is done on a day, or with null not done after all. Ticked modules keep their days. */
export const finishCourse = (id: string, date: string | null = ymd(), now = Date.now()) => change(date ? 'Course finished' : 'Open again', async (w) => { const { ended: _, ...c } = await course(id); await w.put('courses', { ...c, finished: !!date, ...(date && { ended: asDone(date, now) }), updatedAt: now }) })
/** A programme with its courses. Not when one of them holds assignments or classes. */
export const removeProgramme = (name: string) => change('Programme removed', async (w) => { const list = (await db.courses.toArray()).filter((c) => c.group === name), ids = new Set<string | null>(list.map((c) => c.id)); if ((await db.assessments.toArray()).some((a) => ids.has(a.courseId)) || (await db.events.toArray()).some((e) => ids.has(e.courseId))) throw new Error('One of these courses still holds something.'); for (const c of list) await w.remove('courses', c.id) })
/** Another name for a programme. */
export const nameProgramme = (from: string, to: string, now = Date.now()) => vetted([to], () => change('Changed', async (w) => { const name = tidy(to, 120); if (!name || name === from) return; for (const c of await db.courses.toArray()) if (c.group === from) await w.put('courses', { ...c, group: name, updatedAt: now }) }))
/** Into a programme, or with null out of it. */
export const putInProgramme = (id: string, name: string | null, now = Date.now()) => vetted([name ?? ''], () => change(name ? 'Moved' : 'Out of the programme', async (w) => { const { group: _, rank: __, ...c } = await course(id), to = name ? tidy(name, 120) : '', mate = (await db.courses.toArray()).find((x) => to && x.group === to), last = Math.max(-1, ...(await db.courses.toArray()).filter((x) => x.group === to).map((x) => x.rank ?? -1)); await w.put('courses', { ...c, ...(mate && { track: trackOf(mate) }), ...(to && { group: to, rank: last + 1 }), updatedAt: now }) }))

const work = async (id: string): Promise<Assessment> => { const a = await db.assessments.get(id); if (!a) throw new Error('That assignment is not here any more.'); return a }
const stepsOf = async (id: string) => (await db.tasks.where('assessmentId').equals(id).toArray()).sort((a, b) => a.createdAt - b.createdAt)
export type AssessmentEdit = Partial<Pick<Assessment, 'title' | 'courseId' | 'kind' | 'due' | 'weight' | 'grade' | 'brief' | 'rubric'>>
export async function saveAssessment(id: string | null, p: AssessmentEdit, now = Date.now()): Promise<string | null> {
  const title = p.title === undefined ? undefined : tidy(p.title); if (title === '' || (!id && !title)) return null
  return vetted([p.title, p.brief, ...(p.rubric ?? []).map((r) => r.text)], () => change(id ? 'Changed' : 'Assignment added', async (w) => {
    const had: Assessment = id ? await work(id) : { id: uid(), courseId: null, title: '', kind: 'coursework', due: null, weight: null, grade: null, brief: '', rubric: [], status: 'open', createdAt: now, updatedAt: now, completedAt: null }
    const a = { ...had, ...p, title: title ?? had.title, brief: (p.brief ?? had.brief).slice(0, 20_000), updatedAt: now }
    await w.put('assessments', { ...a, weight: amount(a.weight, 100), grade: amount(a.grade, 100) })
    if (!id) await openPage(w, 'study', now)
    return had.id
  }))
}
export async function addRequirements(id: string, text: string, now = Date.now()) {
  const lines = text.split(/\n/).map((x) => tidy(x, 300)).filter(Boolean).slice(0, 60); if (!lines.length) return
  await vetted([text], () => change('Added', async (w) => { const a = await work(id), have = new Set(a.rubric.map((r) => r.text)); await w.put('assessments', { ...a, rubric: [...a.rubric, ...[...new Set(lines)].filter((x) => !have.has(x)).map((t) => ({ id: uid(), text: t, covered: false }))], updatedAt: now }) }))
}
export const tickRequirement = (id: string, reqId: string, now = Date.now()) => change(null, async (w) => { const a = await work(id); await w.put('assessments', { ...a, rubric: a.rubric.map((r) => (r.id === reqId ? { ...r, covered: !r.covered } : r)), updatedAt: now }) })
export const removeRequirement = (id: string, reqId: string, now = Date.now()) => change('Removed', async (w) => { const a = await work(id); await w.put('assessments', { ...a, rubric: a.rubric.filter((r) => r.id !== reqId), updatedAt: now }) })

/** Adds steps as ordinary tasks and spreads all open ones back from the deadline. */
export async function addSteps(id: string, steps: { title: string; minutes: number }[], now = Date.now()) {
  const list = steps.map((x) => ({ ...x, title: tidy(x.title) })).filter((x) => x.title).slice(0, 40); if (!list.length) return
  await vetted(list.map((x) => x.title), () => change(list.length === 1 ? 'Step added' : `Added ${list.length} steps`, async (w) => {
    const a = await work(id), open = (await stepsOf(id)).filter((t) => t.status === 'open'), from = Math.max(now, ...open.map((t) => t.createdAt + 1))
    const all = [...open, ...list.map((x, i): Task => ({ id: uid(), title: x.title, step: null, note: '', areaId: 'study', status: 'open', minutes: Math.min(480, Math.max(1, x.minutes)), due: null, anchorDate: null, anchoredAt: from + i, createdAt: from + i, updatedAt: now, completedAt: null, assessmentId: id, aim: null, leftOff: '', leftAt: null, itemId: null, repeat: null, wakes: null, after: null, star: false }))]
    const days = spread(all.length, ymd(now), a.due)
    for (const [i, t] of all.entries()) await w.put('tasks', { ...t, aim: days[i] ?? null })
    await openPage(w, 'study', now)
  }))
}
/** After a gap: spreads what is left from today. Never moves the deadline. */
export const replan = (id: string, now = Date.now()) => change('The rest is spread out again', async (w) => {
  const a = await work(id), open = (await stepsOf(id)).filter((t) => t.status === 'open'), days = spread(open.length, ymd(now), a.due)
  for (const [i, t] of open.entries()) await w.put('tasks', { ...t, aim: days[i] ?? null, updatedAt: now })
})
/** Handing in or letting go also closes the steps still open. Undo, or opening it again, brings exactly those back. */
const closeWork = (status: 'done' | 'dropped') => (id: string, now = Date.now()) => change(status === 'done' ? 'Handed in. Well done.' : 'Let go', async (w) => {
  await w.put('assessments', { ...(await work(id)), status, completedAt: now, updatedAt: now })
  const s = await live()
  for (const t of await stepsOf(id)) if (t.status === 'open') { await w.put('tasks', { ...t, status: 'dropped', anchorDate: null, completedAt: now, updatedAt: now }); if (s?.taskId === t.id) await w.put('sessions', ended(s, 'stopped', now)) }
})
export const handIn = closeWork('done')
export const dropAssessment = closeWork('dropped')
export const reopenAssessment = (id: string, now = Date.now()) => change('Open again', async (w) => {
  const a = await work(id); await w.put('assessments', { ...a, status: 'open', completedAt: null, updatedAt: now })
  for (const t of await stepsOf(id)) if (t.status === 'dropped' && a.completedAt !== null && t.completedAt === a.completedAt) await w.put('tasks', { ...t, status: 'open', completedAt: null, updatedAt: now })
})

// ---- the calendar
export type EventEdit = Pick<EventRow, 'title' | 'date' | 'start' | 'end' | 'weekly' | 'until' | 'courseId' | 'note' | 'leave'>
export async function saveEvent(id: string | null, p: EventEdit, now = Date.now()) {
  const title = tidy(p.title); if (!title) return
  await vetted([title, p.note], () => change(id ? 'Changed' : 'In the calendar', async (w) => { const had = id ? await db.events.get(id) : undefined; const { leave, ...rest } = p; await w.put('events', { ...rest, title, note: p.note.trim().slice(0, 2000), end: p.start ? p.end : null, ...(p.start && leave && { leave }), until: p.weekly ? p.until : null, id: had?.id ?? uid(), createdAt: had?.createdAt ?? now, updatedAt: now }) }))
}
export async function removeEvent(id: string) {
  await change('Removed from the calendar', (w) => w.remove('events', id))
  // Written down, so the linked calendar follows. Undo wins: something that is here again is never removed there.
  const c = device().calendar; if (c && !c.gone.includes(id)) setDevice({ calendar: { ...c, gone: [...c.gone, id].slice(-300) } })
}

// ---- the life spaces
const item = async (id: string): Promise<Item> => { const i = await db.items.get(id); if (!i) throw new Error('That is not here any more.'); return i }
export type ItemEdit = Partial<Pick<Item, 'title' | 'body' | 'date' | 'state' | 'fields' | 'tags' | 'courseId'>>
const shaped = (p: ItemEdit): ItemEdit => ({ ...p, ...(p.title !== undefined && { title: tidy(p.title, 500) }), ...(p.body !== undefined && { body: p.body.slice(0, 400_000) }), ...(p.tags && { tags: cleanTags(p.tags) }), ...(p.fields && { fields: Object.fromEntries(Object.entries(p.fields).filter(([, v]) => v !== '').map(([k, v]) => [k, v.slice(0, 50_000)])) }) })
const typed = (p: ItemEdit) => [p.title, p.body, ...Object.entries(p.fields ?? {}).flatMap(([k, v]) => (k === 'cover' ? [] : [v]))]
const made = (kind: string, p: ItemEdit, now: number, page?: string): Item => ({ id: uid(), kind, ...(page && page !== kindById(kind)?.page && { page }), title: '', body: '', date: null, state: firstState(kind), fields: {}, tags: [], links: [], courseId: null, ...shaped(p), createdAt: now, updatedAt: now })
export async function newItem(kind: string, p: ItemEdit, linkTo: string | null = null, now = Date.now(), page?: string): Promise<Item | null> {
  const k = kindById(kind), i = made(kind, p, now, page); if (!k || (!i.title && !i.body)) return null
  if (linkTo) i.links = [linkTo]
  return vetted(typed(p), () => change(`${k.one} saved`, async (w) => { await w.put('items', i); if (!k.screen) await openPage(w, pageOf(i), now); return i }), true)
}
/** Keeps the day a goal or a wish came true, for the wheel. */
const reached = (i: Item, had: Item, now: number): Item => { if (i.kind !== 'goal' && i.kind !== 'dream') return i; const { reached: _, ...fields } = i.fields; return { ...i, fields: i.state === 'done' ? { ...fields, reached: had.fields.reached ?? ymd(had.state === 'done' ? had.updatedAt : now) } : fields } }
/** Saves while the person writes, so there is no toast. */
export const editItem = (id: string, p: ItemEdit, now = Date.now()) => vetted(typed(p), () => change(null, async (w) => w.put('items', reached({ ...(await item(id)), ...shaped(p), updatedAt: now }, await item(id), now))), true)
/** Tasks that belonged to it stay, on their page. */
export const removeItem = (id: string, now = Date.now()) => change('Deleted', async (w) => {
  await w.remove('items', id)
  for (const name of ['ticks', 'drafts'] as const) for (const r of await db[name].where('itemId').equals(id).toArray()) await w.remove(name, r.id)
  for (const m of await db.items.where('kind').equals('moment').toArray()) if (m.fields.who === id) await w.remove('items', m.id)
  for (const f of await db.files.where('itemId').equals(id).toArray()) { await w.remove('files', f.id); await w.remove('blobs', f.id) }
  for (const t of await db.tasks.where('itemId').equals(id).toArray()) await w.put('tasks', { ...t, itemId: null, updatedAt: now })
  for (const c of await db.cards.filter((x) => x.itemId === id).toArray()) await w.put('cards', { ...c, itemId: null, updatedAt: now })
  for (const i of await db.items.filter((x) => x.links.includes(id)).toArray()) await w.put('items', { ...i, links: i.links.filter((x) => x !== id), updatedAt: now })
})
export const linkItems = (a: string, b: string, on: boolean, now = Date.now()) => change(null, async (w) => {
  const x = await item(a), y = await item(b); if (a === b) return
  if (on) { if (!x.links.includes(b) && !y.links.includes(a)) await w.put('items', { ...x, links: [...x.links, b], updatedAt: now }) }
  else { if (x.links.includes(b)) await w.put('items', { ...x, links: x.links.filter((l) => l !== b), updatedAt: now }); if (y.links.includes(a)) await w.put('items', { ...y, links: y.links.filter((l) => l !== a), updatedAt: now }) }
})
// ---- the people in someone's life, and their days
const person = async (name: string) => (await db.items.where('kind').equals('person').toArray()).find((p) => p.title.trim().toLowerCase() === name.trim().toLowerCase())
/** Puts a day where it belongs: a birthday on the person while they have none, anything else as an event of its own. */
async function putDay(w: Writer, p: Item, d: { what: string; date: string; year: boolean }, had: Item | null, now: number): Promise<void> {
  const what = tidy(d.what, 80); if (!what || !shaped({ date: d.date }).date) throw new Error('An event needs a name and a day.')
  if (isBirthday(what) && !p.date) { await w.put('items', { ...p, date: d.date, updatedAt: now }); if (had) await w.remove('items', had.id); return }
  const e = { title: what, date: d.date, fields: { who: p.id, ...(d.year && { every: 'year' }) } }; await w.put('items', had ? { ...had, ...e, updatedAt: now } : made('moment', e, now))
}
export interface DayEdit { /** Someone by id, or by a name that may be new. */ who: { id: string } | { name: string }; /** The event being changed. null = the birthday, missing = a new one. */ row?: string | null; what: string; date: string; year: boolean }
export const saveDay = (d: DayEdit, now = Date.now()) => vetted([d.what, 'name' in d.who ? d.who.name : ''], () => change(d.row === undefined ? 'Event added' : 'Changed', async (w) => {
  let p = 'id' in d.who ? await item(d.who.id) : (await person(d.who.name)) ?? made('person', { title: d.who.name }, now); if (!p.title) throw new Error('Who is it for?')
  if (d.row === null) { p = { ...p, date: null, updatedAt: now }; await w.put('items', p) } else if ('name' in d.who) await w.put('items', p)
  await openPage(w, 'people', now); await putDay(w, p, d, d.row ? await item(d.row) : null, now); return p.id
}))
/** null = the birthday. */
export const removeDay = (who: string, row: string | null, now = Date.now()) => change('Event deleted', async (w) => { if (row) await w.remove('items', row); else await w.put('items', { ...(await item(who)), date: null, updatedAt: now }) })
/** "Ama’s graduation", written as a person, becomes Ama with a graduation. Goes to an Ama who is already there when this one holds nothing else. Gives back the person. */
export const splitPerson = (id: string, date: string, now = Date.now()) => change('Now an event', async (w) => {
  const p = await item(id), m = readMoment(p.title); if (!m) return id
  const other = await person(m.name), bare = !p.body && !Object.values(p.fields).some((v) => v && v !== 'No') && !p.tags.length && !p.links.length && !(await db.ticks.where('itemId').equals(id).count()) && !(await db.tasks.where('itemId').equals(id).count()) && !(await db.items.where('kind').equals('moment').toArray()).some((x) => x.fields.who === id)
  const to: Item = other && bare ? other : { ...p, title: m.name, date: null, updatedAt: now }; await w.put('items', to); if (to.id !== id) await w.remove('items', id)
  await putDay(w, to, { what: m.what, date, year: MOMENTS.find((x) => x.what === m.what)?.year ?? false }, null, now); return to.id
})
// ---- the shape of a day, and setting up
export const setBlocks = (blocks: DayBlock[]) => vetted(blocks.map((b) => b.name), () => change(null, async (w) => w.put('prefs', { ...(await prefs()), blocks: validBlocksOfDay(blocks) })))
export const setLate = (late: Record<string, number>, now = Date.now()) => change(Object.keys(late).length ? 'The rest of the day moved' : null, async (w) => w.put('days', { ...(await day(ymd(now))), late }))
export const setSetup = (setup: string[]) => vetted(setup, () => change(null, async (w) => w.put('prefs', { ...(await prefs()), setup: [...new Set(setup.map((x) => tidy(x, 80)).filter(Boolean))].slice(0, 12) })))
// ---- my year
const blankTask = (title: string, areaId: string, itemId: string, now: number): Task => ({ id: uid(), title, step: null, note: '', areaId, status: 'open', minutes: 15, due: null, anchorDate: null, anchoredAt: now, createdAt: now, updatedAt: now, completedAt: null, assessmentId: null, aim: null, leftOff: '', leftAt: null, itemId, repeat: null, wakes: null, after: null, star: false })
/** A goal and its first tiny step, together, so a goal is never only a wish on a wall. The step may be left out. */
export const plantGoal = (slot: string, title: string, first: string, now = Date.now()) => vetted([title, first], () => change('Planted', async (w) => {
  const i = made('goal', { title, fields: { slot } }, now), step = tidy(first); if (!i.title) return null
  await w.put('items', i); await openPage(w, 'goals', now); if (step) await w.put('tasks', blankTask(step, 'goals', i.id, now)); return i
}))
/** The season's one question. Letting go needs no reason, and Undo brings it back. */
export const answerSeason = (id: string, season: string, keep: boolean, now = Date.now()) => change(keep ? 'Kept. See you next season.' : 'Let go. That makes room.', async (w) => { const i = await item(id); await w.put('items', { ...i, state: keep ? i.state : 'gone', fields: { ...i.fields, checked: season }, updatedAt: now }) })
export const setGoalState = (id: string, state: 'on' | 'rest' | 'done', now = Date.now()) => change({ on: 'Growing again', rest: 'Resting. It keeps every petal.', done: 'You did it' }[state], async (w) => { const had = await item(id); await w.put('items', reached({ ...had, state, updatedAt: now }, had, now)) })
/** Writes bingo squares. Empty words clear a square that is not done. */
export const writeSquares = (card: string, list: { at: number; text: string }[], now = Date.now()) => vetted(list.map((x) => x.text), () => change(list.length > 1 ? 'Your card is ready' : null, async (w) => {
  const had = (await db.items.where('kind').equals('square').toArray()).filter((i) => i.fields.card === card)
  for (const x of list) { const i = had.find((h) => h.fields.at === String(x.at)), title = tidy(x.text, 60); if (i && !title) { if (i.state !== 'done') await w.remove('items', i.id) } else if (title && i?.title !== title) await w.put('items', i ? { ...i, title, updatedAt: now } : made('square', { title, fields: { card, at: String(x.at) } }, now)) }
}))
export const flipSquare = (id: string, now = Date.now()) => change(null, async (w) => { const i = await item(id); await w.put('items', { ...i, state: i.state === 'done' ? 'open' : 'done', updatedAt: now }) })
// ---- the becoming board
type Pic = { name: string; mime: string; data: ArrayBuffer }
const putPic = async (w: Writer, itemId: string, pic: Pic, now: number) => { if (pic.data.byteLength > FILE_MAX) throw new Error('big'); const id = uid(); await w.put('files', { id, itemId, name: pic.name.slice(0, 200), mime: pic.mime.slice(0, 120), size: pic.data.byteLength, createdAt: now, updatedAt: now }); await w.put('blobs', { id, data: pic.data }) }
/** Another line already growing in the same part of life. */
const growing = async (area: string | undefined, but = '') => linesOf(await db.items.where('kind').equals('become').toArray()).on.some((i) => i.id !== but && i.fields.area === area)
/** A line, what it looks like on an ordinary day, and a picture: a new one, or the one of a wish already on the board. The wish itself is not changed. One line grows in each part of life; a second one waits. */
export const addBecoming = (p: { who: string; area: string; day?: string; from?: string | null; pic?: Pic | null }, now = Date.now()) => vetted([p.who, p.day], () => change((i: Item | null) => (i?.state === 'rest' ? 'Saved. It waits, because one is already growing there.' : 'On your board'), async (w) => {
  const i = made('become', { title: onlyWho(tidy(p.who, 200)), fields: { area: p.area, day: tidy(p.day ?? '', 200) } }, now); if (!i.title) return null
  if (await growing(p.area)) i.state = 'rest'
  if (p.from) i.links = [(await item(p.from)).id]
  await w.put('items', i); await openPage(w, 'dreams', now); if (p.pic) await putPic(w, i.id, p.pic, now); return i
}))
export const setBecoming = (id: string, state: 'on' | 'rest', now = Date.now()) => change((ok: boolean) => (!ok ? 'One at a time in each part of life. Let the other one rest first.' : state === 'on' ? 'Growing again' : 'Resting. It keeps everything.'), async (w) => {
  const i = await item(id); if (state === 'on' && i.state !== 'on' && await growing(i.fields.area, id)) return false
  await w.put('items', { ...i, state, updatedAt: now }); return true
})
export const setWheel = (wheel: AreaSet[]) => vetted(wheel.map((x) => x.name), () => change(null, async (w) => w.put('prefs', { ...(await prefs()), wheel: validWheel(wheel) })))
/** Three at most. A fourth changes nothing. */
export const setFocus = (id: string, on: boolean) => change(null, async (w) => { const p = await prefs(), set = validWheel(p.wheel); await w.put('prefs', { ...p, wheel: validWheel([...set.filter((x) => x.id !== id), { ...set.find((x) => x.id === id), id, focus: on }]) }) })
/** Its ordinary day becomes a habit, linked, so ticking the habit shows here too. */
export const growHabit = (id: string, now = Date.now()) => change('Planted in your habit garden', async (w) => {
  const i = await item(id), title = i.fields.day; if (!title || grownFrom(i, await db.items.toArray())) return
  const h = made('habit', { title, fields: { ...(i.fields.area && { area: i.fields.area }) } }, now), p = await prefs(); if (!p.pins.includes('garden') && !(await db.items.toArray()).some((x) => x.kind === 'habit')) await w.put('prefs', { ...p, pins: [...p.pins, 'garden'] })
  await w.put('items', h); await w.put('items', { ...i, links: [...i.links, h.id], updatedAt: now })
  const today = await db.ticks.get(`${id}/${ymd(now)}`); if (today) { await w.remove('ticks', today.id); await w.put('ticks', { ...today, id: `${h.id}/${today.date}`, itemId: h.id }) }
})
/** A dream with its picture, in one go. */
export const addDream = (title: string, pic: Pic | null, now = Date.now(), area?: string) => vetted([title], () => change('On your board', async (w) => {
  const i = made('dream', { title, ...(area && { fields: { area } }) }, now); if (!i.title) return; if (pic && pic.data.byteLength > FILE_MAX) throw new Error('big'); await w.put('items', i); await openPage(w, 'dreams', now)
  if (pic) await putPic(w, i.id, pic, now)
}))
/** Did it, or said hello. A second tap takes it back. */
/** How many today, for a habit that is counted. None takes the day's tick away. */
const counted = async (w: Writer, itemId: string, n: number, date: string, now: number) => { const id = `${itemId}/${date}`, had = await db.ticks.get(id), to = Math.min(COUNT_MAX, Math.max(0, Math.round(n) || 0)); await item(itemId); if (!to) { if (had) await w.remove('ticks', id) } else await w.put('ticks', { id, itemId, date, createdAt: had?.createdAt ?? now, updatedAt: now, n: to }) }
export const addCount = (itemId: string, by: number, date = ymd(), now = Date.now()) => change(null, async (w) => { const t = await db.ticks.get(`${itemId}/${date}`); await counted(w, itemId, (t ? t.n ?? 1 : 0) + by, date, now) })
export const setCount = (itemId: string, n: number, date = ymd(), now = Date.now()) => change('Saved', (w) => counted(w, itemId, n, date, now))
/** One habit, or a whole routine. The first ever also goes on Today, because a habit nobody sees is a habit forgotten. */
export const plantHabits = (list: ItemEdit[], now = Date.now()) => vetted(list.flatMap(typed), () => change(list.length === 1 ? 'Planted' : `Planted ${list.length} habits`, async (w) => {
  const p = await prefs(); if (!p.pins.includes('garden') && !(await db.items.toArray()).some((i) => i.kind === 'habit')) await w.put('prefs', { ...p, pins: [...p.pins, 'garden'] })
  for (const [n, x] of list.entries()) await w.put('items', made('habit', x, now + n))
}), true)
export const tick = (itemId: string, date = ymd(), now = Date.now()) => change(null, async (w) => { const id = `${itemId}/${date}`; if (await db.ticks.get(id)) await w.remove('ticks', id); else { await item(itemId); await w.put('ticks', { id, itemId, date, createdAt: now, updatedAt: now }) } })
// ---- books
export interface BookEdit { title?: string; author?: string; chapters?: number | null; cover?: string; form?: string; stars?: number | null; began?: string; ended?: string; genre?: string; /** YYYY-MM, or '' for any time. */ plan?: string; body?: string }
const bookFields = (p: BookEdit): Record<string, string> => Object.fromEntries(Object.entries({
  author: p.author === undefined ? undefined : tidy(p.author, 200), chapters: p.chapters === undefined ? undefined : p.chapters ? String(Math.min(CHAPTERS_MAX, Math.max(1, Math.round(p.chapters)))) : '', cover: p.cover !== undefined && p.cover.length <= COVER_MAX ? p.cover : undefined, form: p.form, stars: p.stars === undefined ? undefined : p.stars ? String(p.stars) : '', began: p.began, ended: p.ended, plan: p.plan, genre: p.genre,
}).filter((e): e is [string, string] => e[1] !== undefined))
const book = async (id: string) => { const i = await item(id); if (i.kind !== 'book') throw new Error('That is not a book.'); return i }
export const addBook = (p: BookEdit & { title: string }, state = 'now', now = Date.now()) => vetted([p.title, p.author], () => change('Book added', async (w) => {
  const i = made('book', { title: p.title, state, fields: bookFields({ ...p, ended: state === 'done' ? p.ended : undefined }) }, now); if (!i.title) return null
  await w.put('items', i); return i
}))
export const editBook = (id: string, p: BookEdit, now = Date.now()) => vetted([p.title, p.author, p.body], () => change(null, async (w) => {
  const i = await book(id), title = p.title === undefined ? i.title : tidy(p.title, 500) || i.title; await w.put('items', { ...i, ...shaped({ title, body: p.body ?? i.body, fields: { ...i.fields, ...bookFields(p) } }), updatedAt: now })
}), true)
/** The chapter they stopped at on a day. Reading something again, or the same chapter for days, is fine. Logging a book that was waiting starts it. */
export const logChapter = (id: string, n: number, date = ymd(), now = Date.now()) => change((to: number) => `Chapter ${to} logged ${dayWords(date, ymd(now))}`, async (w) => {
  const i = await book(id), key = `${id}/${date}`, had = await db.ticks.get(key), to = Math.min(chaptersOf(i) ?? CHAPTERS_MAX, Math.max(1, Math.round(n) || 1))
  await w.put('ticks', { id: key, itemId: id, date, createdAt: had?.createdAt ?? now, updatedAt: now, n: to }); await w.put('items', { ...i, state: i.state === 'done' ? 'done' : 'now', updatedAt: now }); return to
})
export const dropLog = (id: string, date: string) => change('Taken off the log', async (w) => { if (await db.ticks.get(`${id}/${date}`)) await w.remove('ticks', `${id}/${date}`) })
/** Finished on a day. A book that was logged along the way gets its last chapter on that day too. */
export const finishBook = (id: string, date = ymd(), now = Date.now()) => change('Finished. Well read.', async (w) => {
  const i = await book(id), of = chaptersOf(i), key = `${id}/${date}`, was = i.fields.ended, old = was && was !== date ? await db.ticks.get(`${id}/${was}`) : undefined; if (old && old.n === of && old.date > date) await w.remove('ticks', old.id)
  const log = await db.ticks.where('itemId').equals(id).toArray()
  if (of && log.length && log.every((t) => t.date <= date) && log.every((t) => (t.n ?? 1) < of)) { const had = log.find((t) => t.date === date); await w.put('ticks', { id: key, itemId: id, date, createdAt: had?.createdAt ?? now, updatedAt: now, n: of }) }
  await w.put('items', { ...i, state: 'done', fields: { ...i.fields, ended: date }, updatedAt: now })
})
export const setBookState = (id: string, state: 'want' | 'now' | 'rest', now = Date.now()) => change({ want: 'Moved to up next', now: 'Happy reading', rest: 'Put down. Not every book is for you.' }[state], async (w) => { const i = await book(id), { ended: _, ...fields } = i.fields; await w.put('items', { ...i, state, fields, updatedAt: now }) })
// ---- papers: the same records as the Research library, read in passes
const paper = async (id: string) => { const i = await item(id); if (i.kind !== 'paper') throw new Error('That is not a paper.'); return i }
/** Adds one, or finds the one that is there already, so nothing is kept twice. */
export const addPaper = (s: Source, state: 'now' | 'toread' = 'now', plan = '', now = Date.now()) => vetted([s.title], () => change((r: { item: Item; had: boolean } | null) => (r?.had ? 'You have that one already' : 'Paper added'), async (w) => {
  const title = tidy(s.title, 500); if (!title) return null
  const had = (await db.items.where('kind').equals('paper').toArray()).find((i) => sameSource({ ...s, title }, { title: i.title, fields: i.fields })); if (had) return { item: had, had: true }
  const i = made('paper', { title, state, fields: { ...s.fields, ...(plan && { plan }) } }, now); await w.put('items', i); await openPage(w, 'research', now); return { item: i, had: false }
}))
/** A pass done on a day, or with null some reading that finished none. The last pass makes it read, unless it has already been judged. */
export const logPass = (id: string, pass: number | null, date = ymd(), now = Date.now()) => change(`${pass ? 'Logged' : 'Logged as read a little'} ${dayWords(date, ymd(now))}`, async (w) => {
  const i = await paper(id), key = `${id}/${date}`, had = await db.ticks.get(key), n = Math.min(3, Math.max(had?.n ?? 0, pass ?? 0))
  await w.put('ticks', { id: key, itemId: id, date, createdAt: had?.createdAt ?? now, updatedAt: now, ...(n && { n }) })
  const state = i.state === 'in' || i.state === 'out' || i.state === 'read' ? i.state : pass === 3 ? 'read' : 'now'; await w.put('items', { ...i, state, updatedAt: now })
})
/** Not done after all. The days stay as far as an earlier pass explains them. */
export const undoPass = (id: string, pass: number, now = Date.now()) => change(null, async (w) => {
  const i = await paper(id), log = (await db.ticks.where('itemId').equals(id).toArray()).sort((a, b) => a.date.localeCompare(b.date)); let best = 0
  for (const t of log) { const to = Math.min(t.n ?? 0, pass - 1); if ((t.n ?? 0) >= pass) { if (to > best) await w.put('ticks', { ...t, n: to, updatedAt: now }); else await w.remove('ticks', t.id) } best = Math.max(best, to) }
  if (i.state === 'read') await w.put('items', { ...i, state: 'now', updatedAt: now })
})
/** One pass can be enough. */
export const paperRead = (id: string, date = ymd(), now = Date.now()) => change('Read. That is one more.', async (w) => { const i = await paper(id); if (!(await db.ticks.where('itemId').equals(id).count())) await w.put('ticks', { id: `${id}/${date}`, itemId: id, date, createdAt: now, updatedAt: now }); await w.put('items', { ...i, state: 'read', updatedAt: now }) })
/** Something saved to read that turns out to be a book. Its link and the reason it was saved come along. */
export const makeBook = (id: string, now = Date.now()) => change('Moved to your books', async (w) => { const i = await item(id); if (i.kind === 'reading') await w.put('items', { ...i, kind: 'book', updatedAt: now }) })
/** The boxes in My Life, in the person's own order. null goes back to the usual one. */
export const orderTiles = (ids: string[] | null) => change(ids ? 'Moved' : 'Back to the usual order', async (w) => { const p = await prefs(), { tiles: was, ...rest } = p; await w.put('prefs', ids ? { ...p, tiles: validOrder(keepOrder(ids, was)) } : rest) })
/** One line for a month's jar. Empty takes it away. */
export const setProud = (month: string, text: string) => vetted([text], () => change(text.trim() ? 'Kept in the jar' : 'Taken out', async (w) => { const p = await prefs(), { [month]: _, ...rest } = p.proud ?? {}; await w.put('prefs', { ...p, proud: validProud(text.trim() ? { ...rest, [month]: text.trim() } : rest) }) }))
/** Goals for a year: for all books, for each kind, or for none. Each stands alone. */
export const setBookGoals = (year: string, g: Partial<Record<'all' | (typeof GENRES)[number], number | null>>) => change(Object.values(g).some(Boolean) ? 'Goal saved' : 'Goal taken away', async (w) => {
  const p = await prefs(), out: Record<string, number> = { ...p.books }; for (const [k, n] of Object.entries(g)) { const key = k === 'all' ? year : `${year}/${k}`; if (n) out[key] = Math.round(n); else delete out[key] }
  await w.put('prefs', { ...p, books: validGoals(out) })
})
// ---- shopping and the week's meals
/** Puts things on the list. One that was bought before comes back with its history; one already there is left alone. */
async function listUp(w: Writer, names: string[], now: number): Promise<number> {
  const had = await db.items.where('kind').equals('buy').toArray(); let n = 0
  for (const title of names.map((x) => tidy(x, 120)).filter(Boolean)) {
    const old = had.find((x) => sameThing(x.title, title)); if (old?.state === 'need') continue
    const i: Item = old ? { ...old, state: 'need', createdAt: now + n, updatedAt: now } : made('buy', { title }, now + n); await w.put('items', i); if (old) old.state = 'need'; else had.push(i); n++
  }
  if (n) await openPage(w, 'meals', now); return n
}
const sayListed = (n: number) => (n === 0 ? 'Already on your shopping list' : n === 1 ? '1 thing on your shopping list' : `${n} things on your shopping list`)
export const addBuys = (names: string[], now = Date.now()) => vetted(names, () => change(sayListed, (w) => listUp(w, names, now)))
/** Into the basket, or back on the list. */
export const tickBuy = (id: string, now = Date.now()) => change(null, async (w) => { const i = await item(id); await w.put('items', { ...i, state: i.state === 'got' ? 'need' : 'got', updatedAt: now }) })
/** Everything in the basket is home. It is remembered, so it can go back on the list with one tap. */
export const doneShopping = (now = Date.now()) => change((n: number) => (n === 1 ? '1 thing bought' : `${n} things bought`), async (w) => { const l = (await db.items.where('kind').equals('buy').toArray()).filter((i) => i.state === 'got'); for (const i of l) await w.put('items', { ...i, state: 'home', fields: { ...i.fields, times: String(Number(i.fields.times ?? 0) + 1) }, updatedAt: now }); return l.length })
/** Tasks that were things to buy. The tasks go to the Archive, the things on the list. */
export const tasksToShopping = (ids: string[], now = Date.now()) => change(sayListed, async (w) => { const items = await db.items.toArray(), s = await live(); let n = 0; for (const id of ids) { const t = await task(id), l = shoppingIn(t, items); if (!l || s?.taskId === id) continue; n += await listUp(w, l, now + n); await setAside(w, t, { status: 'dropped' }, now) } return n })
export const planMeal = (date: string, title: string, meal: string | null, now = Date.now()) => vetted([title], () => change('Planned', async (w) => { if (!tidy(title)) return; await w.put('items', made('plate', { title, date, fields: meal ? { meal } : {} }, now)); await openPage(w, 'meals', now) }))
/** Keeps something as a plan, with a day or for someday, or makes it a task again. A day it had to be done by becomes the day it is planned for, and the other way round. */
export const setPlan = (id: string, on: boolean, day: string | null, now = Date.now()) => change(on ? sayPlan(day, now) : 'A task now', async (w) => { const t = await task(id); if (!on) { await w.put('tasks', { ...t, plan: false, due: t.due ?? (t.aim && t.aim >= ymd(now) ? t.aim : null), aim: null, updatedAt: now }); return } await setAside(w, t, { plan: true, aim: day, due: null }, now) })
/** A chore that comes round by itself. One already on the list under that name starts to repeat. */
export const addChore = (title: string, repeat: NonNullable<Task['repeat']>, now = Date.now()) => vetted([title], () => change('It comes round by itself now', async (w) => { const name = tidy(title); if (!name) return; await openPage(w, 'home', now); const had = (await db.tasks.where('status').equals('open').toArray()).find((t) => t.areaId === 'home' && sameThing(t.title, name)); await w.put('tasks', had ? { ...had, repeat, updatedAt: now } : { ...blankTask(name, 'home', '', now), itemId: null, sorted: true, repeat }) }))
/** The steps of a routine as tasks. Ones still open under the same name are not added twice. */
export const linesToTasks = (itemId: string, lines: string[], now = Date.now()) => change((n: number) => (n === 0 ? 'Already on your list' : n === 1 ? 'Added 1 task' : `Added ${n} tasks`), async (w) => {
  const i = await item(itemId), page = pageOf(i), had = new Set((await db.tasks.where('itemId').equals(itemId).toArray()).filter((t) => t.status === 'open').map((t) => t.title)), fresh = [...new Set(lines.map((l) => tidy(l)).filter(Boolean))].filter((l) => !had.has(l)).slice(0, 50)
  for (const [n, title] of fresh.entries()) await w.put('tasks', { id: uid(), title, step: null, note: '', areaId: page, status: 'open', minutes: 5, due: null, anchorDate: null, anchoredAt: now + n, createdAt: now + n, updatedAt: now + n, completedAt: null, assessmentId: null, aim: null, leftOff: '', leftAt: null, itemId, repeat: null, wakes: null, after: null, star: false })
  return fresh.length
})
export const keepDraft = (itemId: string, now = Date.now()) => change('A copy is kept', async (w) => { const i = await item(itemId); await w.put('drafts', { id: uid(), itemId, body: i.body, words: countWords(i.body), createdAt: now, updatedAt: now }) })
/** Going back to a kept copy first keeps the draft of now, so neither is lost. */
export const restoreDraft = (id: string, now = Date.now()) => change('The kept copy is back. The other one is kept too.', async (w) => {
  const d = await db.drafts.get(id); if (!d) return; const i = await item(d.itemId)
  if (i.body && i.body !== d.body) await w.put('drafts', { id: uid(), itemId: i.id, body: i.body, words: countWords(i.body), createdAt: now, updatedAt: now })
  await w.put('items', { ...i, body: d.body, updatedAt: now })
})
export const removeDraft = (id: string) => change('Copy deleted', (w) => w.remove('drafts', id))
export const FILE_MAX = 15 * 1024 * 1024
export const addFile = (itemId: string, f: { name: string; mime: string; data: ArrayBuffer }, now = Date.now()) => change('File added', async (w) => { await item(itemId); if (f.data.byteLength > FILE_MAX) throw new Error('big'); const id = uid(); await w.put('files', { id, itemId, name: f.name.slice(0, 200), mime: f.mime.slice(0, 100), size: f.data.byteLength, createdAt: now, updatedAt: now }); await w.put('blobs', { id, data: f.data }) })
export const removeFile = (id: string) => change('File deleted', async (w) => { await w.remove('files', id); await w.remove('blobs', id) })
/** Adds what is new and says how many were already there. Nothing the person wrote is changed. */
export const addSources = (list: Source[], now = Date.now()) => change((r: { added: number; had: number }) => `Added ${r.added}${r.had ? `. ${r.had} already here` : ''}`, async (w) => {
  const all: Source[] = (await db.items.where('kind').equals('paper').toArray()).map((i) => ({ title: i.title, fields: i.fields })); let added = 0
  for (const [n, s] of list.entries()) { if (all.some((x) => sameSource(s, x))) continue; const i = made('paper', { title: s.title, fields: s.fields }, now + n); await w.put('items', i); all.push(s); added++ }
  if (added) await openPage(w, 'research', now)
  return { added, had: list.length - added }
})
// ---- practice cards
export const saveCard = (id: string | null, p: Pick<Card, 'topic' | 'front' | 'back'>, itemId: string | null = null, now = Date.now()) => vetted([p.front, p.back], () => change('Card saved', async (w) => { const front = p.front.trim().slice(0, 1000), back = p.back.trim().slice(0, 2000); if (!front || !back) return; const had = id ? await db.cards.get(id) : undefined; await w.put('cards', { due: ymd(now), gap: 0, seen: 0, itemId, ...had, topic: tidy(p.topic, 80), front, back, ...kept(had, now) }); await openPage(w, 'study', now) }))
export const addCards = (text: string, topic: string, now = Date.now()) => vetted([text], () => change((n: number) => (n === 1 ? 'Added 1 card' : `Added ${n} cards`), async (w) => {
  const had = new Set((await db.cards.toArray()).map((c) => c.front)), list = readCards(text).filter((c) => !had.has(c.front))
  for (const [i, c] of list.entries()) await w.put('cards', { id: uid(), topic: tidy(topic, 80), ...c, due: ymd(now), gap: 0, seen: 0, itemId: null, createdAt: now + i, updatedAt: now + i })
  if (list.length) await openPage(w, 'study', now)
  return list.length
}))
export const answerCard = (id: string, how: Recall, now = Date.now()) => change(null, async (w) => { const c = await db.cards.get(id); if (!c) return; const gap = nextGap(c.gap, how); await w.put('cards', { ...c, gap, seen: c.seen + 1, due: addDays(ymd(now), gap), updatedAt: now }) })
export const removeCard = (id: string) => change('Card deleted', (w) => w.remove('cards', id))
/** The person's own name for a space. Empty goes back to Bloom's. */
export const renameSpace = (id: string, name: string, now = Date.now()) => { const words = tidy(name, 30); return vetted([words], () => change('Renamed', async (w) => { const m = moduleById(id), had = await db.modules.get(id); if (m?.kind === 'page') await w.put('modules', { id, size: had?.size ?? (m.starts === 'open' ? 'simple' : 'tucked'), changedAt: had?.changedAt ?? now, ...(words && words !== m.name && { name: words }) }) })) }
/** Its part of life and the space that goes with it. What sits in a goal, project or assignment stays there. */
async function placed(t: Task, part: string, now: number): Promise<{ t: Task; a: Area | undefined }> {
  const a = areasOf((await prefs()).wheel).find((x) => x.id === part), rows = await db.modules.toArray(), open = (id: string) => (rows.find((r) => r.id === id)?.size ?? (moduleById(id)?.starts === 'open' ? 'simple' : 'tucked')) !== 'tucked'
  return { a, t: { ...t, part: a?.id ?? 'none', sorted: true, ...(a && !t.assessmentId && !t.itemId && { areaId: pageFor(a, t.areaId, open) }), updatedAt: now } }
}
/** Which part of life a task feeds, or 'none'. */
export const setPart = (id: string, part: string, now = Date.now()) => change((a: Area | undefined) => (a ? `Now part of ${a.name}` : 'Not on the wheel'), async (w) => { const x = await placed(await task(id), part, now); await w.put('tasks', x.t); return x.a })
export const setItemPart = (id: string, part: string, now = Date.now()) => change((a: Area | undefined) => (a ? `Now part of ${a.name}` : 'Changed'), async (w) => { const i = await item(id), a = areasOf((await prefs()).wheel).find((x) => x.id === part); if (a) await w.put('items', { ...i, fields: { ...i.fields, area: a.id }, updatedAt: now }); return a })
/** Inbox: what it is and which part of life it is for, in one tap. `areaId` is the space Bloom read from its words, if any. */
export const sortInto = (id: string, kind: TaskKind, part: string | null, areaId: string | null = null, now = Date.now()) => change((where: string) => `Kept in ${where}`, async (w) => {
  const had = await task(id); if (kind !== 'task') { const { part: _, ...rest } = had; await w.put('tasks', { ...rest, kind, areaId: null, sorted: true, updatedAt: now }); return 'your brain dump' }
  const { t, a } = await placed({ ...had, kind, areaId }, part ?? 'none', now); await w.put('tasks', t); await openPage(w, t.areaId, now)
  return a?.name ?? 'My Life'
})
/** Only something on the mind after all. It leaves today and the clock stops; its day and steps are kept, in case it turns back into a task. */
export const toThought = (id: string, kind: TaskKind = 'thought', now = Date.now()) => change('In your brain dump', async (w) => {
  const t = await task(id), s = await live(), p = await prefs(); if (s?.taskId === id) { await w.put('sessions', ended(s, 'stopped', now)); await rested(w) }
  if (p.nowTaskId === id) await w.put('prefs', { ...(await prefs()), nowTaskId: null })
  for (const d of await db.days.toArray()) if (d.plan?.includes(id)) await w.put('days', { ...d, plan: d.plan.filter((x) => x !== id) })
  await w.put('tasks', { ...t, kind, status: 'open', completedAt: null, anchorDate: null, sorted: true, updatedAt: now })
})
/** An idea becomes something to do, or a project. The idea itself goes to the Archive then, so its words are never lost. */
export const ideaTo = (id: string, to: 'task' | 'project', now = Date.now()) => change((where: string) => where, async (w) => {
  const t = await task(id); if (to === 'task') { await w.put('tasks', { ...t, kind: 'task', status: 'open', completedAt: null, anchorDate: null, sorted: t.areaId ? t.sorted : false, updatedAt: now }); return t.areaId ? 'Now a task' : 'Now a task, in your Inbox' }
  const p = made('project', { title: t.title, body: t.note }, now, t.areaId ?? undefined); await w.put('items', p); await openPage(w, pageOf(p), now); await w.put('tasks', { ...t, status: 'dropped', anchorDate: null, updatedAt: now })
  return `Now a project in ${(await db.modules.get(pageOf(p)))?.name ?? moduleById(pageOf(p))!.name}`
})
/** One answer in "How I work best". An empty answer is taken away. */
export const saveManual = (id: string, ask: string, body: string, now = Date.now()) => vetted([body], () => change(null, async (w) => {
  const key = manualId(id), had = await db.items.get(key); if (!body.trim()) { if (had) await w.remove('items', key); return }
  await w.put('items', had ? { ...had, body: body.trim().slice(0, 4000), updatedAt: now } : { ...made('howto', { title: ask, body: body.trim().slice(0, 4000) }, now), id: key })
}), true)
export const hideWaiting = (id: string, now = Date.now()) => change('Hidden for today', async (w) => { const d = await day(ymd(now)); await w.put('days', { ...d, waitOff: [...(d.waitOff ?? []), id] }) })
export const setWaiting = (waiting: boolean) => change(null, async (w) => w.put('prefs', { ...(await prefs()), waiting }))
/** Old things nobody has touched, out of the Inbox in one go. Anything with a day, or on today, stays. */
export const archiveOld = (ids: string[], now = Date.now()) => change((n: number) => `Archived ${n === 1 ? '1 thing' : `${n} things`}`, async (w) => { let n = 0; for (const id of ids) { const t = await task(id); if (t.status !== 'open' || t.due || t.anchorDate || t.repeat) continue; await w.put('tasks', { ...t, status: 'dropped', updatedAt: now }); n++ } return n })
