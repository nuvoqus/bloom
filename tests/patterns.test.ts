import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { blankDay } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { bestPart, noticed, patterns } from '../src/core/shape.ts'

const NOW = new Date(2026, 5, 20, 12, 0).getTime(), DAY = 86_400_000, today = ymd(NOW)
beforeEach(async () => { await db.delete(); await db.open(); await init() })
const finished = async (n: number, hour: number, days = 10) => { const [t] = await act.capture('x', {}, NOW - 60 * DAY); for (let i = 0; i < n; i++) { const d = new Date(NOW - ((i % days) + 1) * DAY); d.setHours(hour, i, 0, 0); await db.tasks.put({ ...t!, id: `${hour}-${i}`, status: 'done', completedAt: d.getTime(), updatedAt: d.getTime() }) } }
const offer = async (id: string) => patterns(await load(), NOW).find((o) => o.id === id)

describe('the part of the day', () => {
  it('needs twelve things, a week of days and a clear majority', async () => {
    await finished(11, 9); expect(bestPart(await load(), NOW)).toBeNull(); await finished(12, 9); expect(bestPart(await load(), NOW)).toMatchObject({ id: 'morning', n: 12, of: 12 }); await finished(12, 20); expect(bestPart(await load(), NOW)).toBeNull()
  })
  it('one busy weekend is not a pattern', async () => { await finished(20, 9, 2); expect(bestPart(await load(), NOW)).toBeNull() })
  it('one in the morning is night, not morning', async () => { await finished(12, 1); expect(bestPart(await load(), NOW)!.id).toBe('night') })
  it('a yes writes one line, never over their own, and taking it back leaves changed words alone', async () => {
    await finished(12, 9); const o = (await offer('rhythm'))!; expect(o.reason).toBe('You finished 12 of your last 12 things in the morning.'); await act.answerOffer(o, true); const body = async () => (await load()).items[0]?.body
    expect(await body()).toBe('I finish most things in the morning.'); expect(await offer('rhythm')).toBeUndefined(); await act.takeBack('rhythm'); expect(await body()).toBeUndefined()
    await act.answerOffer(o, true); await act.saveManual('best', 'x', 'Mornings, after tea'); await act.takeBack('rhythm'); expect(await body()).toBe('Mornings, after tea'); await act.answerOffer(o, true); expect(await body()).toBe('Mornings, after tea')
  })
})
it('skipping the weather on most days is an answer too', async () => {
  for (let i = 1; i <= 10; i++) await db.days.put({ ...blankDay(addDays(today, -i)), skipped: i > 2, energy: i > 2 ? null : 'mid' }); const o = (await offer('ask'))!; expect(o.reason).toContain('8 of the last 10'); await act.answerOffer(o, true); expect((await load()).prefs.askFirst).toBe(false); expect(await offer('ask')).toBeUndefined(); await act.takeBack('ask'); expect((await load()).prefs.askFirst).toBe(true)
  await db.days.put({ ...blankDay(addDays(today, -3)), energy: 'low' }); expect(await offer('ask')).toBeUndefined()
})
it('habits used often are offered a place on Today, once', async () => {
  const h = (await act.newItem('habit', { title: 'Water' }))!; for (let i = 0; i < 6; i++) await act.tick(h.id, addDays(today, -i)); const o = (await offer('pin-garden'))!; await act.answerOffer(o, true); expect((await load()).prefs.pins).toContain('garden'); expect(await offer('pin-garden')).toBeUndefined(); await act.takeBack('pin-garden'); expect((await load()).prefs.pins).not.toContain('garden')
})
it('says nothing without enough to go on', async () => { await finished(5, 9); expect(noticed(await load(), NOW)).toEqual([]); await finished(12, 9); expect(noticed(await load(), NOW)).toEqual(['You finished 12 of your last 12 things in the morning.']) })
it('a space keeps the person’s name when it is tucked by an offer, brought back, or the layout is reset', async () => {
  await act.renameSpace('home', 'Our flat'); await act.answerOffer({ id: 'tuck-home', value: 'tucked', title: 'x', reason: 'x', yes: 'x' }, true); await act.takeBack('tuck-home'); await act.resetShape(); expect((await db.modules.get('home'))?.name).toBe('Our flat')
})
