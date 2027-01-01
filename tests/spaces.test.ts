import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { dumped, guess, oldOnes, unsorted } from '../src/core/guess.ts'
import { shapeOf } from '../src/core/shape.ts'

const NOW = Date.now(), DAY = 86_400_000, today = ymd(NOW)
const add = async (title: string, more = {}, at = NOW) => (await act.capture(title, more, at))[0]!
const get = async (id: string) => (await db.tasks.get(id))!
const open = async () => (await db.tasks.toArray()).filter((t) => t.status === 'open')
const names = async () => shapeOf(await load(), undefined, NOW).pages.map((p) => p.name)
const again = async () => { const f = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(f) }
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('a repeating task', () => {
  const weekly = async () => { const t = await add('Water plants', { due: today, step: 'Fill the can' }); await act.editTask(t.id, { repeat: 'week' }, NOW); return t.id }
  const ways: [string, (id: string) => Promise<unknown>][] = [
    ['Done', (id) => act.complete(id, NOW)],
    ['the still-there question', async (id) => { await act.startNow(id, NOW); await act.finishAt({ kind: 'still', s: (await load()).sessions[0]!, at: NOW } as never, NOW) }],
  ]
  for (const [name, finish] of ways) it(`finished through ${name}, comes back once, with its steps`, async () => {
    const id = await weekly(); await act.didStep(id, 'Fill the can', NOW); await finish(id)
    expect((await get(id)).status).toBe('done'); const next = await open(); expect(next).toHaveLength(1); expect(next[0]).toMatchObject({ title: 'Water plants', due: addDays(today, 7), repeat: 'week', step: 'Fill the can', did: [], anchorDate: null })
  })
  it('opened again takes the untouched copy back, so there are never two', async () => {
    const id = await weekly(); await act.complete(id, NOW); await act.reopen(id, NOW + 1); const left = await open(); expect(left.map((t) => t.id)).toEqual([id]); expect(left[0]!.repeat).toBe('week')
  })
  it('a copy that was changed is never taken away', async () => {
    const id = await weekly(); await act.complete(id, NOW); const [next] = await open(); await act.editTask(next!.id, { note: 'use the blue can' }, NOW + 5); await act.reopen(id, NOW + 9); expect((await open()).map((t) => t.id).sort()).toEqual([id, next!.id].sort())
  })
})

describe('the Inbox', () => {
  it('guesses from the words, and from what was sorted before', async () => {
    const pay = await add('Pay the rent'), worry = await add('Worried about the talk'), idea = await add('Idea: a tiny balcony garden'); let s = await load()
    expect(guess(pay, s)).toMatchObject({ kind: 'task', areaId: 'money' }); expect(guess(pay, s).why).toContain('pay'); expect(guess(worry, s).kind).toBe('worry'); expect(guess(idea, s).kind).toBe('idea')
    expect(guess(await add('Zumba shoes'), s)).toMatchObject({ areaId: null, why: null })
    await add('Zumba class sign up', { areaId: 'create' }); s = await load(); expect(guess(await add('Zumba shoes again'), s)).toMatchObject({ areaId: 'create' }); expect(guess(await add('Zumba bag'), s).why).toContain('Zumba class')
  })
  it('sorts into a space, opens it, and Undo puts everything back', async () => {
    const t = await add('Pay the rent'); await act.sortInto(t.id, 'task', 'money', 'money', NOW); expect(unsorted((await load()).tasks)).toEqual([]); expect(await names()).toContain('Money'); expect(getNotice()!.text).toBe('Kept in Money')
    await getNotice()!.undo!(); expect(unsorted((await load()).tasks).map((x) => x.title)).toEqual(['Pay the rent']); expect(await names()).not.toContain('Money')
  })
  it('a thought kept without a space leaves the Inbox, stays findable, and survives a backup', async () => {
    const t = await add('Clouds look like sheep'); await act.sortInto(t.id, 'thought', null, null, NOW); await again(); const s = await load(); expect(unsorted(s.tasks)).toEqual([]); expect(dumped(s.tasks).map((x) => x.title)).toEqual(['Clouds look like sheep'])
  })
  it('old things: only those with no day and no one waiting', async () => {
    const then = NOW - 90 * DAY, a = await add('Old', {}, then); await add('Old but due', { due: today }, then); await add('New'); const old = oldOnes((await load()).tasks, NOW); expect(old.map((t) => t.id)).toEqual([a.id])
    await act.archiveOld((await load()).tasks.map((t) => t.id), NOW); expect((await load()).tasks.filter((t) => t.status === 'open').map((t) => t.title)).toEqual(['Old but due'])
  })
})

describe('spaces', () => {
  it('take the person’s own name, survive hiding and a backup, and can go back', async () => {
    await act.renameSpace('home', '  Our flat '); expect(await names()).toContain('Our flat'); await act.setModule('home', false); await act.setModule('home', true); await again(); expect(await names()).toContain('Our flat')
    await act.renameSpace('home', ''); expect(await names()).toContain('Home')
  })
  it('a project can live in any space and keeps it in place', async () => {
    const p = await act.newItem('project', { title: 'Paint the hall' }, null, NOW, 'home'); expect(p!.page).toBe('home'); await act.setModule('home', false); expect(await names()).toContain('Home'); expect(await names()).not.toContain('Goals')
    await again(); expect((await load()).items[0]).toMatchObject({ title: 'Paint the hall', page: 'home' })
  })
})

it('a backup from 0.8 still restores: tasks without the new fields get them', async () => {
  const file = { app: 'bloom', version: 4, exportedAt: '', tasks: [{ id: 'x', title: 'From before', status: 'open', minutes: 15, createdAt: NOW, updatedAt: NOW, steps: ['b'], step: 'a', did: [] }], modules: [{ id: 'study', size: 'simple', changedAt: NOW }] }
  await importAll(JSON.stringify(file)); expect(await get('x')).toMatchObject({ title: 'From before', step: 'a', steps: ['b'], itemId: null, repeat: null, wakes: null, after: null, star: false }); expect(await names()).toContain('Learning')
})
