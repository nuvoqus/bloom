import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { movesOf, smallest, steppedOn, subsOf } from '../src/core/steps.ts'
import { find } from '../src/core/study.ts'
import { weekOf } from '../src/core/targets.ts'

const today = ymd(), yesterday = addDays(today, -1), all = async () => (await load()).tasks, get = async (id: string) => (await all()).find((t) => t.id === id)!, under = async (id: string, step = 'Write') => subsOf(await get(id), step)
const add = async () => { const [t] = await act.capture('Report'), id = t!.id; await act.plusSteps(id, 'Write\nSend'); await act.addSub(id, 'Write', [], 'Find notes\n- Draft'); await act.addSub(id, 'Write', [1], 'First line'); return id }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('holds to-dos under a subtask, and one level more, no deeper', async () => {
  const id = await add(); expect(await under(id)).toEqual([{ text: 'Find notes' }, { text: 'Draft', subs: [{ text: 'First line' }] }]); await act.addSub(id, 'Write', [1, 0], 'Too deep'); await act.addSub(id, 'Nothing', [], 'Lost'); expect(JSON.stringify(await get(id))).not.toMatch(/Too deep|Lost/)
  expect(smallest(await get(id), 'Write')).toBe('Find notes'); await act.tickSub(id, 'Write', [], 0, 'Find notes'); expect(smallest(await get(id), 'Write')).toBe('First line'); await act.tickSub(id, 'Write', [1], 0, 'First line'); expect(smallest(await get(id), 'Write')).toBe('Draft'); await act.tickSub(id, 'Write', [], 1, 'Draft'); expect(smallest(await get(id), 'Write')).toBeNull()
})
it('logs each on its day, and counts the task once a day whatever the level', async () => {
  const id = await add(); await act.tickSub(id, 'Write', [1], 0, 'First line', yesterday); await act.tickSub(id, 'Write', [], 0, 'Find notes'); let t = await get(id); expect(t.status).toBe('open'); expect(steppedOn([t], yesterday)[0]!.steps).toEqual(['First line']); expect(steppedOn([t], today)[0]!.steps).toEqual(['Find notes'])
  await act.tickSub(id, 'Write', [1], 0, 'First line', today); await act.tickSub(id, 'Write', [], 1, 'Draft'); t = await get(id); expect(steppedOn([t], today)[0]!.steps).toEqual(['Find notes', 'Draft']); await act.tickStep(id, 0, 'Write'); t = await get(id); expect(steppedOn([t], today)[0]!.steps).toEqual(['Write']); expect(movesOf(t)).toHaveLength(1); expect(weekOf([t], Date.now()).at(-1)).toBe(1)
  await act.tickSub(id, 'Write', [], 0, 'Find notes', null); expect((await under(id))[0]).toEqual({ text: 'Find notes' }); await act.tickSub(id, 'Write', [], 0, 'Wrong words'); expect((await under(id))[0]!.on).toBeUndefined()
})
it('follows a step that is reworded, ticked or moved, and goes with one that is deleted', async () => {
  const id = await add(); await act.writeStep(id, false, 0, 'Write', 'Write it'); expect(await under(id, 'Write it')).toHaveLength(2); await act.editTask(id, { step: 'Open the file' }); expect(await under(id, 'Open the file')).toHaveLength(2); await act.stepFirst(id, 1, 'Send'); expect(await under(id, 'Open the file')).toHaveLength(2)
  await act.tickStep(id, 1, 'Open the file'); expect(await under(id, 'Open the file')).toHaveLength(2); await act.writeSub(id, 'Open the file', [], 1, 'Draft', 'Rough draft'); expect((await under(id, 'Open the file'))[1]).toMatchObject({ text: 'Rough draft', subs: [{ text: 'First line' }] }); await act.writeSub(id, 'Open the file', [], 0, 'Find notes', ''); expect(await under(id, 'Open the file')).toHaveLength(1)
  await act.writeStep(id, true, 0, 'Open the file', ''); expect((await get(id)).subs).toEqual([]); await getNotice()?.undo?.(); expect(await under(id, 'Open the file')).toHaveLength(1)
})
it('comes back from a backup, is found by search, and starts afresh when the task repeats', async () => {
  const id = await add(); await act.tickSub(id, 'Write', [1], 0, 'First line', yesterday); const was = (await get(id)).subs, raw = JSON.parse(await exportAll()); await db.delete(); await db.open(); await init(); await importAll(JSON.stringify(raw)); expect((await get(id)).subs).toEqual(was); expect(find(await load(), 'first line')).toHaveLength(1)
  raw.tasks[0].subs = [null, 7, { of: 'Write', list: [null, { text: 'ok', on: 'x', subs: 'no' }, { text: ' ' }] }, { of: '', list: [{ text: 'a' }] }]; await db.delete(); await db.open(); await init(); await importAll(JSON.stringify(raw)); expect((await get(id)).subs).toEqual([{ of: 'Write', list: [{ text: 'ok' }] }])
  await act.editTask(id, { repeat: 'day' } as act.TaskEdit); await act.tickSub(id, 'Write', [], 0, 'ok'); await act.complete(id); const next = (await all()).find((t) => t.status === 'open')!; expect(subsOf(next, 'Write')).toEqual([{ text: 'ok' }]); expect((await under(id))[0]!.on).toBe(today)
})
