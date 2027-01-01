import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { db, init, load } from '../src/core/db.ts'
import { toMarkdown } from '../src/core/items.ts'
import { asksSeason, bedsOf, bingo, nextOn, petalsOf, QUIET_DAYS, seasonOf, SPARKS, SQUARES, squaresOf, stepsOf, wakes } from '../src/core/year.ts'
import type { Item, Task } from '../src/core/types.ts'

const byId = (a: Item, b: Item) => (a.id < b.id ? -1 : 1), undo = () => getNotice()!.undo!(), DAY = 86_400_000, t0 = new Date(2027, 1, 10, 12).getTime()
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('goals as flowers', () => {
  it('plants a goal with its first step, and undo takes both away', async () => {
    const g = (await act.plantGoal('skill', 'Learn to swim', 'Find the pool’s opening hours'))!; let s = await load()
    expect(stepsOf(g, s.tasks).map((t) => t.title)).toEqual(['Find the pool’s opening hours']); expect(bedsOf(s.items).beds.map((b) => b.goal?.title)).toEqual([undefined, 'Learn to swim', undefined])
    await undo(); s = await load(); expect(s.items).toEqual([]); expect(s.tasks).toEqual([])
  })
  it('gives goals from before a bed, and a fourth one waits', async () => {
    for (const title of ['One', 'Two', 'Three', 'Four']) await act.newItem('goal', { title }, null, t0 + title.length)
    const { beds, more } = bedsOf((await load()).items); expect(beds.every((b) => b.goal)).toBe(true); expect(more).toHaveLength(1)
  })
  it('a petal for each step, and only a finished goal is in full bloom', () => {
    const steps = (done: number, all: number) => Array.from({ length: all }, (_, i) => ({ status: i < done ? 'done' : 'open' }) as Task)
    expect(petalsOf(steps(0, 0))).toEqual({ all: 5, full: 0 }); expect(petalsOf(steps(2, 3))).toEqual({ all: 5, full: 2 }); expect(petalsOf(steps(3, 3))).toEqual({ all: 5, full: 5 }); expect(petalsOf(steps(8, 8))).toEqual({ all: 8, full: 8 }); expect(petalsOf(steps(39, 40))).toEqual({ all: 10, full: 9 }); expect(petalsOf(steps(40, 40))).toEqual({ all: 10, full: 10 })
  })
  it('asks once a season, never in the one it was planted in; letting go can be undone', async () => {
    const g = (await act.plantGoal('path', 'Write a book', '', t0))!, later = t0 + 90 * DAY; expect(asksSeason(g, t0 + DAY)).toBe(false); expect(asksSeason(g, later)).toBe(true)
    await act.answerSeason(g.id, seasonOf(later), true); expect(asksSeason((await db.items.get(g.id))!, later)).toBe(false); await act.answerSeason(g.id, seasonOf(later), false); expect((await db.items.get(g.id))!.state).toBe('gone'); await undo(); expect((await db.items.get(g.id))!.state).toBe('on')
  })
  it('offers the smallest step after two quiet weeks, and nothing before', async () => {
    const g = (await act.plantGoal('path', 'Write a book', 'Write a chapter', t0))!; await act.capture('Write one line', { itemId: g.id, minutes: 2 }, t0 + DAY); const { tasks } = await load()
    expect(wakes(g, tasks, t0 + QUIET_DAYS * DAY)).toBeNull(); expect(wakes(g, tasks, t0 + (QUIET_DAYS + 2) * DAY)?.title).toBe('Write one line')
  })
  it('finds the next such weekday', () => { expect(nextOn(3, t0)).toBe('2027-02-10'); expect(nextOn(2, t0)).toBe('2027-02-16') })
  it('keeps the bed and the season in a backup, out of a saved file', async () => {
    const g = (await act.plantGoal('life', 'See friends', 'Text one'))!; await act.answerSeason(g.id, '2027Q2', true); await act.writeSquares('2027', [{ at: 3, text: 'Dance' }]); await act.flipSquare(squaresOf((await load()).items, '2027')[3]!.item!.id)
    const was = (await load()).items, file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).items.sort(byId)).toMatchObject([...was].sort(byId)); expect(toMarkdown(was.find((i) => i.id === g.id)!, was)).not.toContain('2027Q2')
  })
})
describe('bingo', () => {
  const grid = (done: number[]) => squaresOf(Array.from({ length: SQUARES }, (_, at) => ({ id: String(at), kind: 'square', title: `S${at}`, state: done.includes(at) ? 'done' : 'open', fields: { card: '2027', at: String(at) } }) as unknown as Item), '2027')
  it('counts rows, columns and corners to corner, and says what is one away', () => {
    expect(bingo(grid([])).lines).toBe(0); expect(bingo(grid([0, 1, 2])).near?.at).toBe(3); expect(bingo(grid([0, 1, 2, 3])).lines).toBe(1); expect(bingo(grid([0, 5, 10, 15, 3, 6, 9, 12])).lines).toBe(2); expect(bingo(grid([...Array(16).keys()])).lines).toBe(10); expect(SPARKS.length).toBeGreaterThanOrEqual(SQUARES)
  })
  it('clears an open square with no words, never a finished one', async () => {
    await act.writeSquares('2027', [{ at: 0, text: 'A' }, { at: 1, text: 'B' }]); const [a] = squaresOf((await load()).items, '2027'); await act.flipSquare(a!.item!.id); await act.writeSquares('2027', [{ at: 0, text: '' }, { at: 1, text: ' ' }])
    expect((await load()).items.map((i) => i.title)).toEqual(['A'])
  })
})
it('says so when a picture is too large, and saves nothing', async () => { await expect(act.addDream('Sea', { name: 'a.bin', mime: 'image/png', data: new ArrayBuffer(act.FILE_MAX + 1) })).rejects.toThrow(); expect((await load()).items).toEqual([]) })
