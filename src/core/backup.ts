import type { Assessment, Course, EventRow, Prefs, Session, Task } from './types.ts'
import { doneSteps, putDone, readSubs, STEPS_MAX, DONE_MAX } from './steps.ts'
import { validGoals } from './books.ts'
import { HOURS_MAX, PARTS_MAX } from './learn.ts'
import { validProud } from './jar.ts'
import { validOrder } from './order.ts'
import { validWheel } from './wheel.ts'
import { validBlocksOfDay } from './blocks.ts'
import { db, firstBasics, freshPrefs, init, load } from './db.ts'
import { change, clearNotice } from './change.ts'
import { blockById, validBlocks } from './compose.ts'
import { NOTE_MAX, TIMER_MAX, timerLength } from './day.ts'
import { readMoney, readRow, SHAPED, texts } from './schema.ts'
import { isHm, isYmd } from './dates.ts'
import { forgetDevice } from './device.ts'
import { TOOK_MAX } from './honest.ts'
import { BACK, EVERY } from './still.ts'
import { validMusic } from './music.ts'
import { moduleById } from './modules.ts'

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj).slice(0, 20_000) : [])

export async function exportAll(): Promise<string> {
  // Recordings stay on the device: they would make the file huge. Their words are in it once saved.
  const { voice: _, ...rest } = await load()
  return JSON.stringify({ app: 'bloom', version: 6, exportedAt: new Date().toISOString(), ...rest, items: await db.items.toArray() }, null, 2)
}

/** Words and days together, so that dropping a bad step never moves the days of the others. */
const readDone = (r: Raw): Pick<Task, 'did' | 'didOn'> => { const did = Array.isArray(r.did) ? r.did : [], on = Array.isArray(r.didOn) ? r.didOn : null, x = putDone(doneSteps({ step: null, did: did as string[], ...(on && { didOn: on as string[] }) }).flatMap((s) => { const t = text(s.text, 200).trim(); return t ? [{ text: t, on: isYmd(s.on) ? s.on : '' }] : [] })); return on ? x : { did: x.did! } }
const REPEAT = ['day', 'week', 'fortnight', 'month', 'quarter', 'year'] as const
function readTask(r: Raw, now: number): Task | null {
  const id = text(r.id, 120), title = text(r.title, 200).trim()
  if (!id || !title) return null
  return {
    id, title, step: text(r.step, 200) || null, note: text(r.note, NOTE_MAX), areaId: moduleById(text(r.areaId, 20))?.kind === 'page' ? text(r.areaId, 20) : null,
    status: r.status === 'done' || r.status === 'dropped' ? r.status : 'open', minutes: Math.min(TIMER_MAX, Math.max(1, num(r.minutes, 15))), due: isYmd(r.due) ? r.due : null, anchorDate: isYmd(r.anchorDate) ? r.anchorDate : null,
    anchoredAt: num(r.anchoredAt, now), createdAt: num(r.createdAt, now), updatedAt: Math.min(now, num(r.updatedAt, 1)), completedAt: typeof r.completedAt === 'number' ? r.completedAt : null,
    assessmentId: text(r.assessmentId, 120) || null, aim: isYmd(r.aim) ? r.aim : null, leftOff: text(r.leftOff, 500), leftAt: typeof r.leftAt === 'number' ? r.leftAt : null,
    ...(r.kind === undefined ? {} : { kind: (['task', 'thought', 'idea', 'worry', 'note'] as const).find((k) => k === r.kind) ?? null }), ...(r.did === undefined ? {} : readDone(r)), ...(r.subs === undefined ? {} : { subs: list(r.subs).slice(0, STEPS_MAX + DONE_MAX).flatMap((x) => { const of = text(x.of, 200).trim(), l = readSubs(x.list, (v) => text(v, 200).trim(), isYmd); return of && l.length ? [{ of, list: l }] : [] }) }), ...(r.steps === undefined ? {} : { steps: texts(40, 200)(r.steps) as string[] }), ...(typeof r.usual === 'number' && Number.isFinite(r.usual) ? { usual: timerLength(r.usual) } : {}), ...(isObj(r.took) && num(r.took.min, 0) >= 1 ? { took: { min: Math.min(TOOK_MAX, Math.round(num(r.took.min, 0))), at: Math.min(now, num(r.took.at, 0)) } } : {}), ...(text(r.withWho, 60).trim() ? { withWho: text(r.withWho, 60).trim() } : {}),
    itemId: text(r.itemId, 120) || null, repeat: REPEAT.find((x) => x === r.repeat) ?? null, wakes: isYmd(r.wakes) && !(isYmd(r.due) && r.wakes > r.due) ? r.wakes : null, after: text(r.after, 120) || null, star: r.star === true, ...(typeof r.rank === 'number' && r.rank >= 0 && r.rank < 1e6 && { rank: Math.floor(r.rank) }), ...(r.sorted === true && { sorted: true }), ...(r.status === 'done' && text(r.copyId, 120) && { copyId: text(r.copyId, 120) }), ...(r.status === 'done' && REPEAT.includes(r.repeated as never) && { repeated: r.repeated as Task['repeat'] }), ...(typeof r.plan === 'boolean' && { plan: r.plan }), ...(r.turned === true && { turned: true as const }), ...(/^(?:[a-z]{2,12}|own-[\w-]{1,60})$/.test(text(r.part, 70)) && { part: text(r.part, 70) }), ...(r.noHour === true && { noHour: true }), ...(r.role === 'dream' || r.role === 'deadline' || r.role === 'upkeep' ? { role: r.role } : {}),
  }
}
/** Finished timers only. A timer that was running when the backup was made belongs to that device. */
function readSession(r: Raw): Session | null {
  const id = text(r.id, 120), taskId = text(r.taskId, 120), at = num(r.startedAt, 0), end = num(r.endedAt, 0); if (!id || !taskId || !at || end < at || (r.outcome !== 'done' && r.outcome !== 'stopped')) return null
  const how = (['all', 'part', 'some'] as const).find((h) => h === r.how)
  return { id, taskId, startedAt: at, plannedMin: Math.min(100_000, Math.max(1, num(r.plannedMin, 5))), endsAt: num(r.endsAt, end), leftMs: null, outcome: r.outcome, endedAt: end, ranMin: some(r.ranMin, 100_000), ...(how ? { how } : {}) }
}
const some = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : null)
const stamps = (r: Raw, now: number) => ({ createdAt: num(r.createdAt, now), updatedAt: Math.min(now, num(r.updatedAt, 1)) })
function readCourse(r: Raw, now: number): Course | null { const id = text(r.id, 120), name = text(r.name, 120).trim(); return id && name ? { id, name, term: text(r.term, 80), credits: some(r.credits, 1000), teacher: text(r.teacher, 200), finished: r.finished === true, ...((r.track === 'career' || r.track === 'degree') && { track: r.track }), ...(Array.isArray(r.parts) && { parts: list(r.parts).slice(0, PARTS_MAX).flatMap((p) => { const pid = text(p.id, 120), said = text(p.name, 120).trim(), h = some(p.hours, HOURS_MAX); return pid && said ? [{ id: pid, name: said, ...(h && { hours: h }), ...(isYmd(p.on) && { on: p.on }) }] : [] }) }), ...(some(r.hours, HOURS_MAX) && { hours: some(r.hours, HOURS_MAX) }), ...(text(r.group, 120).trim() && { group: text(r.group, 120).trim() }), ...(typeof r.rank === 'number' && r.rank >= 0 && r.rank < 1e6 && { rank: Math.floor(r.rank) }), ...(text(r.url, 500) && { url: text(r.url, 500) }), ...(isYmd(r.ended) && { ended: r.ended }), ...stamps(r, now) } : null }
function readAssessment(r: Raw, now: number): Assessment | null {
  const id = text(r.id, 120), title = text(r.title, 200).trim(); if (!id || !title) return null
  return { id, title, courseId: text(r.courseId, 120) || null, kind: r.kind === 'exam' || r.kind === 'project' ? r.kind : 'coursework', due: isYmd(r.due) ? r.due : null, weight: some(r.weight, 100), grade: some(r.grade, 100), brief: text(r.brief, 20_000), status: r.status === 'done' || r.status === 'dropped' ? r.status : 'open', completedAt: typeof r.completedAt === 'number' ? r.completedAt : null,
    rubric: list(r.rubric).slice(0, 200).map((x, i) => ({ id: text(x.id, 120) || String(i), text: text(x.text, 300).trim(), covered: x.covered === true })).filter((x) => x.text), ...stamps(r, now) }
}
function readEvent(r: Raw, now: number): EventRow | null {
  const id = text(r.id, 120), title = text(r.title, 200).trim(); if (!id || !title || !isYmd(r.date)) return null
  return { id, title, date: r.date, start: isHm(r.start) ? r.start : null, end: isHm(r.end) ? r.end : null, weekly: r.weekly === true, until: isYmd(r.until) ? r.until : null, courseId: text(r.courseId, 120) || null, note: text(r.note, 2000), ...(typeof r.leave === 'number' && r.leave >= 0 && r.leave <= 600 && { leave: Math.round(r.leave) }), ...stamps(r, now) }
}
const AREAS: Raw = { study: 'study', work: 'work', home: 'home', wellbeing: 'me' }
/** FirstStep keeps more than Bloom does so far. Open tasks come across; nothing in FirstStep changes. */
const fromFirstStep = (r: Raw): Raw => ({ ...r, id: `fs-${text(r.id, 110)}`, areaId: AREAS[text(r.area, 20)], anchorDate: null, status: 'open' })

/** On a new device, a Bloom backup also brings your look and layout. */
function readPrefs(r: Raw): Partial<Prefs> {
  const one = <T extends string>(v: unknown, of: readonly T[]) => of.find((x) => x === v), out: Partial<Prefs> = {}
  const theme = one(r.theme, ['cream', 'lilac', 'blossom', 'mint', 'sky', 'quiet']), mode = one(r.mode, ['auto', 'light', 'dark']), view = one(r.anchorView, ['auto', 'cards', 'single', 'clock']), study = one(r.studyView, ['auto', 'cards', 'single', 'timeline']), offers = one(r.offers, ['off', 'seldom', 'normal'])
  const letters = one(r.letters, ['clear', 'airy', 'story']), size = one(r.size, ['normal', 'large']); if (letters) out.letters = letters; if (size) out.size = size
  if (theme) out.theme = theme; if (mode) out.mode = mode; if (view) out.anchorView = view; if (offers) out.offers = offers
  if (study) out.studyView = study
  if (typeof r.calm === 'boolean') out.calm = r.calm
  if (r.waiting === false) out.waiting = false
  for (const k of ['moving', 'glance', 'targets', 'shelf'] as const) if (r[k] === false) out[k] = false
  if (Array.isArray(r.blocks)) out.blocks = validBlocksOfDay(r.blocks); if (r.weekends === true) out.weekends = true
  if (Array.isArray(r.wheel)) out.wheel = validWheel(r.wheel)
  if (isObj(r.books)) out.books = validGoals(r.books)
  if (isObj(r.proud)) out.proud = validProud(r.proud)
  if (Array.isArray(r.tiles)) out.tiles = validOrder(r.tiles)
  if (Array.isArray(r.setup)) out.setup = texts(12, 80)(r.setup) as string[]
  if (r.askFirst === false) out.askFirst = false
  if (isObj(r.still)) { const q = r.still, every = Number(q.every); out.still = { on: q.on !== false, every: (EVERY as readonly number[]).includes(every) ? every : 25, sound: q.sound !== false, nightQuiet: q.nightQuiet === true, ...((BACK as readonly unknown[]).includes(q.back) ? { back: q.back as number } : {}) } }
  if (typeof r.timerMin === 'number' && Number.isFinite(r.timerMin)) { out.timerMin = timerLength(r.timerMin); out.timerByHand = r.timerByHand === true }
  if (isObj(r.health)) out.health = { symptoms: texts(30, 40)(r.health.symptoms) as string[], track: texts(10, 20)(r.health.track) as string[], lighter: r.health.lighter === true, hushed: texts(200, 60)(r.health.hushed) as string[] }
  if (isObj(r.money)) out.money = readMoney(r.money)
  if (Array.isArray(r.music)) out.music = validMusic(r.music)
  if (Array.isArray(r.pins)) out.pins = validBlocks(r.pins.map((id) => ({ id }))).map((b) => b.id).filter((id) => blockById(id)?.canPin)
  if (Array.isArray(r.lockedLayout)) out.lockedLayout = validBlocks(r.lockedLayout)
  return out
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Takes from a backup only the settings still as Bloom first set them here. A choice made on this device stays. */
function fillIn(p: Prefs, look: Partial<Prefs>): Prefs {
  const first = freshPrefs(), { timerMin, timerByHand, ...rest } = look, out: Prefs = { ...p, ...(!p.timerByHand && timerMin !== undefined && { timerMin, timerByHand: timerByHand ?? false }) }
  const take = (to: Raw, from: Raw, was: Raw) => { for (const [k, v] of Object.entries(from)) { if (to[k] === undefined || same(to[k], was[k])) to[k] = v; else if (isObj(to[k]) && isObj(v) && isObj(was[k])) { to[k] = { ...(to[k] as Raw) }; take(to[k] as Raw, v, was[k] as Raw) } } }
  take(out as unknown as Raw, rest, first as unknown as Raw); return out
}
/** Bloom was called Twynd for its first day, so that name still works. Adds what is missing and takes the newer copy of what is here. Never removes anything. */
export async function importAll(json: string, now = Date.now()): Promise<number> {
  let file: unknown; try { file = JSON.parse(json) } catch { file = null }
  if (!isObj(file) || (file.app !== 'bloom' && file.app !== 'twynd' && file.app !== 'firststep')) throw new Error('This is not a Bloom or FirstStep backup file.')
  if (typeof file.version !== 'number' || file.version > 6) throw new Error('This backup comes from a newer version.')
  const own = file.app !== 'firststep', f = file
  const tasks = list(f.tasks).filter((r) => own || r.status === 'open').map((r) => readTask(own ? r : fromFirstStep(r), now)).filter((t): t is Task => t !== null)
  return change((n: number) => (n === 1 ? 'Brought in 1 thing' : `Brought in ${n} things`), async (w) => {
    let n = 0
    if (own) {
      // Newer copy wins, as with tasks.
      for (const c of list(f.courses).map((r) => readCourse(r, now))) if (c && ((await db.courses.get(c.id))?.updatedAt ?? -1) < c.updatedAt) { await w.put('courses', c); n++ }
      for (const a of list(f.assessments).map((r) => readAssessment(r, now))) if (a && ((await db.assessments.get(a.id))?.updatedAt ?? -1) < a.updatedAt) { await w.put('assessments', a); n++ }
      for (const e of list(f.events).map((r) => readEvent(r, now))) if (e && ((await db.events.get(e.id))?.updatedAt ?? -1) < e.updatedAt) { await w.put('events', e); n++ }
      for (const name of SHAPED) for (const raw of list(f[name])) { const row = readRow(name, raw, now); if (row && ((await db[name].get(row.id))?.updatedAt ?? -1) < row.updatedAt) { await w.put(name, row as never); n++ } }
      // An entry without its account would count nowhere, so it is left out.
      for (const e of await db.entries.toArray()) if (!(await db.accounts.get(e.accountId))) { await w.remove('entries', e.id); n-- }
      for (const t of tasks) if (t.assessmentId && !(await db.assessments.get(t.assessmentId))) t.assessmentId = null
    }
    for (const t of tasks) { const had = await db.tasks.get(t.id); if (!had || (own && had.updatedAt < t.updatedAt)) { await w.put('tasks', t); n++ } }
    if (own) {
      for (const s of list(f.sessions).map(readSession)) if (s && !(await db.sessions.get(s.id)) && (await db.tasks.get(s.taskId))) await w.put('sessions', s)
      for (const r of list(f.basics)) { const id = text(r.id, 120), words = text(r.text, 80).trim(); if (id && words && ((had) => !had || (had.text !== words && firstBasics.some((b) => b.id === id && b.text === had.text)))(await db.basics.get(id))) await w.put('basics', { id, text: words, order: num(r.order, now) }) }
      for (const r of list(f.modules)) { const id = text(r.id, 20); if (moduleById(id) && !(await db.modules.get(id)) && (r.size === 'simple' || r.size === 'tucked')) await w.put('modules', { id, size: r.size, changedAt: num(r.changedAt, now), ...(text(r.name, 30).trim() && { name: text(r.name, 30).trim() }) }) }
    }
    const p = { ...freshPrefs(), ...(await db.prefs.get('prefs')) }, next = own && isObj(f.prefs) ? fillIn(p, readPrefs(f.prefs)) : p
    if (!p.welcomed || !same(p, next)) await w.put('prefs', { ...next, welcomed: true })
    return n
  })
}
export async function deleteAll() { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); forgetDevice(); clearNotice(); await init() }
