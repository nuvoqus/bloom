import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { ymd } from '../src/core/dates.ts'
import { roomLeft, blankDay, suggest } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { dumped, inboxOf, isTask, parted } from '../src/core/guess.ts'
import { dropsOf } from '../src/core/jar.ts'
import { asCertificate, looksLikeOne, programmes, unclear } from '../src/core/learn.ts'
import { areasOf, scores } from '../src/core/wheel.ts'

const today = ymd(), add = async (title: string, more = {}) => (await act.capture(title, more))[0]!, split = async () => { const s = await load(); return { ...s, ...parted(s.tasks) } }
const task = async (id: string) => (await load()).tasks.find((t) => t.id === id)!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('a thought is not a task', () => {
  it('lives in the brain dump, and is never offered, counted or asked about', async () => {
    const t = await add('I keep thinking about the sea', { kind: 'thought', sorted: true }); await act.complete(t.id); const s = await split(); expect(s.tasks).toEqual([]); expect(dumped(s.thoughts).map((x) => x.id)).toEqual([t.id]); expect(inboxOf(s)).toEqual([])
    const raw = await load(); expect(suggest(raw.tasks, today, Date.now())).toEqual([]); expect(dropsOf(raw)).toEqual([]); expect(scores(raw, areasOf(), today, today).loose).toEqual([]); expect(roomLeft(s.tasks, blankDay(today))).toBe(2)
  })
  it('something just written down may be a thought until it is sorted, and a task as soon as it is used as one', async () => {
    const t = await add('The way the light falls into the kitchen in winter'); expect(isTask(t)).toBe(false); expect(inboxOf(await split()).length).toBe(1); await act.addToday(t.id); expect(isTask(await task(t.id))).toBe(true); expect(isTask(await add('Pay the rent'))).toBe(true)
  })
  it('turns into a task and back, leaves today, and Undo brings it all back', async () => {
    const t = await add('Buy paint', { areaId: 'home' }); await act.editTask(t.id, { due: today }); await act.addToday(t.id); await act.startNow(t.id); await act.toThought(t.id); let s = await load(); expect(s.sessions.some((x) => x.outcome === 'live')).toBe(false); expect(await task(t.id)).toMatchObject({ kind: 'thought', anchorDate: null, due: today })
    await getNotice()!.undo!(); expect(await task(t.id)).toMatchObject({ anchorDate: today }); await act.toThought(t.id); await act.ideaTo(t.id, 'task'); s = await load(); expect(isTask(s.tasks[0]!)).toBe(true); expect(s.tasks[0]!.due).toBe(today)
  })
  it('sorting a thought puts it in the brain dump without a part of life', async () => { const t = await add('Clouds'); await act.sortInto(t.id, 'idea', 'home'); expect(getNotice()!.text).toBe('Kept in your brain dump'); const x = await task(t.id); expect(x.part).toBeUndefined(); expect(x.areaId).toBeNull() })
})
describe('a task that was a certificate all along', () => {
  const big = async () => { const t = await add('Pottery Basics Specialization', { areaId: 'study', note: 'Paid until June' }); await act.plusSteps(t.id, 'Clay\nGlaze'); for (const x of ['Wedging', 'Coils']) await act.addSub(t.id, 'Clay', [], x); await act.addSub(t.id, 'Glaze', [], 'Dipping'); return t }
  it('becomes a programme with courses and modules, and nothing in it is lost', async () => {
    const t = await big(); await act.tickSub(t.id, 'Clay', [], 0, 'Wedging'); await act.tickStep(t.id, 1, 'Glaze'); expect(looksLikeOne(await task(t.id))).toBe(true); expect(unclear(await task(t.id))).toBe(false); await act.toCertificate(t.id); const s = await load(); expect(s.tasks).toEqual([])
    const [p] = programmes(s.courses); expect(p!.name).toBe('Pottery Basics Specialization'); const by = new Map(p!.list.map((c) => [c.name, c])); expect(by.get('Clay')!.parts!.map((x) => [x.name, x.on])).toEqual([['Wedging', today], ['Coils', undefined]]); expect(by.get('Glaze')).toMatchObject({ finished: true, ended: today, track: 'career' }); expect(s.items.find((i) => i.kind === 'note')).toMatchObject({ title: 'Pottery Basics Specialization', body: 'Paid until June' })
    await getNotice()!.undo!(); const b = await load(); expect(b.courses).toEqual([]); expect(b.items).toEqual([]); expect(b.tasks[0]!.subs!.length).toBe(2)
  })
  it('keeps logged time on the wheel, counts nothing twice, and a backup keeps it so', async () => {
    const t = await big(); await act.startNow(t.id, Date.now() - 3_600_000); await act.complete(t.id); await act.reopen(t.id); await act.toCertificate(t.id); const file = await exportAll(), look = async () => { const s = await load(); return scores(s, areasOf(), '2000-01-01', today).by.get('career')!.filled.map((f) => f.key) }; const was = await look(); expect(was.every((k) => k === 'time')).toBe(true)
    await db.delete(); await db.open(); await init(); await importAll(file); expect(await look()).toEqual(was); const shell = (await load()).tasks[0]; if (shell) expect(shell).toMatchObject({ turned: true, status: 'dropped' })
  })
  it('more subtasks than a course can hold go to its note', () => { const c = asCertificate({ title: 'Long', note: '', steps: Array.from({ length: 82 }, (_, n) => `Part ${n + 1}`) } as never, 'modules'); expect(c.courses[0]!.parts.length).toBe(80); expect(c.note).toBe('- Part 81\n- Part 82') })
  it('asks when subtasks could be either, and one without any is empty', async () => {
    const t = await add('Sewing Certificate'); await act.toCertificate(t.id); let s = await load(); expect(s.courses[0]).toMatchObject({ name: 'Sewing Certificate', parts: [], finished: false }); expect(s.courses[0]!.group).toBeUndefined()
    const u = await add('Bread bootcamp'); await act.plusSteps(u.id, 'Flour\nWater'); expect(unclear(await task(u.id))).toBe(true); await act.toCertificate(u.id, 'modules'); s = await load(); expect(s.courses.find((c) => c.name === 'Bread bootcamp')!.parts!.map((p) => p.name)).toEqual(['Flour', 'Water'])
  })
})
