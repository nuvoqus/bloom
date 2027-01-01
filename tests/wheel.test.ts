import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { allAreas, areaOf, areasOf, crowded, scoreFor, scores, season, slice, validWheel } from '../src/core/wheel.ts'

beforeEach(async () => { await db.delete(); await db.open(); await init() })
const today = ymd(), ever = async () => { const s = await load(), a = areasOf(s.prefs.wheel); return scores(s, a, '2000-01-01', today) }
describe('the parts of a life', () => {
  it('has eight, and takes names, leaving out and own ones', () => {
    expect(areasOf().map((a) => a.id)).toEqual(['career', 'growth', 'health', 'money', 'people', 'fun', 'home', 'calm'])
    const set = validWheel([{ id: 'people', name: ' Love ' }, { id: 'home', off: true, focus: true }, { id: 'own-1', name: 'My dog' }, { id: 'own-2' }, { id: 'nope', name: 'x' }, null, { id: 'people' }])
    expect(set).toEqual([{ id: 'people', name: 'Love' }, { id: 'home', off: true }, { id: 'own-1', name: 'My dog' }]); expect(areasOf(set).map((a) => a.name)).toEqual(['Career', 'Growth', 'Health', 'Money', 'Love', 'Fun', 'Calm', 'My dog']); expect(allAreas(set).at(-1)!.emoji).toBe('🐕')
  })
  it('keeps three that feed the rest, never four', async () => { for (const id of ['career', 'health', 'calm', 'fun']) await act.setFocus(id, true); let s = await load(); expect(areasOf(s.prefs.wheel).filter((a) => a.focus).map((a) => a.id)).toEqual(['career', 'health', 'calm']); await act.setFocus('health', false); await act.setFocus('fun', true); s = await load(); expect(areasOf(s.prefs.wheel).filter((a) => a.focus).map((a) => a.id)).toEqual(['career', 'fun', 'calm']) })
  it('comes back from a backup', async () => { await act.setFocus('calm', true); await act.setWheel([...(await load()).prefs.wheel!, { id: 'own-a', name: 'Faith' }]); const was = (await load()).prefs.wheel, file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).prefs.wheel).toEqual(was) })
})
describe('the number', () => {
  it('starts at one, lifts with the first thing and ends at ten', () => { expect([0, 1, 2, 3, 6, 10, 44, 45, 500].map(scoreFor)).toEqual([1, 2, 2, 3, 4, 5, 9, 10, 10]) })
  it('fills from habits, finished things, time and milestones, each in its part', async () => {
    await act.newItem('habit', { title: 'Drink water' }); await act.newItem('habit', { title: 'Read a book' }); const [water, book] = ['Drink water', 'Read a book'].map((t) => (n: { title: string }) => n.title === t); let s = await load()
    await act.tick(s.items.find(water!)!.id); await act.tick(s.items.find(water!)!.id, addDays(today, -1)); await act.tick(s.items.find(book!)!.id)
    await act.capture('Call the bank', { areaId: 'money', doneOn: today }); await act.capture('Zzz', { doneOn: today }); await act.capture('Not finished', { areaId: 'money' })
    const [t] = await act.capture('Write the report', { areaId: 'work', doneOn: today }); await act.setTook(t!.id, 95)
    const g = (await act.plantGoal('skill', 'Swim', ''))!; await act.setGoalState(g.id, 'done')
    const r = await ever(), p = (id: string) => r.by.get(id)!.points; expect([p('health'), p('growth'), p('money'), p('career'), p('fun')]).toEqual([2, 6, 1, 4, 0]); expect(r.loose.map((x) => x.title)).toEqual(['Zzz']); expect(r.by.get('career')!.next).toBe(2)
    s = await load(); expect(s.items.find((i) => i.id === g.id)!.fields.reached).toBe(today); await act.editItem(g.id, { title: 'Swim far', fields: { why: 'joy' } }); expect((await load()).items.find((i) => i.id === g.id)!.fields.reached).toBe(today)
    await act.setGoalState(g.id, 'on'); expect((await ever()).by.get('growth')!.points).toBe(1)
  })
  it('never falls within a season when days go by', async () => {
    await act.newItem('habit', { title: 'Drink water' }); const s = await load(), id = s.items[0]!.id, t0 = new Date(2027, 1, 1, 12).getTime(); s.ticks = ['2027-01-05', '2027-01-06', '2027-01-07'].map((date) => ({ id: `${id}/${date}`, itemId: id, date, createdAt: 0, updatedAt: 0 }))
    const on = (now: number) => { const q = season(now); return scores(s, areasOf(), q.from, q.to).by.get('health')!.score }; expect([t0, t0 + 50 * 86_400_000].map(on)).toEqual([3, 3]); expect(on(new Date(2027, 3, 2).getTime())).toBe(1)
  })
  it('names seasons across a new year', () => { const n = new Date(2027, 0, 1, 9).getTime(); expect(season(n)).toMatchObject({ id: '2027Q1', from: '2027-01-01', to: '2027-03-31' }); expect(season(n, 1)).toMatchObject({ name: 'October to December 2026', from: '2026-10-01', to: '2026-12-31' }) })
  it('speaks of crowding only when three were chosen', async () => {
    for (let i = 0; i < 9; i++) await act.capture(`Report ${i}`, { areaId: 'work', doneOn: today }); const at = async () => { const s = await load(); return crowded(s, areasOf(s.prefs.wheel), today) }
    expect(await at()).toBeNull(); await act.setFocus('career', true); expect(await at()).toBeNull(); await act.setFocus('fun', true); expect(await at()).toMatchObject({ big: { id: 'career' }, small: { id: 'fun' } })
  })
  it('asks the person first, then the plain facts', async () => { await act.addDream('Sea', null); const s = await load(), i = s.items[0]!; expect(areaOf(i, areasOf())).toBeNull(); expect(areaOf({ ...i, fields: { area: 'fun' } }, areasOf())!.id).toBe('fun'); expect(areaOf({ ...i, fields: { area: 'home' } }, areasOf([{ id: 'home', off: true }]))).toBeNull() })
  it('draws whole slices', () => { expect(slice(0, 4, 100)).toBe('M180 180L180.0 80.0A100 100 0 0 1 280.0 180.0Z') })
})
