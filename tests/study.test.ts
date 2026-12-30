import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { clearNotice, getNotice } from '../src/core/change.ts'
import { addDays, DAY, ymd } from '../src/core/dates.ts'
import { suggest } from '../src/core/day.ts'
import { BloomDB, db, init, load } from '../src/core/db.ts'
import { shapeOf } from '../src/core/shape.ts'
import { coming, find, findRequirements, happensOn, itemsOn, lastNote, marks, nextStep, slipped, spareDays, spread, stepsFor, weekAhead } from '../src/core/study.ts'
import { SupportNeeded } from '../src/safety/index.ts'

const NOW = Date.now(), today = ymd(NOW), day = (n: number) => addDays(today, n)
const add = async (p: act.AssessmentEdit = {}) => (await act.saveAssessment(null, { title: 'Essay', due: day(14), ...p }))!
const steps = (id: string, n = 3) => act.addSteps(id, Array.from({ length: n }, (_, i) => ({ title: `Step ${i + 1}`, minutes: 20 })))
const wipe = async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); clearNotice(); await init() }
beforeEach(wipe)

describe('the plan back from a deadline', () => {
  it('keeps days spare, starts today and never passes the deadline', () => {
    expect(spread(3, '2027-03-01', '2027-03-15')).toEqual(['2027-03-01', '2027-03-07', '2027-03-13'])
    for (let n = 1; n < 30; n++) for (let d = 0; d < 40; d++) { const due = addDays('2027-03-20', d), p = spread(n, '2027-03-20', due) as string[]; expect(p).toHaveLength(n); expect(p[0]).toBe('2027-03-20'); expect([...p].sort()).toEqual(p); expect(p.at(-1)! <= due).toBe(true) }
    expect(spareDays('2027-03-01', '2027-03-02')).toBe(0); expect(spread(2, '2027-03-05', '2027-03-04')).toEqual([null, null]); expect(spread(2, '2027-03-05', null)).toEqual([null, null])
  })
  it('spreads what is left again after a gap, and leaves the deadline and finished steps alone', async () => {
    const id = await add(); await steps(id); const first = nextStep((await load()).tasks, id)!; await act.complete(first.id)
    const later = NOW + 8 * DAY, at = ymd(later); expect(slipped((await load()).tasks, id, at)).toBe(true)
    await act.replan(id, later); const s = await load(), left = stepsFor(s.tasks, id).filter((t) => t.status === 'open')
    expect(slipped(s.tasks, id, at)).toBe(false); expect(left[0]!.aim).toBe(at); expect(s.assessments[0]!.due).toBe(day(14)); expect((await db.tasks.get(first.id))!.aim).toBe(first.aim)
  })
  it('a planned step is never called due', async () => { const id = await add(); await steps(id); expect((await load()).tasks.every((t) => t.due === null)).toBe(true); expect(coming(await load(), day(5)).map((i) => i.kind)).not.toContain('due') })
})

describe('assignments', () => {
  it('opens the Study page and keeps it there', async () => { await add(); await act.setModule('study', false); expect(shapeOf(await load(), undefined, NOW).pages.map((p) => p.id)).toContain('study') })
  it('only the next step is suggested', async () => { const id = await add(); await steps(id); expect(suggest((await load()).tasks, today, NOW).map((x) => x.task.title)).toEqual(['Step 1']) })
  it('handing in closes the open steps; opening again or Undo brings exactly those back', async () => {
    const id = await add(); await steps(id); const [a, b, c] = stepsFor((await load()).tasks, id); await act.complete(a!.id); await act.remove(b!.id)
    const states = async () => Promise.all([a!, b!, c!].map(async (t) => (await db.tasks.get(t.id))?.status))
    await act.handIn(id, NOW + 5000); expect(await states()).toEqual(['done', undefined, 'dropped']); await getNotice()!.undo!(); expect(await states()).toEqual(['done', undefined, 'open'])
    await act.handIn(id, NOW + 6000); await act.reopenAssessment(id); expect(await states()).toEqual(['done', undefined, 'open']); expect((await load()).assessments[0]!.status).toBe('open')
  })
  it('requirements can be added once, ticked and removed', async () => { const id = await add(); await act.addRequirements(id, 'Use APA\nUse APA\n\nCompare two methods'); let r = (await db.assessments.get(id))!.rubric; expect(r.map((x) => x.text)).toEqual(['Use APA', 'Compare two methods']); await act.tickRequirement(id, r[0]!.id); await act.removeRequirement(id, r[1]!.id); r = (await db.assessments.get(id))!.rubric; expect(r).toMatchObject([{ covered: true }]) })
  it('finds requirement lines and leaves chatter out', () => expect(findRequirements('Welcome to the module.\n1. Compare two research methods\n• 2,000 words, APA style\nThe essay must include a limitations section. We hope you enjoy it.')).toEqual(['Compare two research methods', '2,000 words, APA style', 'The essay must include a limitations section.']))
  it('marks count only work with a mark and a weight', () => { const a = (grade: number | null, weight: number | null) => ({ grade, weight }) as never; expect(marks([a(70, 40), a(60, 10), a(null, 50), a(90, null)])).toEqual({ mark: 68, weight: 50 }); expect(marks([a(70, null)])).toBeNull() })
  it('a module holding something cannot be removed', async () => { const c = (await act.saveCourse(null, { name: 'Methods' }))!; await add({ courseId: c }); await expect(act.removeCourse(c)).rejects.toThrow(); await act.saveCourse(c, { finished: true }); expect((await load()).courses[0]).toMatchObject({ name: 'Methods', finished: true }) })
  it('keeps numbers sensible', async () => { const id = await add({ weight: 400, grade: -3 }); expect(await db.assessments.get(id)).toMatchObject({ weight: 100, grade: 0 }) })
  it('counts the week ahead', async () => { const id = await add({ due: day(5) }); await steps(id, 2); expect(weekAhead(await load(), today)).toEqual({ minutes: 40, deadlines: 1 }) })
  it('crisis wording is not saved', async () => { await expect(act.saveAssessment(null, { title: 'I want to end my life' })).rejects.toBeInstanceOf(SupportNeeded); expect(await db.assessments.count()).toBe(0) })
})

describe('picking up again', () => {
  it('keeps the note on the step and shows it on the assignment, even once the step is done', async () => { const id = await add(); await steps(id); const t = nextStep((await load()).tasks, id)!; await act.leaveNote(t.id, 'Halfway through page 4'); await act.complete(t.id); expect(lastNote((await load()).tasks, id)?.leftOff).toBe('Halfway through page 4') })
  it('skipping keeps an older note', async () => { const [t] = await act.capture('Read'); await act.leaveNote(t!.id, 'Page 9'); await act.leaveNote(t!.id, null); expect((await db.tasks.get(t!.id))!.leftOff).toBe('Page 9') })
})

describe('calendar', () => {
  const event = { title: 'Lecture', date: today, start: '09:00', end: '11:00', weekly: true, until: day(14), courseId: null, note: '' }
  it('repeats weekly until its last day', async () => { await act.saveEvent(null, event); const e = (await load()).events[0]!; expect([0, 1, 7, 14, 21, -7].map((n) => happensOn(e, day(n)))).toEqual([true, false, true, true, false, false]) })
  it('shows each thing once, on its day', async () => {
    await act.saveEvent(null, event); const id = await add({ due: day(1) }); await act.capture('Pay rent', { due: day(1) }); await act.capture('Call', { anchorDate: day(1) }); await steps(id, 1)
    expect(itemsOn(await load(), day(1)).map((i) => i.kind)).toEqual(['work', 'due', 'anchor']); expect(itemsOn(await load(), today).map((i) => i.kind)).toEqual(['event', 'aim'])
  })
  it('search finds finished things and notes', async () => { const [t] = await act.capture('Buy lamp', { note: 'blue shade' }); await act.complete(t!.id); await add({ brief: 'grounded theory' }); const s = await load(); expect(find(s, 'BLUE lamp').map((x) => x.about)).toEqual(['Done']); expect(find(s, 'theory')[0]!.kind).toBe('assessment'); expect(find(s, ' ')).toEqual([]) })
})

describe('keeping data', () => {
  it('a backup brings back modules, assignments, steps, notes and the calendar', async () => {
    const c = (await act.saveCourse(null, { name: 'Methods', credits: 15 }))!, id = await add({ courseId: c, weight: 40 }); await steps(id); await act.addRequirements(id, 'APA'); await act.leaveNote(nextStep((await load()).tasks, id)!.id, 'Page 2'); await act.saveEvent(null, { title: 'Class', date: today, start: null, end: null, weekly: false, until: null, courseId: c, note: '' })
    const pick = async () => { const s = await load(); return [s.courses, s.assessments, s.events, s.tasks.sort((a, b) => a.createdAt - b.createdAt)] }, was = await pick(), file = await exportAll()
    await wipe(); expect(await importAll(file)).toBe(6); expect(await pick()).toEqual(was); expect(await importAll(file)).toBe(0)
  })
  it('drops nonsense and loose links', async () => { await importAll(JSON.stringify({ app: 'bloom', version: 2, tasks: [{ id: 't', title: 'x', assessmentId: 'gone' }], assessments: [{ id: 'a' }, { id: 'b', title: 'B', rubric: 'no', weight: 'x', kind: 'evil' }], events: [{ id: 'e', title: 'E', date: 'soon' }] })); const s = await load(); expect(s.tasks[0]!.assessmentId).toBeNull(); expect(s.assessments).toMatchObject([{ id: 'b', kind: 'coursework', rubric: [], weight: null }]); expect(s.events).toEqual([]) })
  it('upgrades a first-version database without losing anything', async () => {
    const old = new Dexie('old-bloom'); old.version(1).stores({ tasks: 'id, status, anchorDate, areaId', days: 'id', sessions: 'id, outcome, taskId', modules: 'id', offers: 'id', basics: 'id', prefs: 'id', history: 'id, at' })
    await old.table('tasks').put({ id: 'a', title: 'Keep me', status: 'open' }); await old.table('prefs').put({ id: 'prefs', welcomed: true, theme: 'lilac', mode: 'auto' }); old.close(); const now = new BloomDB('old-bloom'); expect(await now.tasks.get('a')).toMatchObject({ title: 'Keep me', assessmentId: null, aim: null, leftOff: '', leftAt: null }); expect(await now.prefs.get('prefs')).toMatchObject({ welcomed: true, theme: 'cream', mode: 'light' }); now.close()
  })
})
