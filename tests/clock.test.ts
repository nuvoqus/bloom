import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { liveSession } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { tookMinutes } from '../src/core/honest.ts'
import { askOf, freshStill, LONG_REST, nudgeOf, ranMs } from '../src/core/still.ts'

const T = Date.now() - 86_400_000, MIN = 60_000, p = freshStill()
const live = async () => liveSession((await load()).sessions), rest = async () => (await load()).prefs.rest
const add = async (title = 'Clean the house', minutes = 60) => (await act.capture(title, { minutes }, T))[0]!
const took = async (id: string) => tookMinutes((await db.tasks.get(id))!, (await load()).sessions)
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('the clock that counts up', () => {
  it('runs past an hour, waits while paused, and the whole time is kept', async () => {
    const t = await add(); await act.startClock(t.id, T); expect(ranMs((await live())!, T + 95 * MIN)).toBe(95 * MIN)
    await act.pauseTimer(T + 95 * MIN); expect(ranMs((await live())!, T + 300 * MIN)).toBe(95 * MIN); await act.resumeTimer(T + 300 * MIN)
    const s = (await live())!; expect(s.pausedAt).toBeUndefined(); expect(ranMs(s, T + 330 * MIN)).toBe(125 * MIN)
    await act.complete(t.id, T + 330 * MIN); expect(await took(t.id)).toBe(125)
  })
  it('starting it twice on one task keeps the time; on another task it moves', async () => {
    const a = await add('a'), b = await add('b'); await act.startClock(a.id, T); await act.startClock(a.id, T + 5 * MIN); expect(ranMs((await live())!, T + 9 * MIN)).toBe(9 * MIN)
    await act.startClock(b.id, T + 10 * MIN); expect((await live())!.taskId).toBe(b.id); expect(await took(a.id)).toBe(10)
  })
  it('asks now and then, never that time is up, and can be put right', async () => {
    const t = await add(); await act.startClock(t.id, T); expect(askOf(await live(), p, T + 24 * MIN)).toBeNull(); expect(askOf(await live(), p, T + 25 * MIN)).toMatchObject({ end: false }); expect(askOf(await live(), { ...p, every: 0 }, T + 999 * MIN)).toBeNull()
    await act.setRan(200, T + 30 * MIN); expect(ranMs((await live())!, T + 31 * MIN)).toBe(201 * MIN); await act.pauseTimer(T + 31 * MIN); await act.setRan(0, T + 40 * MIN); expect(ranMs((await live())!, T + 50 * MIN)).toBe(0)
  })
  it('a countdown that is over can go on counting, and time away is not added', async () => {
    const t = await add('x', 15); await act.startNow(t.id, T); await act.countOn(T + 16 * MIN); expect(await live()).toMatchObject({ open: true }); expect(ranMs((await live())!, T + 80 * MIN)).toBe(80 * MIN); await act.stopTimer(T + 80 * MIN)
    await act.startNow(t.id, T + 100 * MIN); await act.countOn(T + 200 * MIN); expect(ranMs((await live())!, T + 200 * MIN)).toBe(15 * MIN)
  })
})

describe('how long it really took', () => {
  it('takes any length, adds later clocks, can be undone, and does not follow a repeating task', async () => {
    const t = await add(); await act.editTask(t.id, { repeat: 'week' }, T); await act.startNow(t.id, T); await act.complete(t.id, T + 20 * MIN); expect(await took(t.id)).toBe(20)
    await act.setTook(t.id, 200, T + 30 * MIN); expect(await took(t.id)).toBe(200); await getNotice()!.undo!(); expect(await took(t.id)).toBe(20); await act.setTook(t.id, 200, T + 30 * MIN)
    await act.reopen(t.id, T + 40 * MIN); await act.startClock(t.id, T + 41 * MIN); await act.complete(t.id, T + 51 * MIN); expect(await took(t.id)).toBe(210)
    const next = (await db.tasks.toArray()).find((x) => x.status === 'open')!; expect(next.took).toBeUndefined()
    await act.setTook(t.id, null, T + 60 * MIN); expect(await took(t.id)).toBe(30)
  })
  it('is in a backup, with the setting for nudges', async () => {
    const t = await add(); await act.setTook(t.id, 300, T); await act.setStill({ back: 20 }); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file)
    expect(await took(t.id)).toBe(300); expect((await load()).prefs.still.back).toBe(20)
  })
})

describe('coming back', () => {
  it('asks after a long pause, later if asked to, and not at all when switched off', async () => {
    const t = await add(); await act.startClock(t.id, T); await act.pauseTimer(T); expect(nudgeOf(await live(), null, p, T + 9 * MIN)).toBeNull(); expect(nudgeOf(await live(), null, p, T + 10 * MIN)).toEqual({ kind: 'pause', at: T + 10 * MIN, since: T })
    expect(nudgeOf(await live(), null, { ...p, back: 0 }, T + 99 * MIN)).toBeNull(); expect(nudgeOf(await live(), null, { ...p, on: false }, T + 99 * MIN)).toBeNull()
    await act.askLater(10, T + 12 * MIN); expect(nudgeOf(await live(), null, p, T + 21 * MIN)).toBeNull(); expect(nudgeOf(await live(), null, p, T + 22 * MIN)).toMatchObject({ kind: 'pause', since: T })
  })
  it('a break asks when it is over, without a clock after half an hour, and a forgotten one is let go', async () => {
    await act.takeRest(5, T); expect(nudgeOf(undefined, await rest(), p, T + 4 * MIN)).toBeNull(); expect(nudgeOf(undefined, await rest(), p, T + 5 * MIN)).toMatchObject({ kind: 'rest', at: T + 5 * MIN }); expect(nudgeOf(undefined, await rest(), p, T + 999 * MIN)).toBeNull()
    await act.takeRest(null, T); expect(nudgeOf(undefined, await rest(), p, T + LONG_REST - 1)).toBeNull(); expect(nudgeOf(undefined, await rest(), p, T + LONG_REST)).toMatchObject({ kind: 'rest' })
  })
  it('the break speaks for the pause behind it', async () => { const t = await add(); await act.startClock(t.id, T); await act.takeRest(20, T); expect(nudgeOf(await live(), await rest(), p, T + 15 * MIN)).toBeNull(); expect(nudgeOf(await live(), await rest(), p, T + 20 * MIN)).toMatchObject({ kind: 'rest' }) })
})
