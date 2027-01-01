import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { contents, dropsOf, type Drop, firsts, inMonth, monthBefore, monthFacts, pile, ROOM, shaken, validProud } from '../src/core/jar.ts'
import { areasOf } from '../src/core/wheel.ts'

const today = ymd(), ago = (n: number) => addDays(today, -n), all = async () => dropsOf(await load()), d = (date: string, kind: Drop['kind'] = 'task', key = date + kind): Drop => ({ key, date, kind, text: key, open: { kind: 'task', id: 'x' } })
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('takes in habits, books and papers on the day they belong to, and lets go of what is undone', async () => {
  await act.plantHabits([{ title: 'Drink water' }, { title: 'Stretch' }]); const s = await load(), water = s.items.find((i) => i.title === 'Drink water')!, stretch = s.items.find((i) => i.title === 'Stretch')!
  await db.items.update(water.id, { fields: { ...water.fields, unit: 'glasses', goal: '8' } }); await db.ticks.bulkPut([{ id: `${water.id}/${today}`, itemId: water.id, date: today, createdAt: 1, updatedAt: 1, n: 7 }, { id: `${stretch.id}/${ago(40)}`, itemId: stretch.id, date: ago(40), createdAt: 2, updatedAt: 2 }])
  expect((await all()).map((x) => [x.kind, x.date])).toEqual([['habit', ago(40)]]); await db.ticks.update(`${water.id}/${today}`, { n: 8 }); expect((await all()).at(-1)).toMatchObject({ kind: 'water', date: today })
  const b = (await act.addBook({ title: 'Small hills' }))!, p = (await act.addPaper({ title: 'On rest', fields: {} }))!.item; await act.logChapter(b.id, 2, ago(3)); await act.finishBook(b.id, ago(1)); await act.logPass(p.id, 1, ago(2)); expect((await all()).filter((x) => ['chapter', 'book', 'paper'].includes(x.kind) && x.date < today).map((x) => [x.kind, x.date, x.text])).toEqual([['chapter', ago(3), 'Small hills, to chapter 2'], ['paper', ago(2), 'Skimmed On rest'], ['book', ago(1), 'Finished Small hills']]); await act.undoPass(p.id, 1); expect((await all()).some((x) => x.kind === 'paper')).toBe(false)
})
it('takes in finished things and every dated small step', async () => {
  await act.capture('Write the report', { areaId: 'work' }); const t = (await db.tasks.toArray())[0]!, id = t.id, noon = new Date(`${ago(35)}T12:00`).getTime(); await db.tasks.put({ ...t, status: 'done', completedAt: noon }); const x = await all(); expect(x).toMatchObject([{ kind: 'task', date: ago(35), text: 'Write the report', open: { kind: 'task', id } }]); expect(inMonth(x, ago(35).slice(0, 7))).toHaveLength(1); const s = await load(); expect(monthFacts(s, areasOf(), ago(35).slice(0, 7)).minutes).toBe(0); expect(monthFacts(s, areasOf(), '1999-01')).toEqual({ minutes: 0, grew: null })
  await act.capture('Clean the kitchen', { areaId: 'home' }); const k = (await db.tasks.toArray()).find((z) => z.title === 'Clean the kitchen')!; await act.plusSteps(k.id, '- Sink\n- Floor'); await act.tickStep(k.id, 0, 'Sink', ago(1)); await act.tickStep(k.id, 0, 'Floor'); await act.complete(k.id); expect((await all()).slice(1).map((z) => [z.kind, z.date, z.text])).toEqual([['step', ago(1), 'Sink'], ['step', today, 'Floor'], ['task', today, 'Clean the kitchen']])
})
it('finds firsts only once they have happened, and a return after a quiet week', () => {
  expect(firsts([])).toEqual([]); expect(firsts([d('2027-01-01'), d('2027-01-08')]).map((f) => f.id)).toEqual(['task']); expect(firsts([d('2027-01-01'), d('2027-01-09'), d('2027-01-09', 'book'), d('2027-02-20')]).map((f) => [f.id, f.date])).toEqual([['task', '2027-01-01'], ['book', '2027-01-09'], ['back', '2027-01-09']])
})
it('counts what is inside, and never shakes out the same thing twice running', () => {
  const list = [d('2027-01-01'), d('2027-01-02'), d('2027-01-02', 'water')]; expect(contents(list).map((c) => [c.n, c.words])).toEqual([[2, 'things finished'], [1, 'day of enough water']]); expect(contents([])).toEqual([]); for (const p of [0, .5, .999]) expect(shaken(list, list[0]!.key, p)!.key).not.toBe(list[0]!.key); expect(shaken([list[0]!], list[0]!.key, .5)).toBe(list[0]); expect(shaken([], null, 0)).toBeNull(); expect(monthBefore('2027-01')).toBe('2026-12')
})
it('never runs over, however much goes in, and only gets fuller', () => {
  let top = ROOM.h; for (const n of [0, 1, 10, 40, 41, 120, 240, 900]) { const p = pile(Array.from({ length: n }, (_, k) => d('2027-01-01', 'task', `k${k}`))); for (const x of p) { expect(x.x).toBeGreaterThanOrEqual(0); expect(x.x).toBeLessThanOrEqual(ROOM.w); expect(x.y).toBeLessThanOrEqual(ROOM.h); expect(x.y).toBeGreaterThan(0) } const high = Math.min(ROOM.h, ...p.map((x) => x.y)); expect(high).toBeLessThanOrEqual(top + 12); top = high }
})
it('keeps the line for a month, through a backup too, and drops what is not one', async () => {
  await act.setProud('2027-01', ' I kept going '); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).prefs.proud).toEqual({ '2027-01': 'I kept going' }); await act.setProud('2027-01', ''); expect((await load()).prefs.proud).toEqual({}); expect(validProud({ '2027-13': 'x', '2027-02': 4, '2027-03': 'ok' })).toEqual({ '2027-03': 'ok' })
})
