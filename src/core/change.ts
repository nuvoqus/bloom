// Every write goes through change(). It runs in one transaction and remembers each row as it was, so one tap can put it back.
import type { Table } from 'dexie'
import { db } from './db.ts'
import type { Grew } from './wheel.ts'
import type { Card, Draft, FileRow, Item, Tick, Account, Bill, Entry, Pot, Wish, Assessment, AudioRow, Basic, CheckIn, Dose, LabResult, Med, Question, Course, Day, EventRow, HistoryRow, ModuleRow, OfferRow, Prefs, Session, Task, VoiceRow } from './types.ts'

interface Rows { tasks: Task; days: Day; sessions: Session; modules: ModuleRow; offers: OfferRow; basics: Basic; prefs: Prefs; history: HistoryRow; courses: Course; assessments: Assessment; events: EventRow; voice: VoiceRow; audio: AudioRow; checkins: CheckIn; meds: Med; doses: Dose; results: LabResult; questions: Question; accounts: Account; entries: Entry; bills: Bill; pots: Pot; wishes: Wish; items: Item; cards: Card; ticks: Tick; drafts: Draft; files: FileRow; blobs: AudioRow }
type TableName = keyof Rows
export interface Writer { put<N extends TableName>(table: N, row: Rows[N]): Promise<void>; remove(table: TableName, id: string): Promise<void> }
export interface Notice { id: number; text: string; undo: (() => Promise<void>) | null; at?: number; /** The part of life this fed. */ grew?: Grew }

let notice: Notice | null = null, n = 0
const listeners = new Set<() => void>()
export const getNotice = () => notice
export const onNotice = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const show = (next: Notice | null) => { notice = next && { ...next, at: Date.now() }; listeners.forEach((f) => f()) }
export const clearNotice = (id?: number) => { if (notice && (id === undefined || notice.id === id)) show(null) }
/** Going to another screen takes an old note away, so it never follows the person around. One that was just shown stays. */
export const leaveNotice = () => { if (notice && Date.now() - (notice.at ?? 0) > 1500) show(null) }
/** Adds the part of life it fed to a note that is showing. */
export const showGrew = (grew: Grew) => { if (notice?.undo) show({ ...notice, grew }) }
export const say = (text: string) => show({ id: ++n, text, undo: null })

const table = (name: TableName) => db[name] as unknown as Table<{ id: string }, string>

/** label = what the toast says. null = no toast, for small things that are easy to reverse where they are. */
export async function change<T>(label: string | null | ((result: T) => string | null), fn: (w: Writer) => Promise<T>): Promise<T> {
  const before = new Map<string, { name: TableName; id: string; row: { id: string } | undefined }>()
  const remember = (name: TableName, id: string) => { const k = `${name}/${id}`; return before.has(k) ? null : table(name).get(id).then((row) => { before.set(k, { name, id, row }) }) }
  // An async function on purpose: Dexie then waits for it properly. A plain one that returns a promise can report "committed too early" after the work is already saved.
  const result = await db.transaction('rw', db.tables, async () => await fn({
    put: (name, row) => { const first = remember(name, row.id); return (first ? first.then(() => table(name).put(row)) : table(name).put(row)).then(() => {}) as unknown as Promise<void> },
    remove: (name, id) => { const first = remember(name, id); return (first ? first.then(() => table(name).delete(id)) : table(name).delete(id)) as unknown as Promise<void> },
  }))
  // Any newer change retires the old Undo, so an undo can never overwrite something done since.
  const text = typeof label === 'function' ? label(result) : label
  if (text === null || before.size === 0) { show(null); return result }
  show({ id: ++n, text, undo: async () => {
    show(null)
    await db.transaction('rw', db.tables, async () => { for (const b of before.values()) { if (b.row) await table(b.name).put(b.row); else await table(b.name).delete(b.id) } })
  } })
  return result
}
