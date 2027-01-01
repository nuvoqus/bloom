import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { filled, habitDone, readOn, sayRead } from '../src/core/books.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { papersNow, papersRead, passDay, passOf, upNext } from '../src/core/papers.ts'
import { areasOf, scores } from '../src/core/wheel.ts'

const today = ymd(), ago = (n: number) => addDays(today, -n), get = async (id: string) => (await load()).items.find((i) => i.id === id)!, pass = async (id: string) => passOf((await load()).ticks, id)
const add = async (title = 'On small steps', state: 'now' | 'toread' = 'now', plan = '') => (await act.addPaper({ title, fields: {} }, state, plan))!.item.id
const growth = async () => { const s = await load(); return scores(s, areasOf(), '2000-01-01', today).by.get('growth')!.points }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('keeps one library: a paper that is there already is found, not added again', async () => {
  await act.addSources([{ title: 'Known', fields: { doi: '10.1000/abc' } }]); const r = (await act.addPaper({ title: 'Another name', fields: { doi: '10.1000/abc' } }))!; expect(r.had).toBe(true); expect(r.item.title).toBe('Known'); expect((await load()).items).toHaveLength(1); expect(await act.addPaper({ title: ' ', fields: {} })).toBeNull()
})
it('logs passes on their days, lets one be undone, and reads the paper with the last', async () => {
  const id = await add('On small steps', 'toread'); await act.logPass(id, null, ago(3)); expect((await get(id)).state).toBe('now'); expect(await pass(id)).toBe(0); await act.logPass(id, 1, ago(3)); await act.logPass(id, null); expect(await pass(id)).toBe(1); await act.logPass(id, 2); let s = await load(); expect(passDay(s.ticks, id, 1)).toBe(ago(3)); expect(passDay(s.ticks, id, 2)).toBe(today); expect(filled(await get(id), s.ticks)).toBeCloseTo(2 / 3)
  await act.logPass(id, 3); expect((await get(id)).state).toBe('read'); expect(filled(await get(id), (await load()).ticks)).toBe(1); await act.undoPass(id, 3); expect(await pass(id)).toBe(2); expect((await get(id)).state).toBe('now'); await act.undoPass(id, 1); s = await load(); expect(s.ticks).toEqual([])
})
it('may be enough after one pass, and keeps a judgement already made', async () => {
  const a = await add(), b = await add('B'); await act.logPass(a, 1, ago(1)); await act.paperRead(a); await act.paperRead(b); let s = await load(); expect(papersRead(s).map((r) => [r.i.title, r.day])).toEqual([['B', today], ['On small steps', ago(1)]]); await act.editItem(a, { state: 'in' }); await act.logPass(a, 3); expect((await get(a)).state).toBe('in'); await act.editItem(b, { state: 'out' }); s = await load(); expect(papersRead(s)).toHaveLength(1); expect(papersNow(s.items)).toEqual([])
})
it('puts planned papers first, and lets a month go by', async () => {
  await act.addSources([{ title: 'Imported', fields: {} }]); await add('Someday', 'toread'); await add('March', 'toread', '2027-03'); await add('January', 'toread', '2027-01'); const at = async (d: string) => upNext((await load()).items, d).map((x) => [x.i.title, x.month]); expect(await at('2027-02-10')).toEqual([['January', '2027-02'], ['March', '2027-03'], ['Someday', null], ['Imported', null]])
})
it('counts a day of reading once, and ticks only the habits it suits', async () => {
  await act.plantHabits([{ title: 'Read a book' }, { title: 'Read a research paper' }, { title: 'Reading' }]); const id = await add(); await act.logPass(id, 1); await act.logPass(id, 2); const s = await load(), did = (t: string) => habitDone(s.items.find((i) => i.title === t)!, s, today); expect([did('Read a book'), did('Read a research paper'), did('Reading')]).toEqual([false, true, true]); expect(await growth()).toBe(1); expect(readOn(s, today).map(sayRead)).toEqual(['Read On small steps'])
  const b = (await act.addBook({ title: 'Small hills' }))!; await act.logChapter(b.id, 1); expect(await growth()).toBe(1); const n = await load(); expect(habitDone(n.items.find((i) => i.title === 'Read a book')!, n, today)).toBe(true)
})
it('comes back from a backup with its passes, notes and month', async () => {
  const a = await add(), b = await add('B', 'toread', '2027-05'); await act.editItem(a, { fields: { finding: 'It helps' } }); await act.logPass(a, null, ago(2)); await act.logPass(a, 2); const was = [await get(a), await get(b)], file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect([await get(a), await get(b)]).toMatchObject(was); expect(await pass(a)).toBe(2); expect((await load()).ticks).toHaveLength(2)
})
