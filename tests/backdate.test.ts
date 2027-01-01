import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, dayWords, ymd } from '../src/core/dates.ts'
import { blankDay, finishedOn, todayOf } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { bestPart } from '../src/core/shape.ts'
import { weekOf } from '../src/core/targets.ts'

const now = Date.now(), today = ymd(now), yesterday = addDays(today, -1)
const on = async (d: string) => finishedOn((await load()).tasks, d).map((t) => t.title)
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('logs something already done, on its day, outside the Inbox and today’s list', async () => {
  await act.capture('Clean the house\nWash the car', { doneOn: yesterday }); const s = await load(); expect(await on(yesterday)).toEqual(['Clean the house', 'Wash the car']); expect(await on(today)).toEqual([])
  expect(weekOf(s.tasks, now)).toEqual([0, 0, 0, 0, 0, 2, 0]); expect(getNotice()!.text).toBe('Saved 2 things'); await getNotice()!.undo!(); expect((await load()).tasks).toHaveLength(0)
})
it('finishes an open task on a day gone by, frees its room today, and can move it again', async () => {
  const [t] = await act.capture('Clean', { anchorDate: today }); await act.startNow(t!.id); await act.doneOn(t!.id, yesterday); let s = await load(); expect(s.sessions[0]!.outcome).toBe('done'); expect(todayOf(s.tasks, blankDay(today), null).done).toHaveLength(0); expect(s.tasks[0]!.anchorDate).toBe(yesterday); expect(getNotice()!.text).toBe('Done yesterday.')
  await act.doneOn(t!.id, '2026-11-03'); expect(await on('2026-11-03')).toEqual(['Clean']); await act.doneOn(t!.id, addDays(today, 5)); expect(await on(today)).toEqual(['Clean']); s = await load(); expect(s.tasks[0]!.noHour).toBe(false); await getNotice()!.undo!(); expect(await on('2026-11-03')).toEqual(['Clean'])
})
it('a repeating task comes back counted from the day it was done', async () => {
  const [t] = await act.capture('Water the plants'); await act.editTask(t!.id, { repeat: 'week' }); await act.complete(t!.id); const copy = async () => (await load()).tasks.find((x) => x.status === 'open')!; expect((await copy()).wakes).toBe(addDays(today, 7))
  await act.doneOn(t!.id, addDays(today, -3)); expect((await copy()).wakes).toBe(addDays(today, 4)); await act.editTask((await copy()).id, { note: 'mine' }, Date.now() + 5000); await act.doneOn(t!.id, yesterday); expect((await copy()).wakes).toBe(addDays(today, 4))
  const [d] = await act.capture('Stretch'); await act.editTask(d!.id, { repeat: 'day' }); await act.doneOn(d!.id, yesterday); const next = (await load()).tasks.find((x) => x.status === 'open' && x.title === 'Stretch')!; expect(next.wakes).toBeNull(); expect(getNotice()!.text).toBe('Done yesterday. It comes back today.')
})
it('is kept in a backup, and teaches nothing about the time of day', async () => {
  for (let n = 1; n <= 14; n++) await act.capture(`Thing ${n}`, { doneOn: addDays(today, -n) }); expect(bestPart(await load(), now)).toBeNull(); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect(await on(addDays(today, -3))).toEqual(['Thing 3']); expect(bestPart(await load(), now)).toBeNull()
})
it('names days plainly', () => expect([dayWords('2027-01-05', '2027-01-05'), dayWords('2027-01-04', '2027-01-05'), dayWords('2026-12-29', '2027-01-05')]).toEqual(['today', 'yesterday', 'on Tue 29 Dec']))
