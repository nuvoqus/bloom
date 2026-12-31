import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { BLOCKS, compose, dueSoon, fits, INTENTS, toSort, validBlocks } from '../src/core/compose.ts'
import { addDays, DAY, ymd } from '../src/core/dates.ts'
import { blankDay } from '../src/core/day.ts'
import { db, freshPrefs, init, load } from '../src/core/db.ts'
import { patterns, shapeOf } from '../src/core/shape.ts'
import { coming } from '../src/core/study.ts'
import type { Block, Session, Snapshot, Task } from '../src/core/types.ts'

const NOW = new Date(2027, 2, 10, 10).getTime(), today = ymd(NOW)
const task = (p: Partial<Task>): Task => ({ id: Math.random().toString(36), title: 't', step: null, note: '', areaId: null, status: 'open', minutes: 15, due: null, anchorDate: null, anchoredAt: 0, createdAt: NOW - 90 * DAY, updatedAt: NOW - 90 * DAY, completedAt: null, assessmentId: null, aim: null, leftOff: '', leftAt: null, itemId: null, repeat: null, wakes: null, after: null, star: false, ...p })
const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ history: [], tasks: [], days: [], sessions: [], modules: [], offers: [], basics: [], courses: [], assessments: [], events: [], voice: [], checkins: [], meds: [], doses: [], results: [], questions: [], accounts: [], entries: [], bills: [], pots: [], wishes: [], items: [], cards: [], ticks: [], drafts: [], files: [], prefs: { ...freshPrefs(ymd(NOW - 60 * DAY)), welcomed: true }, ...p })
const runs = (n: number, min: number): Session[] => Array.from({ length: n }, (_, i) => ({ id: `${i}`, taskId: 'x', startedAt: NOW - (i + 1) * DAY, plannedMin: 15, endsAt: 0, leftMs: null, outcome: 'stopped', endedAt: 1, ranMin: min }))

describe('no layout can hide a commitment or lose anything', () => {
  const tasks = [task({ id: 'due', due: today }), task({ id: 'late', due: addDays(today, -40) }), task({ id: 'anchor', anchorDate: today })], assessments = [{ id: 'essay', courseId: null, title: 'Essay', kind: 'coursework' as const, due: addDays(today, 6), weight: null, grade: null, brief: '', rubric: [], status: 'open' as const, createdAt: 0, updatedAt: 0, completedAt: null }], events = [{ id: 'class', title: 'Class', date: addDays(today, -7), start: '09:00', end: null, weekly: true, until: null, courseId: null, note: '', createdAt: 0, updatedAt: 0 }]
  const locks: (Block[] | null)[] = [null, [], [{ id: 'capture', variant: 'list' }]]
  it('holds for every intention, weather, mode, pin, view and lock', () => {
    let n = 0
    const s = snap({ tasks, assessments, events, items: [{ id: 'h', kind: 'habit', title: 'Stretch', body: '', date: null, state: 'on', fields: {}, tags: [], links: [], courseId: null, createdAt: 0, updatedAt: 0 }], accounts: [{ id: 'a', name: 'Cash', kind: 'cash', currency: 'RWF', counted: 5, countedOn: today, countedAt: 0, closed: false, createdAt: 0, updatedAt: 0 }], meds: [{ id: 'm', name: 'x', dose: '', times: ['08:00'], startedOn: today, stoppedOn: null, note: '', createdAt: 0, updatedAt: 0 }] }), before = JSON.stringify(s.tasks)
    for (const i of INTENTS) for (const energy of [null, 'low', 'mid', 'high'] as const) for (const survival of [false, true]) for (const pin of [null, ...BLOCKS]) for (const anchorView of ['auto', 'cards', 'single', 'clock'] as const) for (const lockedLayout of locks) for (const budget of [true, false]) for (const attention of [null, 'scattered', 'steady', 'focused'] as const) for (const freeMin of [null, 20]) {
      const day = { ...blankDay(today), energy, survival, intent: i.id, attention, freeMin, freeUntil: freeMin ? NOW + 1 : null }
      const w = compose({ ...s, prefs: { ...s.prefs, pins: pin ? [pin.id] : [], anchorView, lockedLayout } }, day, today, { budget, body: true, money: true, now: NOW }), ids = w.blocks.map((b) => b.id)
      if (ids[0] !== 'due' || ids[1] !== 'meds' || !ids.includes('anchors') || new Set(ids).size !== ids.length || !w.why || (pin?.canPin && !ids.includes(pin.id)) || w.blocks.some((b) => !BLOCKS.find((d) => d.id === b.id)!.variants.includes(b.variant)) || validBlocks(w.blocks).length !== ids.length) throw new Error(JSON.stringify({ i: i.id, energy, survival, pin, anchorView, lockedLayout, ids }))
      n++
    }
    expect(n).toBe(10 * 4 * 2 * 15 * 4 * 3 * 2 * 4 * 2); expect(JSON.stringify(s.tasks)).toBe(before)
    expect(dueSoon(tasks, today).map((t) => t.id)).toEqual(['late', 'due']); expect(coming(s, today).map((i) => i.id)).toEqual(['class', 'essay', 'late', 'due'])
  }, 20_000)
  it('a page with something open on it is always shown', () => { const s = snap({ tasks: [task({ areaId: 'trips' })], modules: [{ id: 'trips', size: 'tucked', changedAt: 0 }] }); expect(shapeOf(s, undefined, NOW).pages.map((p) => p.id)).toContain('trips') })
  it('drops unknown blocks from a saved layout', () => expect(validBlocks([{ id: 'evil', variant: 'x' }, { id: 'anchors', variant: '<script>' }, null, { id: 'anchors' }])).toEqual([{ id: 'anchors', variant: 'cards' }]))
  it('changes with the intention, and says why', () => { const at = (intent: 'start' | 'create') => compose(snap(), { ...blankDay(today), intent }, today, { budget: true, now: NOW }); expect(at('start').blocks).toEqual([{ id: 'anchors', variant: 'single' }]); expect(at('create').blocks[0]!.id).toBe('capture'); expect(at('start').why).toContain('Help me start') })
  it('fits attention and free time, and free time runs out', () => {
    const at = (p: object, now = NOW) => compose(snap(), { ...blankDay(today), ...p }, today, { budget: true, now })
    expect(at({ attention: 'scattered' }).blocks).toEqual([{ id: 'anchors', variant: 'single' }, { id: 'capture', variant: 'list' }]); expect(at({ attention: 'focused' }).blocks).toEqual([{ id: 'anchors', variant: 'cards' }])
    const free = { freeMin: 20, freeUntil: NOW + 20 * 60_000 }; expect(at(free).blocks[0]!.id).toBe('small'); expect(at(free).why).toContain('20 minutes'); expect(at(free, NOW + 21 * 60_000).blocks[0]!.id).toBe('anchors')
    expect(fits([task({ id: 'a', minutes: 20 }), task({ id: 'b', minutes: 30 }), task({ id: 'c', minutes: 5 })], today, 20).map((t) => t.id)).toEqual(['c', 'a'])
  })
  it('sorting asks about each thing once, and never about due things or today', async () => {
    expect(toSort([task({ id: 'old' }), task({ id: 'due', due: today }), task({ id: 'now', anchorDate: today }), task({ id: 'kept', updatedAt: NOW - DAY })], today, NOW).map((t) => t.id)).toEqual(['old'])
  })
  it('a lock beats weather and intention', () => { const lockedLayout: Block[] = [{ id: 'small', variant: 'list' }, { id: 'anchors', variant: 'cards' }]; expect(compose(snap({ prefs: { ...freshPrefs(), lockedLayout } }), { ...blankDay(today), energy: 'low', intent: 'start' }, today, { budget: true, now: NOW }).blocks).toEqual(lockedLayout) })
})

describe('offers', () => {
  it('needs a real pattern', () => { expect(patterns(snap({ sessions: runs(9, 10) }), NOW)).toEqual([]); expect(patterns(snap({ sessions: runs(10, 10) }), NOW)[0]).toMatchObject({ id: 'timer', value: '10', reason: '10 of your last 10 timers ran about that long.' }) })
  it('leaves a length chosen by hand alone', () => expect(patterns(snap({ sessions: runs(12, 10), prefs: { ...freshPrefs(), timerByHand: true } }), NOW)).toEqual([]))
  it('offers to tuck a page only after four quiet weeks', () => { const tasks = Array.from({ length: 5 }, () => task({ areaId: 'me' })); expect(patterns(snap({ tasks }), NOW).map((o) => o.id)).toEqual(['tuck-home']); expect(patterns(snap({ tasks: [...tasks, task({ areaId: 'home', status: 'done', updatedAt: NOW - DAY })] }), NOW)).toEqual([]) })
  it('stays silent on misty days, in survival mode, when locked, when off, and during a timer', () => {
    const s = snap({ sessions: runs(12, 10) }), off = (x: Snapshot, d = blankDay(today)) => shapeOf(x, d, NOW).offer
    expect(off(s)).not.toBeNull(); expect(off(s, { ...blankDay(today), energy: 'low' })).toBeNull(); expect(off(s, { ...blankDay(today), survival: true })).toBeNull()
    expect(off({ ...s, prefs: { ...s.prefs, lockedLayout: [] } })).toBeNull(); expect(off({ ...s, prefs: { ...s.prefs, offers: 'off' } })).toBeNull(); expect(off({ ...s, sessions: [...s.sessions, { ...runs(1, 1)[0]!, id: 'live', outcome: 'live', ranMin: null }] })).toBeNull()
  })
  it('rests after an answer, longer after a no', () => {
    const at = (days: number, yes: boolean, id = 'timer') => shapeOf(snap({ sessions: runs(12, 10), offers: [{ id, yes, value: '10', previous: '5', answeredOn: ymd(NOW - days * DAY) }] }), undefined, NOW).offer
    expect(at(2, true, 'tuck-x')).toBeNull(); expect(at(3, true, 'tuck-x')).not.toBeNull(); expect(at(59, false)).toBeNull(); expect(at(60, false)).not.toBeNull()
  })
})

describe('answers are saved, explained and reversible', () => {
  beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init() })
  const offer = { id: 'timer', value: '10', title: 'Start timers at 10 minutes?', reason: 'Because.', yes: 'Yes' }
  it('a yes changes the timer and can be taken back later', async () => { await act.answerOffer(offer, true); expect((await load()).prefs.timerMin).toBe(10); await act.takeBack('timer'); expect((await load()).prefs.timerMin).toBe(5); expect((await load()).history).toHaveLength(2) })
  it('a no changes nothing', async () => { await act.answerOffer(offer, false); expect((await load()).prefs.timerMin).toBe(5) })
  it('reset clears the shape and keeps every task', async () => { await act.capture('keep me'); await act.togglePin('small'); await act.lockLayout([]); await act.setModule('money', true); await act.resetShape(); const s = await load(); expect(s.prefs).toMatchObject({ pins: [], lockedLayout: null }); expect(s.modules).toEqual([]); expect(s.tasks).toHaveLength(1) })
  it('history never holds task words', async () => { await act.capture('secret words'); await act.setIntent('focus'); await act.togglePin('ideas'); expect(JSON.stringify((await load()).history)).not.toContain('secret') })
})
