import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { doneSteps, leftSteps, movesOf, steppedOn } from '../src/core/steps.ts'
import { weekOf } from '../src/core/targets.ts'
import { areasOf, scores } from '../src/core/wheel.ts'

const today = ymd(), yesterday = addDays(today, -1), all = async () => (await load()).tasks, get = async (id: string) => (await all()).find((t) => t.id === id)!
const add = async (...steps: string[]) => { const [t] = await act.capture('Clean the kitchen', { areaId: 'home' }); for (const s of steps) await act.plusSteps(t!.id, s); return t!.id }
const home = async () => { const s = await load(); return scores(s, areasOf(), '2000-01-01', today).by.get('home')!.points }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('adds one at a time, or a pasted list, after what was typed before', async () => {
  const id = await add(); await act.editTask(id, { step: 'Old one', steps: ['Old two'] }); await act.plusSteps(id, 'New'); await act.plusSteps(id, '- a\n2. b\n\n'); expect(leftSteps(await get(id))).toEqual(['Old one', 'Old two', 'New', 'a', 'b'])
  await act.plusSteps(id, Array.from({ length: 60 }, (_, i) => `x${i}`).join('\n')); expect(leftSteps(await get(id))).toHaveLength(40)
})
it('logs a ticked step on its day while the task stays open, in any order, and can take it back', async () => {
  const id = await add('One', 'Two', 'Three'); await act.tickStep(id, 1, 'Two'); let t = await get(id); expect(t.status).toBe('open'); expect(t.anchorDate).toBeNull(); expect(leftSteps(t)).toEqual(['One', 'Three']); expect(doneSteps(t)).toEqual([{ text: 'Two', on: today }]); expect(steppedOn([t], today)[0]!.steps).toEqual(['Two']); expect(getNotice()!.text).toBe('Logged as done today')
  await act.tickStep(id, 0, 'Two'); expect(leftSteps(await get(id))).toHaveLength(2)
  await act.dateStep(id, 0, 'Two', yesterday); t = await get(id); expect(steppedOn([t], today)).toEqual([]); expect(steppedOn([t], yesterday)).toHaveLength(1); await act.tickStep(id, 0, 'One', addDays(today, 3)); expect(doneSteps(await get(id))[1]).toEqual({ text: 'One', on: today })
  await act.untickStep(id, 0, 'Two'); expect(leftSteps(await get(id))).toEqual(['Two', 'Three']); await getNotice()?.undo?.()
})
it('counts a task once for each day it moved, never twice, and finishing never lowers it', async () => {
  const id = await add('One', 'Two', 'Three'); await act.tickStep(id, 0, 'One', yesterday); await act.tickStep(id, 0, 'Two'); await act.tickStep(id, 0, 'Three'); expect(await home()).toBe(2); expect(weekOf(await all(), Date.now())).toEqual([0, 0, 0, 0, 0, 1, 1])
  await act.complete(id); expect(await home()).toBe(2); expect(weekOf(await all(), Date.now())).toEqual([0, 0, 0, 0, 0, 1, 1]); expect(movesOf(await get(id)).find((m) => m.date === today)).toMatchObject({ finished: true, steps: ['Two', 'Three'] }); expect(steppedOn(await all(), today)).toEqual([])
})
it('reads steps done before days were kept, and keeps words and days together in a backup', async () => {
  const id = await add('One', 'Two'), { didOn: _, ...old } = await get(id); await db.tasks.put({ ...old, did: ['Early'] }); expect(movesOf(await get(id))).toEqual([]); await act.didStep(id, 'One'); expect(doneSteps(await get(id))).toEqual([{ text: 'Early', on: '' }, { text: 'One', on: today }])
  const was = await get(id), file = JSON.parse(await exportAll()), again = async (f: unknown) => { await db.delete(); await db.open(); await init(); await importAll(JSON.stringify(f)); return get(id) }; expect(await again(file)).toMatchObject({ did: was.did, didOn: was.didOn })
  file.tasks[0].did = [7, 'Early', 'One']; file.tasks[0].didOn = ['x', '', today]; expect(doneSteps(await again(file))).toEqual(doneSteps(was))
})
it('starts a repeating task from the top, and leaves the finished one its log', async () => {
  const id = await add('One', 'Two'); await act.editTask(id, { repeat: 'week' }); await act.tickStep(id, 0, 'One', yesterday); await act.complete(id); const next = (await all()).find((t) => t.status === 'open')!; expect([leftSteps(next), doneSteps(next)]).toEqual([['One', 'Two'], []]); expect(movesOf(await get(id))).toHaveLength(2)
})
it('changes, moves up and deletes', async () => { const id = await add('One', 'Two'); await act.stepFirst(id, 1, 'Two'); await act.writeStep(id, false, 0, 'Two', 'Deux'); await act.tickStep(id, 1, 'One'); await act.writeStep(id, true, 0, 'One', 'Un'); let t = await get(id); expect([leftSteps(t), doneSteps(t)]).toEqual([['Deux'], [{ text: 'Un', on: today }]]); await act.writeStep(id, false, 0, 'Deux', ''); t = await get(id); expect(t.step).toBeNull(); await getNotice()!.undo!(); expect((await get(id)).step).toBe('Deux') })
