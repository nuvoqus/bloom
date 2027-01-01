import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { db, init, load } from '../src/core/db.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { blankDay, todayOf } from '../src/core/day.ts'
import { upNext } from '../src/core/papers.ts'
import { leftSteps, subsOf } from '../src/core/steps.ts'
import { byRank, inOrder, keepOrder, moved, validOrder } from '../src/core/order.ts'

const same = (x: string) => x
it('puts the named ones first and leaves the rest as they were', () => {
  expect(inOrder(['home', 'me', 'work', 'trips'], same, ['work', 'gone', 'home'])).toEqual(['work', 'home', 'me', 'trips']); expect(inOrder(['b', 'a'], same, undefined)).toEqual(['b', 'a']); expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']); expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']); expect(moved(['a'], 0, 4)).toEqual(['a'])
})
it('keeps the place of a hidden box, and throws out what is not an order', () => { expect(keepOrder(['c', 'a'], ['a', 'x', 'c'])).toEqual(['c', 'a', 'x']); expect(keepOrder(['b', 'a'], ['z', 'a'])).toEqual(['z', 'b', 'a']); expect(validOrder(['a', 'a', 3, '<b>', 'own-1'])).toEqual(['a', 'own-1']); expect(validOrder('x')).toEqual([]) })
beforeEach(async () => { await db.delete(); await db.open(); await init() })
it('saves the order of the boxes, brings it back from a backup and can go back to the usual one', async () => {
  await act.orderTiles(['work', 'home', 'me']); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).prefs.tiles).toEqual(['work', 'home', 'me']); await act.orderTiles(null); expect('tiles' in (await load()).prefs).toBe(false)
})

const add = async (title: string, more = {}) => (await act.capture(title, more))[0]!.id, task = async (id: string) => (await db.tasks.get(id))!
it('moves a subtask, with what is under it', async () => {
  const id = await add('Kitchen'); await act.plusSteps(id, 'a\nb\nc'); await act.addSub(id, 'c', [], 'inside'); await act.moveStep(id, 2, 'c', 0); expect(leftSteps(await task(id))).toEqual(['c', 'a', 'b']); expect(subsOf(await task(id), 'c').map((x) => x.text)).toEqual(['inside']); await act.moveStep(id, 2, 'not this one', 0); expect(leftSteps(await task(id))).toEqual(['c', 'a', 'b']); await act.moveStep(id, 0, 'c', 1); expect(leftSteps(await task(id))).toEqual(['a', 'c', 'b'])
})
it('keeps the order of today, and the first is next', async () => {
  await act.setRoom(5); const today = ymd(), ids: string[] = []; for (const x of ['a', 'b', 'c']) ids.push(await add(x, { anchorDate: today })); const [a, b, c] = ids as [string, string, string], list = async () => { const s = await load(); return todayOf(s.tasks, s.days.find((d) => d.id === today) ?? blankDay(today), s.prefs.nowTaskId) }
  await act.showFirst(a); await act.orderToday([c, a, b]); let l = await list(); expect(l.next?.id).toBe(c); expect(l.all.map((t) => t.id)).toEqual([c, a, b]); const d = await add('d', { anchorDate: today }); l = await list(); expect(l.all.map((t) => t.id)).toEqual([c, a, b, d]); const far = await add('from before', { anchorDate: addDays(today, -3) }); await act.showFirst(far); await act.orderToday([far, b, c]); expect((await list()).next?.id).toBe(far)
})
it('keeps the order of a space and of waiting papers through a backup, and can forget it', async () => {
  const a = await add('a', { areaId: 'work' }), b = await add('b', { areaId: 'work' }); await act.orderTasks([b, a]); for (const [n, title] of ['One', 'Two'].entries()) await act.addPaper({ title, fields: {} }, 'toread', '', Date.now() + n); const two = (await load()).items.find((i) => i.title === 'Two')!.id, one = (await load()).items.find((i) => i.title === 'One')!.id; await act.orderItems([two, one])
  const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect([(await task(a)).rank, (await task(b)).rank]).toEqual([1, 0]); expect(upNext((await load()).items, ymd()).map((x) => x.i.title)).toEqual(['Two', 'One']); await act.orderTasks([a, b], true); await act.orderItems([one, two], true); expect('rank' in (await task(a))).toBe(false); expect(upNext((await load()).items, ymd()).map((x) => x.i.title)).toEqual(['One', 'Two'])
})
it('shows something with a day above the placed ones when it is new, and the rest below', () => { const r = { a: 1, b: 0 } as Record<string, number | undefined>; expect(byRank(['n', 'a', 'b', 'due'], (x) => r[x], (x) => x === 'due')).toEqual(['due', 'b', 'a', 'n']) })
