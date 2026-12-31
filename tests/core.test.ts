import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { clearNotice, getNotice } from '../src/core/change.ts'
import { addDays, DAY, ymd } from '../src/core/dates.ts'
import { anchorsOn, capOf, leftOf, blankDay, liveSession, suggest, todayOf } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { SupportNeeded } from '../src/safety/index.ts'

const today = ymd()
const add = async (title: string, more = {}) => (await act.capture(title, more))[0]!
const get = async (id: string) => (await db.tasks.get(id))!
beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); clearNotice(); await init() })

describe('saving', () => {
  it('saves one task, or one per line', async () => {
    await add('  Call   Amina '); await act.capture('milk\n\n bread \n')
    expect((await load()).tasks.map((t) => t.title).sort()).toEqual(['Call Amina', 'bread', 'milk'])
    expect(await act.capture('   ')).toEqual([])
  })
  it('opens a page when something is put on it', async () => { await add('Pay rent', { areaId: 'money' }); expect(await db.modules.get('money')).toMatchObject({ size: 'simple' }) })
  it('never saves crisis wording without asking', async () => { await expect(act.capture('I want to kill myself')).rejects.toBeInstanceOf(SupportNeeded); const t = await add('Tidy'); await expect(act.editTask(t.id, { note: 'end my life' })).rejects.toBeInstanceOf(SupportNeeded); expect(await db.tasks.count()).toBe(1) })
})

describe('undo', () => {
  it('puts every kind of task change back exactly', async () => {
    const t = await add('Desk', { areaId: 'home' }), was = await get(t.id)
    for (const fn of [() => act.complete(t.id), () => act.remove(t.id), () => act.setAnchor(t.id), () => act.toTomorrow(t.id), () => act.keepTask(t.id, Date.now() + 5), () => act.editTask(t.id, { title: 'x', due: today, areaId: null })]) {
      await fn(); expect(await get(t.id)).not.toEqual(was); await getNotice()!.undo!(); expect(await get(t.id)).toEqual(was)
    }
  })
  it('undoes a new task, and the page it opened', async () => { await add('Pay', { areaId: 'money' }); await getNotice()!.undo!(); expect(await db.tasks.count()).toBe(0); expect(await db.modules.count()).toBe(0) })
  it('an old undo is gone once something newer changes', async () => { const t = await add('A'); await act.complete(t.id); await act.setEnergy('low'); expect(getNotice()).toBeNull() })
  it('finishing during a timer brings the timer back too', async () => { const t = await add('A'); await act.startTimer(t.id, 5); await act.complete(t.id); expect(liveSession((await load()).sessions)).toBeUndefined(); await getNotice()!.undo!(); expect(liveSession((await load()).sessions)?.taskId).toBe(t.id) })
})

describe('anchors', () => {
  it.each([['low', 1], ['mid', 2], ['high', 3]] as const)('%s weather holds %i', async (e, n) => {
    await act.setEnergy(e)
    for (let i = 0; i < n; i++) await add(`t${i}`, { anchorDate: today })
    await expect(add('extra', { anchorDate: today })).rejects.toBeInstanceOf(act.DayFull); expect(await db.tasks.count()).toBe(n)
  })
  it('holds even when two taps land together', async () => { await act.setEnergy('low'); const a = await add('a'), b = await add('b'); const r = await Promise.allSettled([act.setAnchor(a.id), act.setAnchor(b.id)]); expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1) })
  it('survival mode holds one', async () => { await act.setSurvival(true); expect(capOf(await db.days.get(today))).toBe(1) })
  it('worse weather removes nothing, and the person can swap', async () => {
    await act.setEnergy('high'); const made = []; for (const x of ['a', 'b', 'c']) made.push(await add(x, { anchorDate: today }))
    await act.setEnergy('low'); const now = async () => { const s = await load(); return todayOf(s.tasks, s.days.find((d) => d.id === today)!, s.prefs.nowTaskId) }
    expect((await now()).next!.title).toBe('a'); expect((await now()).later.map((t) => t.title)).toEqual(['b', 'c'])
    await act.showFirst(made[2]!.id); expect((await now()).next!.title).toBe('c'); expect((await now()).all).toHaveLength(3)
  })
  it('tomorrow full sends it to the Vault, not nowhere', async () => { const to = addDays(today, 1); await add('a', { anchorDate: to }); await add('b', { anchorDate: to }); const c = await add('c', { anchorDate: today }); expect(await act.toTomorrow(c.id)).toBe('vault'); expect(await get(c.id)).toMatchObject({ anchorDate: null, status: 'open' }) })
  it('suggests what is due first', async () => { await add('short', { minutes: 5 }); await add('bill', { minutes: 60, due: today }); expect(suggest((await load()).tasks, today, Date.now())[0]).toMatchObject({ task: { title: 'bill' }, reason: 'Due today' }) })
})

describe('timer', () => {
  const T = 1_800_000_000_000
  it('counts from the finish time, through pause, more time and stop', async () => {
    const t = await add('a'), live = async () => liveSession((await load()).sessions)!
    await act.startTimer(t.id, 5, T); expect(leftOf(await live(), T + 60_000)).toBe(240_000); expect(leftOf(await live(), T + DAY)).toBe(0)
    await act.pauseTimer(T + 60_000); expect(leftOf(await live(), T + DAY)).toBe(240_000)
    await act.resumeTimer(T + 100_000); await act.extendTimer(5, T + 100_000); expect(leftOf(await live(), T + 100_000)).toBe(540_000)
    await act.stopTimer(T + 160_000); expect((await db.sessions.toArray())[0]).toMatchObject({ outcome: 'stopped', ranMin: 2 })
  })
  it('only one runs at a time', async () => { const a = await add('a'), b = await add('b'); await act.startTimer(a.id, 5); await act.startTimer(b.id, 5); expect(await db.sessions.where('outcome').equals('live').count()).toBe(1) })
})

describe('backup', () => {
  it('goes round without loss', async () => {
    await act.setLook({ theme: 'mint' }); await act.togglePin('small'); await add('Pay rent', { areaId: 'money', due: today, note: 'ref 12' }); const was = (await load()).tasks, file = await exportAll()
    await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init()
    expect(await importAll(file)).toBe(1); const now = await load(); expect(now.tasks).toEqual(was); expect(now.prefs).toMatchObject({ theme: 'mint', pins: ['small'], welcomed: true }); expect(await importAll(file)).toBe(0)
  })
  it('brings open tasks from FirstStep', async () => {
    const f = { app: 'firststep', version: 1, tasks: [{ id: 'a', title: 'Walk', area: 'wellbeing', status: 'open', step: 'Put on shoes', createdAt: 5, updatedAt: 6 }, { id: 'b', title: 'Old', status: 'done' }] }
    expect(await importAll(JSON.stringify(f))).toBe(1); expect(await get('fs-a')).toMatchObject({ title: 'Walk', areaId: 'me', step: 'Put on shoes' })
  })
  it.each(['', '[]', 'null', '{"app":"other","version":1}', '{"app":"bloom","version":9}'])('refuses %s', async (x) => { await expect(importAll(x)).rejects.toThrow() })
  it('still reads a backup from when Bloom was called Twynd', async () => { expect(await importAll(JSON.stringify({ app: 'twynd', version: 1, tasks: [{ id: 'z', title: 'Early' }] }))).toBe(1) })
  it('drops nonsense inside a file', async () => { expect(await importAll(JSON.stringify({ app: 'bloom', version: 1, tasks: [null, 3, { id: 'x' }, { id: 'y', title: 'ok', areaId: 'budget', minutes: -4, due: 'soon' }], modules: 'no' }))).toBe(1); expect(await get('y')).toMatchObject({ areaId: null, minutes: 1, due: null }) })
})
