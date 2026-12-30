import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { deleteAll, exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { blankCheckIn, bleeds, cycles, dosesOn, mentions, reminderFile, summary } from '../src/core/health.ts'
import { lockedFile, seal, unseal } from '../src/core/seal.ts'
import { SupportNeeded } from '../src/safety/index.ts'
import type { Bleeding, CheckIn } from '../src/core/types.ts'

const today = ymd(), D = '2027-01-01'
const bleed = (from: string, kinds: (Bleeding | null)[]): CheckIn[] => kinds.map((bleeding, i) => ({ ...blankCheckIn(addDays(from, i)), bleeding }))
beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init() })

describe('check-ins', () => {
  it('are optional, field by field, and an emptied day disappears', async () => {
    await act.checkIn(today, { energy: 1 }); await act.checkIn(today, { sleep: 6.5 }); expect((await load()).checkins[0]).toMatchObject({ id: today, energy: 1, mood: null, sleep: 6.5 })
    await act.checkIn(today, { energy: null }); await act.checkIn(today, { sleep: null }); expect(await db.checkins.count()).toBe(0)
  })
  it('notes go through the crisis check', async () => { await expect(act.checkIn(today, { note: 'I want to end my life' })).rejects.toBeInstanceOf(SupportNeeded); expect(await db.checkins.count()).toBe(0) })
  it('never change the day by themselves', async () => { await act.setHealth({ lighter: true }); await act.checkIn(today, { energy: 1 }); expect(await db.days.count()).toBe(0) })
})

describe('bleeding is counted, never predicted', () => {
  it('joins days, allows one unrecorded day, and stops at a day marked none', () => {
    expect(bleeds(bleed(D, ['light', 'heavy', null, 'light']))).toEqual([{ start: D, end: '2027-01-04', days: 4, heavy: 1 }])
    expect(bleeds(bleed(D, ['light', 'none', 'light']))).toHaveLength(2); expect(bleeds(bleed(D, ['spotting', 'spotting']))).toEqual([])
  })
  it('counts days between starts', () => expect(cycles(bleeds([...bleed(D, ['light']), ...bleed(addDays(D, 47), ['light']), ...bleed(addDays(D, 70), ['light'])]))).toEqual([47, 23]))
  it('mentions only what guidance names', () => {
    const at = (l: CheckIn[], d: string) => mentions(l, d).map((m) => m.id.split('-')[0])
    expect(at([], D)).toEqual([]); expect(at(bleed(D, Array(7).fill('light')), addDays(D, 8))).toEqual([]); expect(at(bleed(D, Array(8).fill('light')), addDays(D, 9))).toEqual(['long'])
    expect(at(bleed(D, ['light']), addDays(D, 90))).toEqual([]); expect(at(bleed(D, ['light']), addDays(D, 91))).toEqual(['gap'])
    expect(at([0, 40, 82].flatMap((n) => bleed(addDays(D, n), ['light'])), addDays(D, 90))).toEqual(['odd'])
    expect(at([0, 28].flatMap((n) => bleed(addDays(D, n), ['heavy', 'heavy'])), addDays(D, 40))).toEqual(['heavy'])
  })
})

describe('medicines', () => {
  const med = { name: 'Metformin; "slow"', dose: '500 mg', times: ['20:00', '08:00'], startedOn: '2026-12-01', stoppedOn: null, note: '' }
  it('shows each dose until ticked, and only while it is taken', async () => {
    await act.saveMed(null, med); const m = (await load()).meds[0]!; expect(dosesOn(await load(), D).map((d) => d.time)).toEqual(['08:00', '20:00'])
    await act.tickDose(m.id, D, '08:00'); expect(dosesOn(await load(), D).map((d) => d.taken)).toEqual([true, false]); await act.tickDose(m.id, D, '08:00'); expect(await db.doses.count()).toBe(0)
    await act.saveMed(m.id, { ...med, stoppedOn: '2026-12-31' }); expect(dosesOn(await load(), D)).toEqual([]); expect((await load()).meds).toHaveLength(1)
  })
  it('makes a calendar alarm that hides the name unless asked', async () => {
    await act.saveMed(null, med); const m = (await load()).meds[0]!, f = reminderFile(m, false, D); expect(f).not.toContain('Metformin'); expect(f.match(/BEGIN:VALARM/g)).toHaveLength(2); expect(f).toContain('DTSTART:20270101T080000\r\n'); expect(f).toContain('RRULE:FREQ=DAILY')
    expect(reminderFile(m, true, D)).toContain('Metformin\\; "slow"\\, 500 mg'); expect(f.split('\r\n').every((l) => l.length <= 75)).toBe(true)
  })
})

describe('summary', () => {
  it('holds only the chosen parts and days, and says what is missing', async () => {
    await act.checkIn('2027-01-02', { bleeding: 'heavy', sleep: 5, symptoms: { Acne: 2 }, note: 'private words' }); await act.checkIn('2026-11-01', { symptoms: { Headache: 3 } }); await act.saveQuestion(null, { text: 'What about sleep?' })
    const t = summary(await load(), D, '2027-01-31', ['bleeding', 'symptoms', 'questions']); expect(t).toContain('1 of 31 days'); expect(t).toContain('Acne: 1 day, at most some'); expect(t).toContain('What about sleep?'); expect(t).toContain('1 heavy'); expect(t).not.toMatch(/private words|Headache|SLEEP/)
  })
})

describe('backup', () => {
  it('brings the journal back, and drops broken rows', async () => {
    await act.checkIn(today, { mood: 3, symptoms: { Acne: 1 } }); await act.saveMed(null, { name: 'Iron', dose: '', times: ['09:00'], startedOn: today, stoppedOn: null, note: '' }); await act.saveResult(null, { date: today, name: 'Ferritin', value: '20', unit: 'µg/L', range: '', source: '' })
    const f = JSON.parse(await exportAll()); f.checkins.push({ id: 'not-a-day', mood: 1 }, { id: '2026-01-01', energy: 9, symptoms: { x: 99 }, bleeding: '<b>' }); f.meds.push({ id: 'z' }); const before = await load()
    await deleteAll(); await importAll(JSON.stringify(f)); const s = await load(); expect(s.meds).toEqual(before.meds); expect(s.results).toEqual(before.results); expect(s.checkins.find((c) => c.id === today)).toEqual(before.checkins[0]); expect(s.checkins.find((c) => c.id === '2026-01-01')).toMatchObject({ energy: null, symptoms: {}, bleeding: null }); expect(s.checkins).toHaveLength(2)
  })
  it('can be locked with a password', async () => { const text = 'secret ✓ '.repeat(5000), f = await seal(text, 'a good password'); expect(f).not.toContain('secret'); expect(await unseal(lockedFile(f)!, 'a good password')).toBe(text); await expect(unseal(lockedFile(f)!, 'wrong')).rejects.toThrow('did not open'); expect(lockedFile('{"app":"bloom"}')).toBeNull() })
})
