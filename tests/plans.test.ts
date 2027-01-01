import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { suggest } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { isPlan, planDay, soundsLikePlan } from '../src/core/plans.ts'
import { coming, itemsOn } from '../src/core/study.ts'
import { areaOfTask, areasOf, fedOn, scores } from '../src/core/wheel.ts'

const today = ymd(), areas = areasOf(), add = async (title: string, more = {}) => (await act.capture(title, more))[0]!, task = async (id: string) => (await load()).tasks.find((t) => t.id === id)!, fed = async () => fedOn(await load(), areas, today).map((x) => [x.a.id, x.why.map((w) => w.text)])
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('knows an outing by its name, and leaves work alone', () => { for (const x of ['Picnic by the lake', 'Sushi solo date', 'Dinner with Ines', 'Jazz concert']) expect([x, soundsLikePlan(x)]).toEqual([x, true]); for (const x of ['Cook dinner', 'Book the concert', 'Check the due date', 'Exam date', 'Pay rent', 'Update my CV']) expect([x, soundsLikePlan(x)]).toEqual([x, false]) })
it('an open plan never counts, not even when its clock ran for hours', async () => {
  const t = await add('Picnic by the lake', { part: 'fun' }); expect(isPlan(t)).toBe(true); await act.startNow(t.id, Date.now() - 2 * 3_600_000); await act.setPlan(t.id, true, null); const s = await load(); expect(s.sessions.every((x) => x.outcome !== 'live')).toBe(true); expect(await fed()).toEqual([]); expect(scores(s, areas, today, today).by.get('fun')!.points).toBe(0)
  await act.complete(t.id); expect((await fed())[0]).toEqual(['fun', ['Picnic by the lake']])
})
it('says which finished thing and which time counted for which part, each once', async () => {
  const a = await add('Write the invite', { part: 'career' }), b = await add('Long report', { part: 'career', minutes: 60 }); await act.complete(a.id); await act.startNow(b.id, Date.now() - 40 * 60_000); await act.stopTimer();expect(await fed()).toEqual([['career', ['Write the invite', 'Time on Long report']]])
})
it('has a day or someday, shows on that day, is not pushed before it, and a day gone by is not late', async () => {
  const t = await add('Sea swim with friends', { plan: true }); expect(planDay(t, today)).toBe('Someday'); expect(suggest((await load()).tasks, today, Date.now())).toEqual([]); const day = addDays(today, 3); await act.setPlan(t.id, true, day); expect(getNotice()!.text).toMatch(/^Planned for /); let s = await load(); expect(itemsOn(s, day).map((i) => i.kind)).toEqual(['aim']); expect(coming(s, today).map((i) => i.date)).toEqual([day]); expect(coming(s, addDays(day, 1))).toEqual([]); expect(planDay((await task(t.id)), addDays(day, 1))).toBe('Someday')
  await act.setPlan(t.id, true, today); expect(suggest((await load()).tasks, today, Date.now())[0]!.reason).toBe('You planned it for today')
  const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); s = await load(); expect(s.tasks[0]).toMatchObject({ plan: true, aim: today })
})
it('goes from plan to task and back, and Undo brings it back', async () => {
  const t = await add('Museum morning'); await act.setPlan(t.id, false, null); expect(isPlan(await task(t.id))).toBe(false); await act.editTask(t.id, { due: today }); await act.setPlan(t.id, true, today); expect(await task(t.id)).toMatchObject({ plan: true, aim: today, due: null }); await getNotice()!.undo!(); expect(await task(t.id)).toMatchObject({ plan: false, due: today })
})
it('an outing belongs to Fun unless it is about someone', async () => { const s = new Map(); expect(areaOfTask(await add('Brunch downtown'), areas, s)?.id).toBe('fun'); expect(areaOfTask(await add('Coffee with my sister'), areas, s)?.id).toBe('people'); expect(areaOfTask(await add('Dentist appointment'), areas, s)?.id).toBe('health') })
