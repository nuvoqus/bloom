import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { dropsOf } from '../src/core/jar.ts'
import { doneSteps, leftSteps, movesOf, subsOf } from '../src/core/steps.ts'
import { canGoUnder, sayParts } from '../src/core/under.ts'
import type { Task } from '../src/core/types.ts'

const today = ymd(), ago = (n: number) => addDays(today, -n), get = async (title: string) => (await db.tasks.toArray()).find((t) => t.title === title)!
const add = async (title: string, p: Partial<Task> = {}) => { await act.capture(title, { areaId: 'work' }); const t = await get(title); await db.tasks.put({ ...t, ...p }); return t.id }
const done = (n: number): Partial<Task> => ({ status: 'done', completedAt: new Date(`${ago(n)}T12:00`).getTime(), noHour: true })
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('puts finished and open tasks under another, each on its own day, and counts nothing twice', async () => {
  const to = await add('Build a planner', { step: 'Old step' }), a = await add('Draw', { ...done(3), note: 'In blue' }), b = await add('Paint', done(5)), c = await add('Frame'), before = dropsOf(await load()).map((d) => [d.date, d.text]).sort(), undo: Task[] = await db.tasks.toArray()
  expect(await act.bringUnder(to, [a, b, c])).toBe(3); const t = await get('Build a planner'); expect(await db.tasks.count()).toBe(1); expect(doneSteps(t)).toEqual([{ text: 'Paint', on: ago(5) }, { text: 'Draw', on: ago(3) }]); expect(leftSteps(t)).toEqual(['Old step', 'Frame']); expect(t.note).toBe('Draw: In blue'); expect(dropsOf(await load()).map((d) => [d.date, d.text]).sort()).toEqual(before); expect(undo).toHaveLength(4)
})
it('keeps the small steps and the time of what moves', async () => {
  const to = await add('Build a planner'), a = await add('Draw', { ...done(1), did: ['Outline'], didOn: [ago(2)], steps: [], step: 'Shade', subs: [{ of: 'Shade', list: [{ text: 'Left side' }] }], took: { min: 30, at: 1 } }); await db.sessions.put({ id: 's', taskId: to, startedAt: 5, endedAt: 9, plannedMin: 15, ranMin: 12, outcome: 'done' } as never)
  await act.bringUnder(to, [a]); const t = (await db.tasks.get(to))!; expect(subsOf(t, 'Draw')).toEqual([{ text: 'Outline', on: ago(2) }, { text: 'Shade', subs: [{ text: 'Left side' }] }]); expect(t.took!.min).toBe(42); expect(movesOf(t).map((m) => m.date).sort()).toEqual([ago(2), ago(1)])
  const b = await add('Ink', done(1)); await db.sessions.put({ id: 'x', taskId: b, startedAt: 5, endedAt: 9, plannedMin: 15, ranMin: 8, outcome: 'done' } as never); await act.bringUnder(to, [b]); expect((await db.sessions.get('x'))!.taskId).toBe(to); expect((await db.tasks.get(to))!.took!.min).toBe(50)
})
it('leaves tasks with a due day, a repeat or a project of their own where they are', async () => {
  const to = await add('Build a planner'), t = (await db.tasks.get(to))!, d = await add('Pay', { due: today }), r = await add('Water', { repeat: 'week' }), p = await add('Part', { itemId: 'i' }); expect(await act.bringUnder(to, [to, d, r, p, 'gone'])).toBe(0); expect(await db.tasks.count()).toBe(4); const x = (await db.tasks.get(d))!; expect(canGoUnder(x, t)).toBe(false); expect(canGoUnder({ ...x, status: 'done' }, t)).toBe(true); expect(canGoUnder({ ...x, due: null }, t, d)).toBe(false)
  await act.complete(to); expect(await act.bringUnder(to, [await add('Late')])).toBe(0)
})
it('keeps two with the same name apart, frees what waited, and never drops what does not fit', async () => {
  const to = await add('Build'), a = await add('Fix'), w = await add('After it', { after: a }); const b = 'twin'; await db.tasks.put({ ...(await db.tasks.get(a))!, id: b, ...done(1) }); await act.bringUnder(to, [a, b]); const t = (await db.tasks.get(to))!; expect([leftSteps(t), doneSteps(t).map((s) => s.text)]).toEqual([['Fix'], ['Fix (2)']]); expect((await db.tasks.get(w))!.after).toBeNull()
  await db.tasks.put({ ...t, step: 's', steps: Array.from({ length: 38 }, (_, n) => `s${n}`) }); const c = await add('One'), e = await add('Two'); expect(await act.bringUnder(to, [c, e])).toBe(1); expect(await db.tasks.get(e)).toBeDefined(); expect(sayParts(['a', 'b', 'c'])).toBe('a, b, c'); expect(sayParts(['a', 'b', 'c', 'd'])).toBe('4 subtasks')
})
