import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { itemsOnDay, itemsSoon, toMarkdown } from '../src/core/items.ts'
import { daysAhead, daysOf, readMoment, sayMoment } from '../src/core/people.ts'
import { coming, find, itemsOn } from '../src/core/study.ts'

const today = ymd(), ahead = (n: number) => addDays(today, n), people = async () => (await load()).items.filter((i) => i.kind === 'person'), moments = async () => (await load()).items.filter((i) => i.kind === 'moment')
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('knows an event written as a name, and leaves people alone', () => {
  expect(readMoment('Ama’s Graduation')).toEqual({ name: 'Ama', what: 'Graduation' }); expect(readMoment("Ben and Joy's wedding day")).toEqual({ name: 'Ben and Joy', what: 'Wedding day' }); expect(readMoment('James’ birthday')).toEqual({ name: 'James', what: 'Birthday' }); for (const x of ['Ama', 'Mum’s friend', 'Graduation', 'Ama’s sister Joy', '']) expect(readMoment(x)).toBeNull()
  expect(sayMoment('Ama', 'Graduation')).toBe('Ama’s graduation'); expect(sayMoment('Grandpa', 'Remembrance')).toBe('Remembering Grandpa'); expect(sayMoment('Ama', 'PhD defence')).toBe('Ama’s PhD defence')
})
it('keeps any number of days for a person, beside the birthday they already had', async () => {
  const p = (await act.newItem('person', { title: 'Ama', date: '1990-05-04' }))!; await act.saveDay({ who: { id: p.id }, what: 'Graduation', date: ahead(5), year: false }); await act.saveDay({ who: { name: 'ama' }, what: 'Anniversary', date: addDays(today, -400), year: true }); expect(await people()).toHaveLength(1)
  const s = await load(), list = daysOf((await people())[0]!, s.items, today); expect(list.map((d) => d.what).sort()).toEqual(['Anniversary', 'Birthday', 'Graduation']); expect(list.every((d) => d.next! >= today)).toBe(true); expect(itemsOn(s, ahead(5)).map((i) => i.title)).toEqual(['Ama’s graduation']); expect(coming(s, today).some((i) => i.title === 'Ama’s graduation')).toBe(true); expect(find(s, 'ama graduation').map((x) => x.title)).toEqual(['Ama’s graduation']); expect(toMarkdown(list[0]!.who, s.items)).toContain(`- Graduation: ${ahead(5)}`)
  const text = await exportAll(); await db.items.clear(); await importAll(text); expect((await moments()).map((i) => [i.title, i.date, i.fields]).sort()).toEqual([['Anniversary', addDays(today, -400), { who: p.id, every: 'year' }], ['Graduation', ahead(5), { who: p.id }]]); await act.removeItem(p.id); expect(await moments()).toEqual([])
})
it('shows once only once, every year each year, and not before it first happens', async () => {
  const id = (await act.saveDay({ who: { name: 'Joy' }, what: 'Wedding', date: '2028-06-10', year: false }))!; let items = (await load()).items; expect(daysAhead(items, '2028-06-11')).toEqual([]); expect(itemsOnDay(items, '2029-06-10')).toEqual([]); expect(itemsSoon(items, '2028-06-03')).toHaveLength(1); expect(itemsSoon(items, '2028-06-02')).toHaveLength(0); expect(itemsSoon(items, '2028-06-11')).toHaveLength(0)
  await act.saveDay({ who: { id }, row: (await moments())[0]!.id, what: 'Anniversary', date: '2028-06-10', year: true }); items = (await load()).items; expect(items.filter((i) => i.kind === 'moment')).toHaveLength(1); expect(itemsOnDay(items, '2027-06-10')).toEqual([]); expect(itemsOnDay(items, '2029-06-10')).toHaveLength(1); expect(daysAhead(items, '2027-01-01')[0]!.next).toBe('2028-06-10')
})
it('turns an event typed as a person into a person with an event', async () => {
  const a = (await act.newItem('person', { title: 'Ama’s Graduation', date: ahead(20), fields: { gift: 'A pen' } }))!; expect(await act.splitPerson(a.id, ahead(21))).toBe(a.id); expect(await people()).toMatchObject([{ id: a.id, title: 'Ama', date: null, fields: { gift: 'A pen' } }]); expect(await moments()).toMatchObject([{ title: 'Graduation', date: ahead(21), fields: { who: a.id } }])
  const b = (await act.newItem('person', { title: 'Ama’s birthday', date: '1990-05-04' }))!; expect(await act.splitPerson(b.id, '1990-05-04')).toBe(a.id); expect(await people()).toMatchObject([{ id: a.id, date: '1990-05-04' }])
})
it('moves a day from birthday to event and back', async () => {
  const p = (await act.newItem('person', { title: 'Ben', date: ahead(3) }))!; await act.saveDay({ who: { id: p.id }, row: null, what: 'Graduation', date: ahead(3), year: false }); expect((await people())[0]!.date).toBeNull(); const m = (await moments())[0]!; expect(m.title).toBe('Graduation'); await act.saveDay({ who: { id: p.id }, row: m.id, what: 'Birthday', date: ahead(4), year: true }); expect((await people())[0]!.date).toBe(ahead(4)); expect(await moments()).toEqual([])
  await act.saveDay({ who: { id: p.id }, row: null, what: 'Birthday', date: ahead(6), year: true }); expect((await people())[0]!.date).toBe(ahead(6)); await act.removeDay(p.id, null); expect((await people())[0]!.date).toBeNull(); await expect(act.saveDay({ who: { id: p.id }, what: '', date: ahead(1), year: false })).rejects.toThrow()
})
