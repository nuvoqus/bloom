import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, DAY, ymd } from '../src/core/dates.ts'
import { anchorsOn, blankDay, deckOf } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { coming } from '../src/core/study.ts'

const NOW = new Date(2027, 2, 10, 20).getTime(), MORNING = NOW + 12 * 3_600_000, today = ymd(NOW), next = addDays(today, 1)
const add = async (title: string, p = {}) => (await act.capture(title, p, NOW))[0]!
const deck = async (d = next) => deckOf(await db.tasks.toArray(), { ...blankDay(d), ...(await db.days.get(d)) }).map((t) => t.title)
const kept = async () => { const waiting = await deck(); return anchorsOn(await db.tasks.toArray(), next).map((t) => t.title).filter((t) => !waiting.includes(t)) }
beforeEach(async () => { await db.delete(); await db.open(); await init(today) })

describe('the evening plan and the morning cards', () => {
  it('holds five, in the order picked, and says no to a sixth', async () => {
    const t = []; for (const x of 'abcdef') t.push(await add(x))
    for (const x of t.slice(0, 5)) expect(await act.planTask(x.id, next, NOW)).toBe(true)
    expect(await act.planTask(t[5]!.id, next, NOW)).toBe(false); expect(await deck()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(anchorsOn(await db.tasks.toArray(), next).map((x) => x.title)).toEqual(['a', 'b'])
    await act.unplanTask(t[0]!.id, next, NOW); expect(await deck()).toEqual(['b', 'c', 'd', 'e']); expect((await db.tasks.get(t[0]!.id))!.anchorDate).toBeNull()
  })
  it('right keeps up to the day’s number, whatever order they were in; the rest can wait', async () => {
    const t = []; for (const x of 'abcd') { const y = await add(x); t.push(y); await act.planTask(y.id, next, NOW) }
    await act.passCards([t[0]!.id], MORNING); await act.keepCard(t[2]!.id, MORNING); await act.keepCard(t[3]!.id, MORNING)
    expect(await kept()).toEqual(['c', 'd']); expect(await deck()).toEqual(['b'])
    await expect(act.keepCard(t[1]!.id, MORNING)).rejects.toThrow('Today holds 2'); expect(await deck()).toEqual(['b'])
    expect(anchorsOn(await db.tasks.toArray(), next)).toHaveLength(2)
    await act.passCards([t[1]!.id], MORNING); expect(await deck()).toEqual([]); expect(await db.tasks.where('status').equals('open').count()).toBe(4)
  })
  it('undo brings the card back, exactly as it was', async () => {
    const a = await add('a'); await act.planTask(a.id, next, NOW); const before = [await db.tasks.toArray(), await db.days.toArray()]
    for (const fn of [() => act.passCards([a.id], MORNING), () => act.keepCard(a.id, MORNING)]) { await fn(); expect(await deck()).toEqual([]); await getNotice()!.undo!(); expect([await db.tasks.toArray(), await db.days.toArray()]).toEqual(before) }
  })
  it('something due stays in Coming up after a swipe left', async () => { const a = await add('Pay rent', { due: next }); await act.planTask(a.id, next, NOW); await act.passCards([a.id], MORNING); expect(coming(await load(), next).map((i) => i.title)).toContain('Pay rent') })
  it('Survival mode deals no cards, and finished or let-go tasks leave the deck', async () => {
    const a = await add('a'), b = await add('b'), c = await add('c'); for (const x of [a, b, c]) await act.planTask(x.id, next, NOW)
    await act.complete(a.id, MORNING); await act.drop(b.id, MORNING); expect(await deck()).toEqual(['c']); await act.setSurvival(true, next); expect(await deck()).toEqual([])
  })
  it('moving to tomorrow in Reset makes a card; an unanswered plan loses nothing', async () => {
    const a = await add('a', { anchorDate: today }); await act.toTomorrow(a.id, NOW); expect(await deck()).toEqual(['a'])
    expect(await deck(addDays(next, 1))).toEqual([]); expect((await db.tasks.get(a.id))!.status).toBe('open')
    await act.letWait(a.id, MORNING); expect(await deck()).toEqual([])
  })
  it('days saved before this version still open', async () => { const { plan: _p, dealt: _d, ...old } = blankDay(today); await db.days.put(old as never); expect((await load()).days[0]).toMatchObject({ plan: [], dealt: [] }); await act.planTask((await add('a')).id, today, NOW + DAY * 0); expect(await exportAll()).toContain('"plan"') })
})
