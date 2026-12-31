import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { liveSession } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { realMinutes, showedUp, worthSaying } from '../src/core/honest.ts'
import { progress } from '../src/steps/tiny.ts'

const T = 1_800_000_000_000, MIN = 60_000
const add = async (title: string, more = {}) => (await act.capture(title, more, T))[0]!
const get = async (id: string) => (await db.tasks.get(id))!
const live = async () => liveSession((await load()).sessions)
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('a list of tiny steps', () => {
  it('moves on one step at a time, and Undo brings the step back', async () => {
    const t = await add('Outline'); await act.editTask(t.id, { step: ' Open it ', steps: ['Write a heading', '', 'Add notes'] }, T); expect(progress(await get(t.id))).toEqual({ done: 0, of: 3, listed: true })
    await act.didStep(t.id, 'Open it', T); expect(await get(t.id)).toMatchObject({ step: 'Write a heading', steps: ['Add notes'], did: ['Open it'] })
    await getNotice()!.undo!(); expect(await get(t.id)).toMatchObject({ step: 'Open it', steps: ['Write a heading', 'Add notes'], did: [] })
    for (const s of ['Open it', 'Write a heading', 'Add notes']) await act.didStep(t.id, s, T)
    expect(await get(t.id)).toMatchObject({ step: null, steps: [], status: 'open' }); expect(progress(await get(t.id))).toEqual({ done: 3, of: 3, listed: false })
  })
  it('an empty first line never leaves a gap, and tasks from before keep working', async () => {
    const t = await add('Outline'); await act.editTask(t.id, { step: '', steps: ['One', 'Two'] }, T); expect(await get(t.id)).toMatchObject({ step: 'One', steps: ['Two'] })
    const { did: _d, steps: _s, ...old } = await get(t.id); await db.tasks.put(old); expect(progress(old)).toEqual({ done: 0, of: 1, listed: false }); await act.didStep(t.id, 'One', T); expect(await get(t.id)).toMatchObject({ did: ['One'], step: null })
  })
})
describe('how far it got', () => {
  it('part keeps the task open, all finishes it, and changing the answer changes it back', async () => {
    const t = await add('Essay'); await act.startNow(t.id, T); const s = (await live())!; await act.howFar(s.id, 'part', T); expect((await live())!.how).toBeUndefined()
    await act.stopTimer(T + 6 * MIN); await act.howFar(s.id, 'some', T + 6 * MIN); expect((await get(t.id)).status).toBe('open'); let snap = await load(); expect(showedUp(snap.tasks, snap.sessions, new Date(T).toLocaleDateString('sv'))).toMatchObject([{ how: 'some' }])
    await act.howFar(s.id, 'all', T + 7 * MIN); expect(await get(t.id)).toMatchObject({ status: 'done', completedAt: T + 7 * MIN }); snap = await load(); expect(snap.sessions[0]).toMatchObject({ outcome: 'done', ranMin: 6 }); expect(showedUp(snap.tasks, snap.sessions, new Date(T).toLocaleDateString('sv'))).toEqual([])
    await act.howFar(s.id, 'part', T + 8 * MIN); expect(await get(t.id)).toMatchObject({ status: 'open', completedAt: null })
  })
  it('adds up every timer on the task and only speaks up when the plan was off', async () => {
    const t = await add('Essay', { minutes: 15 }); await act.startNow(t.id, T); await act.stopTimer(T + 12 * MIN); await act.startNow(t.id, T + 60 * MIN); await act.complete(t.id, T + 70 * MIN); expect(realMinutes((await load()).sessions, t.id)).toBe(22)
    expect(worthSaying(15, 22)).toBe(20); expect(worthSaying(15, 17)).toBeNull(); expect(worthSaying(5, 0)).toBeNull(); expect(worthSaying(60, 400)).toBe(180); expect(worthSaying(15, 1)).toBe(5)
  })
  it('a better guess is used for the same words next time, only once the person said so', async () => {
    const t = await add('Wash the car', { minutes: 15 }); await act.complete(t.id, T); expect((await add('Wash the car')).minutes).toBe(15)
    await act.setUsual(t.id, 25, T + 1); expect((await add('wash the car')).minutes).toBe(25); expect((await add('Wash the car', { minutes: 10 })).minutes).toBe(10); expect((await add('Wash the dog')).minutes).toBe(15); await act.setUsual(t.id, null, T + 2); expect((await add('Wash the car')).minutes).toBe(15)
  })
})
describe('a rest', () => {
  it('stops the clock, and coming back carries on where it was', async () => {
    const t = await add('Essay', { minutes: 15 }); await act.startNow(t.id, T); await act.takeRest(10, T + 5 * MIN); expect((await live())!.leftMs).toBe(10 * MIN); expect((await load()).prefs.rest).toEqual({ from: T + 5 * MIN, until: T + 15 * MIN })
    await act.resumeTimer(T + 40 * MIN); expect((await live())!.endsAt).toBe(T + 50 * MIN); expect((await load()).prefs.rest).toBeNull(); await act.stopTimer(T + 45 * MIN); expect((await db.sessions.toArray())[0]!.ranMin).toBe(10)
  })
  it('works without a timer or a set length, and starting anything ends it', async () => { const t = await add('Essay'); await act.takeRest(null, T); expect((await load()).prefs.rest).toEqual({ from: T, until: null }); await act.startNow(t.id, T + 1); expect((await load()).prefs.rest).toBeNull() })
})
it('a backup brings steps, the better guess and finished timers to a new device, never a running one', async () => {
  const t = await add('Essay'), u = await add('Other'); await act.editTask(t.id, { step: 'One', steps: ['Two'] }, T); await act.setUsual(t.id, 25, T); await act.startNow(t.id, T); await act.stopTimer(T + 9 * MIN); await act.howFar((await db.sessions.toArray())[0]!.id, 'part', T + 9 * MIN); await act.startNow(u.id, T + 20 * MIN)
  const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); const s = await db.sessions.toArray()
  expect(await get(t.id)).toMatchObject({ step: 'One', steps: ['Two'], usual: 25 }); expect(s).toHaveLength(1); expect(s[0]).toMatchObject({ how: 'part', ranMin: 9, outcome: 'stopped' }); expect((await load()).prefs.rest).toBeNull()
})
