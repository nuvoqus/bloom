import Dexie, { type EntityTable } from 'dexie'
import type { Card, Draft, FileRow, Item, Tick, Account, Bill, Entry, Pot, Wish, Assessment, AudioRow, Basic, CheckIn, Dose, LabResult, Med, Question, Course, Day, EventRow, HistoryRow, ModuleRow, OfferRow, Prefs, Session, Snapshot, Task, VoiceRow } from './types.ts'
import { kindById } from './kinds.ts'
import { ymd } from './dates.ts'
import { freshMoney } from './money.ts'
import { FIRST_SYMPTOMS } from './health.ts'
import { blankDay } from './day.ts'
import { freshStill } from './still.ts'

export class BloomDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>
  days!: EntityTable<Day, 'id'>
  sessions!: EntityTable<Session, 'id'>
  modules!: EntityTable<ModuleRow, 'id'>
  offers!: EntityTable<OfferRow, 'id'>
  basics!: EntityTable<Basic, 'id'>
  prefs!: EntityTable<Prefs, 'id'>
  history!: EntityTable<HistoryRow, 'id'>
  courses!: EntityTable<Course, 'id'>
  assessments!: EntityTable<Assessment, 'id'>
  events!: EntityTable<EventRow, 'id'>
  voice!: EntityTable<VoiceRow, 'id'>
  audio!: EntityTable<AudioRow, 'id'>
  items!: EntityTable<Item, 'id'>
  cards!: EntityTable<Card, 'id'>
  ticks!: EntityTable<Tick, 'id'>
  drafts!: EntityTable<Draft, 'id'>
  files!: EntityTable<FileRow, 'id'>
  blobs!: EntityTable<AudioRow, 'id'>
  accounts!: EntityTable<Account, 'id'>
  entries!: EntityTable<Entry, 'id'>
  bills!: EntityTable<Bill, 'id'>
  pots!: EntityTable<Pot, 'id'>
  wishes!: EntityTable<Wish, 'id'>
  checkins!: EntityTable<CheckIn, 'id'>
  meds!: EntityTable<Med, 'id'>
  doses!: EntityTable<Dose, 'id'>
  results!: EntityTable<LabResult, 'id'>
  questions!: EntityTable<Question, 'id'>
  constructor(name = 'bloom') {
    super(name)
    this.version(1).stores({
      tasks: 'id, status, anchorDate, areaId', days: 'id', sessions: 'id, outcome, taskId',
      modules: 'id', offers: 'id', basics: 'id', prefs: 'id', history: 'id, at',
    })
    // Version 2 adds the study space and the calendar. Tasks gain four fields; nothing is removed.
    this.version(2).stores({ tasks: 'id, status, anchorDate, areaId, assessmentId', courses: 'id', assessments: 'id', events: 'id' })
      .upgrade((tx) => tx.table('tasks').toCollection().modify((t: Task) => { t.assessmentId ??= null; t.aim ??= null; t.leftOff ??= ''; t.leftAt ??= null }))
    // Version 3 adds voice notes. The sound is kept apart from the list.
    this.version(3).stores({ voice: 'id', audio: 'id' })
      // The owner asked for pastels. Only the look nobody had chosen by hand moves over; any other choice stays.
      .upgrade((tx) => tx.table('prefs').toCollection().modify((p: Prefs) => { if (p.theme === 'lilac' && p.mode === 'auto') { p.theme = 'cream'; p.mode = 'light' } }))
    // Version 4 adds the health journal.
    this.version(4).stores({ checkins: 'id', meds: 'id', doses: 'id, date', results: 'id', questions: 'id' })
    // Version 5 adds money.
    this.version(5).stores({ accounts: 'id', entries: 'id, accountId, date, pairId', bills: 'id', pots: 'id', wishes: 'id' })
    // Version 6 adds the life spaces, and lets a task belong to an item, repeat, sleep, wait and matter.
    this.version(6).stores({ tasks: 'id, status, anchorDate, areaId, assessmentId, itemId', items: 'id, kind', cards: 'id, due', ticks: 'id, itemId', drafts: 'id, itemId', files: 'id, itemId', blobs: 'id' })
      .upgrade((tx) => tx.table('tasks').toCollection().modify((t: Task) => { t.itemId ??= null; t.repeat ??= null; t.wakes ??= null; t.after ??= null; t.star ??= false }))
  }
}
export const db = new BloomDB()

export const freshPrefs = (today = ymd()): Prefs => ({ id: 'prefs', welcomed: false, startedOn: today, lastOpenOn: today, timerMin: 5, timerByHand: false, still: freshStill(), nowTaskId: null, rest: null, pins: [], lockedLayout: null, anchorView: 'auto', studyView: 'auto', calendarView: 'week', offers: 'normal', theme: 'cream', mode: 'light', calm: false, letters: 'airy', size: 'normal', music: [], health: { symptoms: [...FIRST_SYMPTOMS], track: ['daily', 'sleep', 'bleeding', 'symptoms'], lighter: false, hushed: [] }, money: freshMoney(), backupOn: null })
export const firstBasics: Basic[] = ['Eat something', 'Drink some water', 'Rest for ten minutes'].map((text, order) => ({ id: `basic-${order}`, text, order }))

/** Runs once per launch. Safe to repeat. Returns whole days since Bloom was last open. */
export async function init(today = ymd()): Promise<string> {
  return db.transaction('rw', db.prefs, db.basics, async () => {
    const had = await db.prefs.get('prefs')
    if (!had) { await db.prefs.put(freshPrefs(today)); await db.basics.bulkPut(firstBasics); return today }
    if (had.lastOpenOn !== today) await db.prefs.put({ ...had, lastOpenOn: today })
    return had.lastOpenOn
  })
}

export async function load(): Promise<Snapshot> {
  return db.transaction('r', db.tables, async () => ({
    tasks: await db.tasks.toArray(), days: (await db.days.toArray()).map((d) => ({ ...blankDay(d.id), ...d })), sessions: await db.sessions.toArray(), modules: await db.modules.toArray(),
    offers: await db.offers.toArray(), basics: (await db.basics.toArray()).sort((a, b) => a.order - b.order), prefs: { ...freshPrefs(), ...(await db.prefs.get('prefs')) },
    courses: await db.courses.toArray(), assessments: await db.assessments.toArray(), events: await db.events.toArray(), voice: (await db.voice.toArray()).sort((a, b) => b.at - a.at),
    checkins: await db.checkins.toArray(), meds: await db.meds.toArray(), doses: await db.doses.toArray(), results: await db.results.toArray(), questions: await db.questions.toArray(),
    accounts: await db.accounts.toArray(), entries: await db.entries.toArray(), bills: await db.bills.toArray(), pots: await db.pots.toArray(), wishes: await db.wishes.toArray(),
    items: (await db.items.toArray()).filter((i) => kindById(i.kind)), cards: await db.cards.toArray(), ticks: await db.ticks.toArray(), drafts: await db.drafts.toArray(), files: await db.files.toArray(),
    history: await db.history.orderBy('at').reverse().limit(30).toArray(),
  }))
}
