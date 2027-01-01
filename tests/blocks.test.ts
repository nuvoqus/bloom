import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { GENTLE, nowIn, partsOf, pushed, startingAt, toMin, validBlocksOfDay } from '../src/core/blocks.ts'
import { db, init, load } from '../src/core/db.ts'

const day = [{ id: 'a', name: 'Work', start: '09:00', min: 60 }, { id: 'b', name: 'Lunch', start: '10:00', min: 30 }, { id: 'c', name: 'Walk', start: '11:00', min: 30 }]
beforeEach(async () => { await db.delete(); await db.open(); await init() })
describe('the shape of a day', () => {
  it('knows what it is time for, also between two parts and after the last', () => {
    const p = partsOf(day), at = (hm: string) => { const x = nowIn(p, toMin(hm)); return [x.on?.id ?? null, x.next?.id ?? null] }
    expect(at('08:00')).toEqual([null, 'a']); expect(at('09:30')).toEqual(['a', 'b']); expect(at('10:45')).toEqual([null, 'c']); expect(at('12:00')).toEqual([null, null])
  })
  it('running late moves only what has not begun, and the present part lasts until the next', () => {
    const once = pushed(day, {}, toMin('09:50'), 15), twice = pushed(day, once, toMin('09:55'), 15); expect(once).toEqual({ b: 15, c: 15 }); expect(twice).toEqual({ b: 30, c: 30 })
    expect(partsOf(day, twice).map((p) => [p.from, p.to])).toEqual([[540, 630], [630, 660], [690, 720]])
  })
  it('moves the whole day, and the gentle one has no gaps', () => { expect(startingAt(day, '07:30').map((b) => b.start)).toEqual(['07:30', '08:30', '09:30']); const g = partsOf(GENTLE.map((b, i) => ({ ...b, id: String(i) }))); g.slice(1).forEach((p, i) => expect(p.from).toBe(g[i]!.to)) })
  it('comes back from a backup, without broken parts', async () => {
    await act.setBlocks(day); await act.setSetup(['Headphones', ' Headphones ', 'Water']); await act.setLook({ weekends: true }); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file)
    expect((await load()).prefs).toMatchObject({ blocks: day, setup: ['Headphones', 'Water'], weekends: true }); expect(validBlocksOfDay([{ id: 'x', name: 'Bad', start: '29:00', min: 5 }, null, 7])).toEqual([])
  })
})
