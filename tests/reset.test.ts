import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { blankDay, roomLeft, suggest, todayOf } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'

const NOW = Date.now(), today = ymd(NOW)
const add = async (title: string, more = {}) => (await act.capture(title, more, NOW))[0]!
const get = async (id: string) => (await db.tasks.get(id))!
const offered = async () => suggest((await load()).tasks, today, NOW).map((x) => x.task.title)
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('ways on for a task', () => {
  it('a chosen day wins even when it is full, and the task is on it that morning', async () => {
    const day = addDays(today, 3); for (const x of ['a', 'b', 'c']) { const t = await add(x, { anchorDate: today === day ? null : undefined }); await act.moveTo(t.id, day, NOW) }
    const s = await load(), d = s.days.find((x) => x.id === day)!; expect(todayOf(s.tasks, d, null).all.map((t) => t.title)).toEqual(['a', 'b', 'c']); expect(roomLeft(s.tasks, d)).toBe(0); expect(roomLeft(s.tasks, blankDay(addDays(day, 1)))).toBe(2)
    expect(getNotice()!.text).toMatch(/^Moved to \w+day/); await getNotice()!.undo!(); expect((await db.tasks.toArray()).filter((t) => t.anchorDate === day)).toHaveLength(2)
  })
  it('archive leaves every list, stops its timer, keeps every word and comes back', async () => {
    const t = await add('Photos', { note: 'in the blue box', anchorDate: today }); await act.startNow(t.id, NOW); await act.archive(t.id, NOW + 60_000)
    let s = await load(); expect(todayOf(s.tasks, s.days[0] ?? blankDay(today), s.prefs.nowTaskId).all).toEqual([]); expect(s.sessions[0]!.outcome).toBe('stopped'); expect(await offered()).toEqual([]); expect(await get(t.id)).toMatchObject({ note: 'in the blue box', status: 'dropped' })
    await act.unarchive(t.id, NOW); expect(await offered()).toEqual(['Photos']); s = await load(); expect(s.prefs.nowTaskId).toBeNull()
  })
  it('with someone else: not offered, still found, still due, and easy to take back', async () => {
    const t = await add('Parcel', { due: today }); await act.handTo(t.id, '  Sam ', NOW); expect(await get(t.id)).toMatchObject({ withWho: 'Sam', status: 'open', due: today, anchorDate: null }); expect(await offered()).toEqual([])
    const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await get(t.id)).withWho).toBe('Sam')
    await act.takeOver(t.id, NOW); expect(await offered()).toEqual(['Parcel']); await act.handTo(t.id, ' ', NOW); expect((await get(t.id)).withWho).toBe('someone else')
  })
})
