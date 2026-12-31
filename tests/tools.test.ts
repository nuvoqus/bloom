import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { unsorted } from '../src/core/guess.ts'
import { ticked } from '../src/core/items.ts'
import { shapeOf } from '../src/core/shape.ts'
import { fitsBefore, waitingFor } from '../src/core/waiting.ts'

const NOON = new Date(2026, 5, 10, 12, 0).getTime(), today = ymd(NOON), MIN = 60_000
const book = (title: string, start: string | null, more = {}) => act.saveEvent(null, { title, date: today, start, end: null, weekly: false, until: null, courseId: null, note: '', leave: null, ...more }, NOON)
const wait = async (now = NOON, off: string[] = []) => waitingFor(await load(), today, now, off)
const again = async () => { const f = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(f) }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('waiting mode', () => {
  it('counts to when to leave, not to when it starts', async () => {
    await book('Dentist', '14:30', { leave: 30 }); expect(await wait()).toMatchObject({ left: 120 * MIN, gear: false }); await again(); expect((await wait())!.left).toBe(120 * MIN)
    expect(await wait(NOON + 111 * MIN)).toMatchObject({ gear: true }); expect((await wait(NOON + 130 * MIN))!.left).toBe(0); expect(await wait(NOON + 150 * MIN)).toBeNull()
  })
  it('stays away for things far off, past, without a time, on other days, or hidden for today', async () => {
    await book('Evening class', '19:00'); await book('Breakfast', '08:00'); await book('Birthday', null); await book('Tomorrow', '13:00', { date: addDays(today, 1) }); expect(await wait()).toBeNull()
    await book('Call', '13:00'); const w = (await wait())!; expect(w.event.title).toBe('Call'); await act.hideWaiting(w.event.id, NOON); const d = (await load()).days.find((x) => x.id === today)!; expect(await wait(NOON, d.waitOff)).toBeNull()
  })
  it('a weekly thing counts on its day', async () => { await book('Lecture', '13:00', { date: addDays(today, -7), weekly: true }); expect((await wait())!.event.title).toBe('Lecture') })
  it('offers only small things that end in good time', async () => {
    for (const [t, m] of [['five', 5], ['quarter', 15], ['hour', 60]] as const) await act.capture(t, { minutes: m }, NOON); await act.capture('a worry', { kind: 'worry', minutes: 5 }, NOON); const { tasks } = await load()
    expect(fitsBefore(tasks, today, 60 * MIN).map((t) => t.title)).toEqual(['five', 'quarter']); expect(fitsBefore(tasks, today, 16 * MIN).map((t) => t.title)).toEqual(['five']); expect(fitsBefore(tasks, today, 9 * MIN)).toEqual([])
  })
})

it('habits: a tap grows, a second tap takes it back, and neither they nor joys hold a space open', async () => {
  const h = (await act.newItem('habit', { title: 'Drink water', fields: { tiny: 'One sip' } }))!; await act.tick(h.id); expect(ticked(await load(), h.id, ymd())).toBe(true); await again(); expect(ticked(await load(), h.id, ymd())).toBe(true); await act.tick(h.id); expect(ticked(await load(), h.id, ymd())).toBe(false)
  await act.newItem('joy', { title: 'Sing', fields: { size: '2 minutes' } }); await act.setModule('me', false); const shape = shapeOf(await load(), undefined, Date.now()); expect(shape.busy).not.toContain('me'); expect(shape.pages.map((p) => p.id)).not.toContain('me')
})
it('a little joy is a rest: the timer waits, and the name stays when more time is taken', async () => {
  const [t] = await act.capture('Report', {}, NOON); await act.startNow(t!.id, NOON); await act.takeRest(10, NOON + MIN, 'Step outside'); const s = await load(); expect(s.sessions[0]!.leftMs).toBeGreaterThan(0); expect(s.prefs.rest).toMatchObject({ what: 'Step outside', until: NOON + 11 * MIN })
  await act.takeRest(5, NOON + 2 * MIN); expect((await load()).prefs.rest!.what).toBe('Step outside'); await act.resumeTimer(NOON + 3 * MIN); expect((await load()).prefs.rest).toBeNull()
})
it('an idea becomes a task or a project without losing its words', async () => {
  const [a] = await act.capture('Pottery stall', { kind: 'idea', sorted: true }, NOON), [b] = await act.capture('Tiny library', { kind: 'idea', sorted: true }, NOON + 1); await act.editTask(b!.id, { note: 'by the gate' }, NOON); expect(unsorted((await load()).tasks)).toEqual([])
  await act.ideaTo(a!.id, 'task', NOON); expect(unsorted((await load()).tasks).map((t) => t.title)).toEqual(['Pottery stall']); await act.ideaTo(b!.id, 'project', NOON); const s = await load(); expect(s.items[0]).toMatchObject({ kind: 'project', title: 'Tiny library', body: 'by the gate' }); expect(s.tasks.find((t) => t.id === b!.id)).toMatchObject({ status: 'dropped', note: 'by the gate' })
})
it('How I work best is kept, restored, changed in place and emptied', async () => {
  await act.saveManual('start', 'When I can’t start, this helps', 'Shoes on'); await again(); await act.saveManual('start', 'x', 'Shoes on, music'); const s = await load(); expect(s.items.map((i) => [i.title, i.body])).toEqual([['When I can’t start, this helps', 'Shoes on, music']]); await act.saveManual('start', 'x', ' '); expect((await load()).items).toEqual([])
})
