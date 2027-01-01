import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { grouped, inBasket, lastDone, shelfFor, shoppingIn, thingsIn, toBuy, usualBuys, weekNeeds } from '../src/core/meals.ts'

const today = ymd(), names = (l: { title: string }[]) => l.map((x) => x.title), items = async () => (await load()).items, add = async (title: string, more = {}) => (await act.capture(title, more))[0]!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('the shopping list', () => {
  it('reads a list the way people type one', () => { expect(thingsIn('Milk, eggs and bread')).toEqual(['Milk', 'Eggs', 'Bread']); expect(thingsIn('Fish and chips')).toEqual(['Fish and chips']); expect(thingsIn('- Tea\n- tea\n2. Rice')).toEqual(['Tea', 'Rice']); expect(thingsIn(' , ')).toEqual([]) })
  it('goes on the list, in the basket, home, and back with its history', async () => {
    await act.addBuys(['Milk', 'Eggs']); await act.addBuys(['milk']); let l = toBuy(await items()); expect(names(l)).toEqual(['Milk', 'Eggs']); await act.tickBuy(l[0]!.id); expect(names(inBasket(await items()))).toEqual(['Milk']); await act.doneShopping(); expect(names(toBuy(await items()))).toEqual(['Eggs']); expect(usualBuys(await items())[0]!.fields.times).toBe('1')
    await act.addBuys(['MILK']); l = toBuy(await items()); expect(names(l)).toEqual(['Eggs', 'Milk']); expect((await items()).length).toBe(2); await getNotice()!.undo!(); expect(names(usualBuys(await items()))).toEqual(['Milk'])
  })
  it('sorts a long list like a shop and leaves a short one alone', async () => { expect(shelfFor('tomato sauce')).toBe('Cupboard'); expect(shelfFor('frozen peas')).toBe('Frozen'); expect(shelfFor('gift wrap')).toBe('Everything else'); await act.addBuys(['Milk', 'Onions', 'Soap', 'Rice', 'Bread']); expect(grouped(toBuy(await items())).length).toBe(1); await act.addBuys(['Cheese']); expect(grouped(toBuy(await items())).find(([n]) => n === 'Fridge')![1].map((i) => i.title)).toEqual(['Milk', 'Cheese']) })
  it('finds things to buy hiding in tasks, moves them, and Undo brings the tasks back', async () => {
    const a = await add('Buy oat milk', { areaId: 'meals' }), b = await add('Groceries'), c = await add('Buy a bike', { areaId: 'trips' }), d = await add('Buy food', { areaId: 'meals' }); await act.plusSteps(b.id, 'Soap\nTea'); const s = await load(), by = (id: string) => shoppingIn(s.tasks.find((t) => t.id === id)!, s.items); expect([by(a.id), by(b.id), by(c.id), by(d.id)]).toEqual([['Oat milk'], ['Soap', 'Tea'], null, null])
    await act.tasksToShopping([a.id, b.id, c.id]); const n = await load(); expect(names(toBuy(n.items)).sort()).toEqual(['Oat milk', 'Soap', 'Tea']); expect(n.tasks.find((t) => t.id === b.id)!.status).toBe('dropped'); expect(n.tasks.find((t) => t.id === c.id)!.status).toBe('open'); await getNotice()!.undo!(); expect(toBuy(await items())).toEqual([]); expect((await load()).tasks.every((t) => t.status === 'open')).toBe(true)
  })
  it('a planned week knows what is missing, and a backup keeps it all', async () => {
    const m = (await act.newItem('meal', { title: 'Soup', fields: { buy: 'Lentils\nOnions' } }))!; await act.planMeal(today, 'Soup', m.id); await act.planMeal(addDays(today, 2), 'Soup', m.id); await act.planMeal(addDays(today, 9), 'Later', null); await act.addBuys(['onions']); expect(weekNeeds(await items(), today)).toEqual(['Lentils'])
    const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect(weekNeeds(await items(), today)).toEqual(['Lentils']); expect(names(toBuy(await items()))).toEqual(['onions'])
  })
})
it('a chore comes round and says when it was last done', async () => {
  const old = await add('water the plants', { areaId: 'home' }); await act.addChore('Water the plants', 'week'); expect((await load()).tasks.map((t) => t.id)).toEqual([old.id]); await db.tasks.clear(); await act.addChore('Water the plants', 'week'); const t = (await load()).tasks[0]!; expect(t).toMatchObject({ areaId: 'home', repeat: 'week', itemId: null }); await act.complete(t.id); const s = (await load()).tasks, next = s.find((x) => x.status === 'open')!; expect(next.wakes).toBe(addDays(today, 7)); expect(ymd(lastDone(next, s)!)).toBe(today)
  await act.editTask(next.id, { title: 'Water the ferns' }); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); const b = (await load()).tasks; expect(ymd(lastDone(b.find((x) => x.id === next.id)!, b)!)).toBe(today)
})
