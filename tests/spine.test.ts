import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { areaOfTask, areasOf, fedOn, homeless, inPart, likeOnes } from '../src/core/wheel.ts'

const today = ymd(), add = async (title: string, more = {}) => (await act.capture(title, more))[0]!
const partOf = async (id: string) => { const s = await load(); return areaOfTask(s.tasks.find((t) => t.id === id)!, areasOf(s.prefs.wheel), new Map(s.items.map((i) => [i.id, i])))?.id ?? null }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('every task hangs from a part of life', () => {
  it('reads it from the space, lets the person change it, and moves the task along', async () => {
    const t = await add('Zzz', { areaId: 'money' }); expect(await partOf(t.id)).toBe('money')
    await act.setPart(t.id, 'career'); let now = (await load()).tasks[0]!; expect(now.part).toBe('career'); expect(now.areaId).not.toBe('money'); expect(getNotice()!.text).toBe('Now part of Career')
    await getNotice()!.undo!(); expect(await partOf(t.id)).toBe('money')
    await act.setPart(t.id, 'none'); expect(await partOf(t.id)).toBeNull()
    await act.setPart(t.id, 'health'); await act.editTask(t.id, { areaId: 'home' }); now = (await load()).tasks[0]!; expect(now.part).toBeUndefined(); expect(await partOf(t.id)).toBe('home')
  })
  it('a part that was taken off the wheel gives way to what is plain', async () => { const t = await add('Zzz', { areaId: 'money' }); await act.setPart(t.id, 'fun'); await act.setWheel([{ id: 'fun', off: true }]); expect(['money', null]).toContain(await partOf(t.id)) })
  it('steps of a goal stay under the goal, and its part covers them', async () => {
    await act.plantGoal('path', 'Open a small shop', 'Find a name')
    const s = await load(), goal = s.items.find((i) => i.kind === 'goal')!, { branches } = inPart(s, areasOf().find((a) => a.id === 'career')!, areasOf(), today); expect(branches[0]!.item!.id).toBe(goal.id); expect(branches[0]!.tasks.map((t) => t.title)).toEqual(['Find a name'])
  })
  it('one part holds goals, projects and single tasks, each task once', async () => {
    await add('Alone', { areaId: 'work' }); const p = await add('In it', { areaId: 'work' }); await act.newItem('project', { title: 'Website' }, null, Date.now(), 'work'); let s = await load(); const pr = s.items.find((i) => i.kind === 'project')!; await db.tasks.put({ ...p, itemId: pr.id }); await add('A thought', { areaId: 'work', kind: 'thought' }); s = await load()
    const r = inPart(s, areasOf()[0]!, areasOf(), today); expect(r.single.map((t) => t.title)).toEqual(['Alone']); expect(r.branches.map((b) => [b.title, b.tasks.length])).toEqual([['Website', 1]])
  })
  it('asks only about what has no part: goals, sorted tasks, finished things', async () => {
    await add('Inbox zzz'); const k = await add('Kept zzz', { sorted: true }); await add('Done zzz', { doneOn: today }); await add('Pay rent', { sorted: true }); let s = await load(), h = homeless(s, areasOf(), Date.now(), today); expect(h.tasks.map((t) => t.title)).toEqual(['Kept zzz', 'Done zzz'])
    await act.setPart(k.id, 'fun'); await act.setPart(h.tasks[1]!.id, 'none'); s = await load(); h = homeless(s, areasOf(), Date.now(), today); expect(h.tasks).toEqual([])
    expect(likeOnes('Another kept one', s, areasOf())).toMatchObject({ area: { id: 'fun' }, why: 'Kept zzz' }); expect(likeOnes('Other', s, areasOf())).toBeNull()
  })
  it('finishing says which part grew, once a day for one task, and today shows what it fed', async () => {
    const t = await add('Send it', { areaId: 'work' }); await act.plusSteps(t.id, 'one\ntwo'); await act.tickStep(t.id, 0, 'one'); expect(getNotice()!.grew).toMatchObject({ name: 'Career', from: 1, to: 2 })
    await act.tickStep(t.id, 0, 'two'); expect(getNotice()!.grew).toBeUndefined(); const o = await add('Zzz'); await act.complete(o.id); expect(getNotice()!.grew).toBeUndefined()
    const s = await load(); expect(fedOn(s, areasOf(), today).map((x) => [x.a.id, x.n])).toEqual([['career', 1]])
  })
  it('the next copy of a repeating task keeps its part, and a backup does too', async () => {
    const t = await add('Zzz', { sorted: true }); await act.setPart(t.id, 'calm'); await act.editTask(t.id, { repeat: 'week' }); await act.complete(t.id); const s = await load(); expect(s.tasks.map((x) => x.part)).toEqual(['calm', 'calm'])
    const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).tasks.map((x) => x.part)).toEqual(['calm', 'calm'])
  })
})
