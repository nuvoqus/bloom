import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { alarmTimes, byPart, countOf, countOn, doneOn, faceOf, guess, onlyFace, ROUTINES, sumOf, timeFor, unitFor } from '../src/core/habits.ts'
import { alarmFile } from '../src/core/health.ts'
import { readIcs } from '../src/calendar/ics.ts'

const at = (h: number, m = 0) => new Date(2027, 0, 5, h, m).getTime(), MIN = 60_000, day = ymd(at(9))
const water = { title: 'Drink water', fields: { unit: 'glasses', goal: '8', remind: '90' } }
const first = async () => (await load()).items.find((i) => i.kind === 'habit')!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

describe('pictures', () => {
  it('fit the name, with a seedling for anything unknown', () => {
    expect(['Drink water', 'Water the plants', 'Read a book', 'Make my bed', 'Go to bed', 'Get dressed', 'Brush my teeth', 'Tidy my room', 'Zzyx'].map((t) => guess(t).emoji)).toEqual(['💧', '🪴', '📖', '🛏️', '🌙', '👗', '🪥', '🧹', '🌱'])
    for (const r of Object.values(ROUTINES)) for (const x of r) expect(guess(x.title).emoji, x.title).not.toBe('🌱')
  })
  it('the person’s own comes first, and only a picture is taken', () => { expect(faceOf({ title: 'Drink water', fields: { emoji: '🫖' } })).toBe('🫖'); expect(onlyFace('ab🫖c')).toBe('🫖'); expect(onlyFace('👩🏾‍🦱')).toBe('👩🏾‍🦱'); expect(onlyFace('abc 12')).toBe('') })
  it('says one glass, one page', () => expect([['glasses', 1], ['glasses', 2], ['pages', 1], ['minutes', 1], ['press', 1]].map(([u, n]) => unitFor(u as string, n as number))).toEqual(['glass', 'glasses', 'page', 'minute', 'press']))
})
describe('counting', () => {
  it('adds up, takes back, is done at the goal, and the first habit goes on Today', async () => {
    await act.plantHabits([water], at(7)); const h = await first(); expect((await load()).prefs.pins).toContain('garden'); for (let n = 0; n < 7; n++) await act.addCount(h.id, 1, day, at(9, n)); await act.addCount(h.id, -1, day, at(10)); let s = await load()
    expect(countOn(s.ticks, h.id, day)).toBe(6); expect(doneOn(h, s.ticks, day)).toBe(false); await act.addCount(h.id, 2, day, at(11)); s = await load(); expect(doneOn(h, s.ticks, day)).toBe(true); await act.setCount(h.id, 0, day); expect((await load()).ticks).toHaveLength(0)
  })
  it('pages without a goal add up over days, survive a backup, and old ticks count as one', async () => {
    await act.plantHabits([{ title: 'Read', fields: { unit: 'pages' } }]); const h = await first(); await act.addCount(h.id, 12, '2026-12-01'); await act.addCount(h.id, 5, '2026-12-02'); await act.tick(h.id, '2026-12-03'); const file = await exportAll()
    await db.delete(); await db.open(); await init(); await importAll(file); const s = await load(); expect(sumOf(s.ticks, h.id)).toBe(18); expect(countOf(s.items.find((i) => i.id === h.id)!)).toEqual({ unit: 'pages', goal: null, remind: null }); expect(doneOn(h, s.ticks, '2026-12-02')).toBe(true)
  })
  it('a second routine does not change what the person chose for Today', async () => { await act.plantHabits([water]); await act.togglePin('garden'); await act.plantHabits(ROUTINES.morning.map((x) => ({ title: x.title, fields: { part: 'morning' } }))); const s = await load(); expect(s.prefs.pins).not.toContain('garden'); expect(byPart(s.items, 8)[0]!.id).toBe('morning'); expect(byPart(s.items, 14)[0]!.id).toBe('') })
})
describe('the reminder', () => {
  it('comes after the chosen time, waits when asked, and stops at the goal and at night', async () => {
    await act.plantHabits([water], at(7) - 86_400_000); const h = await first(); let s = await load(); expect(timeFor(s, at(9, 29))).toBeNull(); expect(timeFor(s, at(9, 30))).toMatchObject({ n: 0, last: null, at: at(9, 30) })
    await act.addCount(h.id, 1, day, at(10)); s = await load(); expect(timeFor(s, at(11, 29))).toBeNull(); expect(timeFor(s, at(11, 30))).toMatchObject({ n: 1 }); expect(timeFor(s, at(11, 30), { [h.id]: at(12) })).toBeNull(); expect(timeFor(s, at(21))).toBeNull(); expect(timeFor(s, at(7))).toBeNull()
    await act.setCount(h.id, 8, day, at(12)); expect(timeFor(await load(), at(20))).toBeNull()
  })
  it('a habit planted in the afternoon does not ask at once', async () => { await act.plantHabits([water], at(15)); const s = await load(); expect(timeFor(s, at(15) + MIN)).toBeNull(); expect(timeFor(s, at(16, 31))).not.toBeNull() })
  it('makes alarms for the phone, which do not come back into Bloom as plans', () => {
    expect(alarmTimes(90)).toEqual(['09:00', '10:30', '12:00', '13:30', '15:00', '16:30', '18:00', '19:30']); expect(alarmTimes(60)).toHaveLength(12); const f = alarmFile('habit-x', '💧 Drink water', alarmTimes(90), day)
    expect(f.match(/BEGIN:VALARM/g)).toHaveLength(8); expect(f).toContain('SUMMARY:💧 Drink water'); const one = alarmFile('habit-x', 'Water', ['09:00'], day); expect(readIcs(one, day, day)!.happenings).toEqual([]); expect(readIcs(one.replace('@bloom', '@else'), day, day)!.happenings).toHaveLength(1)
  })
})
