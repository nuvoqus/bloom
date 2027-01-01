import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { offersFor, roleOf, targetsOf, weekOf } from '../src/core/targets.ts'

const today = ymd(), add = async (title: string, more = {}) => (await act.capture(title, more))[0]!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('three targets', () => {
  it('guesses only from plain facts, and the person’s word wins', async () => {
    const plain = await add('Tidy the desk'), bill = await add('Pay the bill', { due: today }), goal = (await act.newItem('goal', { title: 'Write a book' }))!, step = await add('Write a page', { itemId: goal.id }), items = (await load()).items
    expect([plain, bill, step].map((t) => roleOf(t, items))).toEqual([null, 'deadline', 'dream']); expect(roleOf({ ...bill, role: 'upkeep' }, items)).toBe('upkeep')
    expect(targetsOf([plain], items).map((x) => x.task)).toEqual([null, null, null])
  })
  it('puts a picked task on today, keeps the choice in a backup, and undo takes it away', async () => {
    const t = await add('Sort the laundry'); await act.aimToday(t.id, 'upkeep'); expect(await db.tasks.get(t.id)).toMatchObject({ role: 'upkeep', anchorDate: today })
    await act.setLook({ moving: false, glance: false, targets: false }); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); const s = await load()
    expect(s.tasks[0]).toMatchObject({ role: 'upkeep' }); expect(s.prefs).toMatchObject({ moving: false, glance: false, targets: false })
  })
  it('offers what has a date for a deadline, soonest first, and nothing it has no reason for', async () => {
    await add('Later', { due: addDays(today, 30) }); await add('Soon', { due: addDays(today, 2) }); await add('No date', { minutes: 60 }); const s = await load()
    expect(offersFor('deadline', s.tasks, s.items, today, []).map((t) => t.title)).toEqual(['Soon', 'Later']); expect(offersFor('dream', s.tasks, s.items, today, [])).toEqual([])
  })
  it('counts seven days, today last', async () => { const t = await add('Done'); await act.complete(t.id); expect(weekOf((await load()).tasks, Date.now())).toEqual([0, 0, 0, 0, 0, 0, 1]) })
})
