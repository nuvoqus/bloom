import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { find } from '../src/core/study.ts'

const today = ymd()
beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init() })
const add = async (title: string, more = {}) => (await act.capture(title, more))[0]!

describe('deleting a task', () => {
  it('removes it everywhere, search included, and Undo brings all of it back', async () => {
    const t = await add('Buy string', { anchorDate: today }); await act.startTimer(t.id, 5); await act.planTask(t.id, addDays(today, 1))
    const before = await load(); await act.remove(t.id); const after = await load()
    expect(after.tasks).toEqual([]); expect(after.sessions).toEqual([]); expect(find(after, 'string')).toEqual([]); expect(after.prefs.nowTaskId).toBeNull(); expect(after.days.flatMap((d) => d.plan)).toEqual([])
    await getNotice()!.undo!(); const back = await load(); expect(back.tasks).toEqual(before.tasks); expect(back.sessions).toEqual(before.sessions); expect(back.days).toEqual(before.days); expect(back.prefs.nowTaskId).toBe(t.id)
  })
  it('works on a finished task too', async () => { const t = await add('Old'); await act.complete(t.id); await act.remove(t.id); expect(await db.tasks.count()).toBe(0) })
})
describe('clear today', () => {
  it('empties the day, keeps every task, deadline and ticked essential, and can be undone', async () => {
    const a = await add('One', { anchorDate: today, due: today }), b = await add('Two', { anchorDate: addDays(today, -2) }), c = await add('Three', { anchorDate: addDays(today, 1) }), d = await add('Four', { anchorDate: today }); await act.complete(d.id)
    await act.setEnergy('low'); await act.setIntent('focus'); await act.tickBasic('basic-1'); await act.startTimer(a.id, 5); await act.clearToday(); const s = await load(), of = (id: string) => s.tasks.find((t) => t.id === id)!
    expect(s.tasks).toHaveLength(4); expect([a, b].map((t) => of(t.id).anchorDate)).toEqual([null, null]); expect(of(a.id).due).toBe(today); expect(of(c.id).anchorDate).toBe(addDays(today, 1)); expect(of(d.id)).toMatchObject({ status: 'done', anchorDate: today })
    expect(s.days.find((x) => x.id === today)).toMatchObject({ energy: null, intent: null, basicsDone: ['basic-1'] }); expect(s.sessions.some((x) => x.outcome === 'live')).toBe(false); expect(s.prefs.nowTaskId).toBeNull()
    await getNotice()!.undo!(); const u = await load(); expect(u.tasks.find((t) => t.id === a.id)!.anchorDate).toBe(today); expect(u.sessions.some((x) => x.outcome === 'live')).toBe(true)
  })
})
