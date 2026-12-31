import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { ymd } from '../src/core/dates.ts'
import { asksFirst, blankDay, capOf, liveSession, suggest, suggestedRoom, todayOf } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { smaller, tinyStep } from '../src/steps/tiny.ts'
import type { Day } from '../src/core/types.ts'

const today = ymd(), d = (p: Partial<Day> = {}): Day => ({ ...blankDay(today), ...p }), get = async (id: string) => (await db.tasks.get(id))!
const add = async (title: string, more = {}) => (await act.capture(title, more))[0]!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('the check-in', () => {
  it('suggests from mind, body and attention, and the person’s number wins', () => {
    expect(suggestedRoom(d())).toBe(2); expect(suggestedRoom(d({ energy: 'low' }))).toBe(1); expect(suggestedRoom(d({ energy: 'high' }))).toBe(3)
    expect(suggestedRoom(d({ energy: 'mid', body: 'low', attention: 'steady' }))).toBe(2); expect(suggestedRoom(d({ energy: 'low', body: 'low', attention: 'scattered' }))).toBe(1)
    expect(capOf(d({ energy: 'low', room: 4 }))).toBe(4); expect(capOf(d({ room: 4, survival: true }))).toBe(1)
  })
  it('asks once, and never again after an answer, a skip or a start', async () => {
    expect(asksFirst(d(), false)).toBe(true); expect(asksFirst(d(), true)).toBe(false)
    for (const p of [{ skipped: true }, { energy: 'mid' }, { body: 'low' }, { attention: 'steady' }, { room: 1 }, { survival: true }, { intent: 'plan' }] as Partial<Day>[]) expect(asksFirst(d(p), false)).toBe(false)
    await act.skipCheckIn(); expect((await db.days.get(today))!.skipped).toBe(true)
  })
  it('a new answer lets the suggestion speak again; the number stays in bounds', async () => {
    await act.setRoom(99); expect(capOf(await db.days.get(today))).toBe(6); await act.setRoom(-3); expect(capOf(await db.days.get(today))).toBe(1); await act.setEnergy('high'); expect(capOf(await db.days.get(today))).toBe(3)
  })
  it('a day saved before 0.6 opens with nothing lost', async () => { const { body: _b, room: _r, skipped: _s, ...old } = d({ energy: 'high', basicsDone: ['x'] }); await db.days.put(old as Day); expect((await load()).days[0]).toMatchObject({ energy: 'high', body: null, room: null, skipped: false, basicsDone: ['x'] }) })
})

describe('tiny steps', () => {
  it('one done step is kept, the task joins today, no timer starts, and undo takes it all back', async () => {
    const t = await add('Clean the kitchen', { step: 'Put one cup in the sink' }), was = await get(t.id)
    await act.didStep(t.id, 'Put one cup in the sink'); expect(await get(t.id)).toMatchObject({ did: ['Put one cup in the sink'], step: null, anchorDate: today, status: 'open' })
    expect(liveSession((await load()).sessions)).toBeUndefined(); await getNotice()!.undo!(); expect(await get(t.id)).toEqual(was)
  })
  it('works on tasks saved before 0.6', async () => { const t = await add('Clean the kitchen'), { did: _d, kind: _k, ...old } = await get(t.id); await db.tasks.put(old); expect(tinyStep(await get(t.id)).step).toBeTruthy(); await act.didStep(t.id, 'Stand up'); expect((await get(t.id)).did).toEqual(['Stand up']) })
  it('never offers a step that was just done, and never a step about medicine', async () => {
    const t = await add('Clean the kitchen'); await act.didStep(t.id, tinyStep(t).step!); expect(tinyStep(await get(t.id))).toEqual({ step: null, why: 'ask' })
    expect(tinyStep(await add('Stop taking my medication')).step).toBeNull()
  })
  it('smaller ends instead of going round', async () => { const t = await add('Clean the kitchen'); let s = tinyStep(t).step, n = 0; while (s && n < 9) { s = smaller(t, s); n++ } expect(n).toBeLessThan(6) })
})

describe('starting and switching', () => {
  it('starting a task starts one timer for its own length and puts it on today', async () => {
    const a = await add('a', { minutes: 25 }), b = await add('b'); await act.startNow(a.id); expect(liveSession((await load()).sessions)).toMatchObject({ taskId: a.id, plannedMin: 25 })
    await act.startNow(a.id); expect(await db.sessions.count()).toBe(1); await act.startNow(b.id); expect(await db.sessions.where('outcome').equals('live').count()).toBe(1); expect((await get(b.id)).anchorDate).toBe(today)
  })
  it('Today and Now agree on the first task', async () => { const a = await add('a', { anchorDate: today }), b = await add('b', { anchorDate: today }); await act.showFirst(b.id); const s = await load(), l = todayOf(s.tasks, d(), s.prefs.nowTaskId); expect(l.next!.id).toBe(b.id); expect(l.rest.map((t) => t.id)).toEqual([a.id]) })
})

describe('capture', () => {
  it('needs no category, and keeps what the person calls it', async () => {
    expect((await add('Buy string')).kind).toBeNull(); const w = await act.capture('Worried about Friday\nand the bus', { kind: 'worry' }); expect(w).toHaveLength(1); expect(w[0]!.note).toContain('and the bus')
    expect(suggest((await load()).tasks, today, Date.now()).map((x) => x.task.title)).toEqual(['Buy string'])
  })
  it('kinds and steps come back from a backup, and nonsense in one does not', async () => {
    const t = await add('Tidy', { kind: 'idea' }); await act.didStep(t.id, 'Stand up'); const file = await exportAll(); await db.tasks.clear(); await importAll(file); expect(await get(t.id)).toMatchObject({ kind: 'idea', did: ['Stand up'] })
    const bad = JSON.parse(file); bad.tasks[0].kind = '<b>'; bad.tasks[0].did = [1, null, 'ok']; await db.tasks.clear(); await importAll(JSON.stringify(bad)); expect(await get(t.id)).toMatchObject({ kind: null, did: ['ok'] })
  })
})
