import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { liveSession } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { askOf, AWAY, freshStill, gapOf } from '../src/core/still.ts'
import type { Session } from '../src/core/types.ts'

const T = 1_800_000_000_000, MIN = 60_000, p = freshStill()
const s = (more: Partial<Session> = {}): Session => ({ id: 's', taskId: 't', startedAt: T, plannedMin: 60, endsAt: T + 60 * MIN, leftMs: null, outcome: 'live', endedAt: null, ranMin: null, ...more })
const live = async () => liveSession((await load()).sessions)
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('Still there?', () => {
  it('asks in the middle of a long timer, only at the end of a short one, and not when paused or off', () => {
    expect(askOf(s(), p, T + 24 * MIN)).toBeNull(); expect(askOf(s(), p, T + 25 * MIN)).toEqual({ at: T + 25 * MIN, end: false, away: false })
    const short = s({ plannedMin: 15, endsAt: T + 15 * MIN }); expect(askOf(short, p, T + 14 * MIN)).toBeNull(); expect(askOf(short, p, T + 15 * MIN)).toMatchObject({ end: true })
    expect(askOf(s({ leftMs: 5 }), p, T + 99 * MIN)).toBeNull(); expect(askOf(s(), { ...p, on: false }, T + 99 * MIN)).toBeNull(); expect(askOf(s(), { ...p, every: 0 }, T + 40 * MIN)).toBeNull()
  })
  it('waits longer after every yes, never more than an hour', () => { expect(gapOf(25, 1)).toBeGreaterThan(gapOf(25, 0)); expect(gapOf(25, 9)).toBe(60 * MIN) })
  it('never counts time nobody confirmed', async () => {
    const [t] = await act.capture('a', { minutes: 15 }, T); await act.startNow(t!.id, T); const back = T + 15 * MIN + AWAY + 60 * MIN, a = askOf(await live(), p, back)!
    expect(a).toMatchObject({ end: true, away: true }); await act.stopAt(a, back); expect((await db.sessions.toArray())[0]).toMatchObject({ outcome: 'stopped', ranMin: 15 })
  })
  it('still on it gives more time; finished ends both; moved on carries the timer along', async () => {
    const [a] = await act.capture('a', { minutes: 15 }, T), [b] = await act.capture('b', { minutes: 10 }, T); await act.startNow(a!.id, T); let now = T + 15 * MIN
    await act.stillOn(askOf(await live(), p, now)!, 15, now); expect((await live())!.endsAt).toBe(now + 15 * MIN); now += 15 * MIN
    await act.switchTo(b!.id, askOf(await live(), p, now)!, now); expect((await live())!.taskId).toBe(b!.id); expect((await db.tasks.get(a!.id))!.status).toBe('open'); now += 10 * MIN
    await act.finishAt(askOf(await live(), p, now)!, now); expect(await live()).toBeUndefined(); expect((await db.tasks.get(b!.id))!.status).toBe('done')
  })
})
