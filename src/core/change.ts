// Every write goes through change(). It runs in one transaction and remembers each row as it was, so one tap can put it back.
import type { Table } from 'dexie'
import { db } from './db.ts'
import type { Account, Bill, Entry, Pot, Wish, Assessment, AudioRow, Basic, CheckIn, Dose, LabResult, Med, Question, Course, Day, EventRow, HistoryRow, ModuleRow, OfferRow, Prefs, Session, Task, VoiceRow } from './types.ts'

interface Rows { tasks: Task; days: Day; sessions: Session; modules: ModuleRow; offers: OfferRow; basics: Basic; prefs: Prefs; history: HistoryRow; courses: Course; assessments: Assessment; events: EventRow; voice: VoiceRow; audio: AudioRow; checkins: CheckIn; meds: Med; doses: Dose; results: LabResult; questions: Question; accounts: Account; entries: Entry; bills: Bill; pots: Pot; wishes: Wish }
type TableName = keyof Rows
export interface Writer { put<N extends TableName>(table: N, row: Rows[N]): Promise<void>; remove(table: TableName, id: string): Promise<void> }
export interface Notice { id: number; text: string; undo: (() => Promise<void>) | null }

let notice: Notice | null = null, n = 0
const listeners = new Set<() => void>()
export const getNotice = () => notice
export const onNotice = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const show = (next: Notice | null) => { notice = next; listeners.forEach((f) => f()) }
export const clearNotice = (id?: number) => { if (notice && (id === undefined || notice.id === id)) show(null) }
export const say = (text: string) => show({ id: ++n, text, undo: null })

const table = (name: TableName) => db[name] as unknown as Table<{ id: string }, string>

/** label = what the toast says. null = no toast, for small things that are easy to reverse where they are. */
export async function change<T>(label: string | null | ((result: T) => string), fn: (w: Writer) => Promise<T>): Promise<T> {
  const before = new Map<string, { name: TableName; id: string; row: { id: string } | undefined }>()
  const remember = async (name: TableName, id: string) => { const k = `${name}/${id}`; if (!before.has(k)) before.set(k, { name, id, row: await table(name).get(id) }) }
  const result = await db.transaction('rw', db.tables, () => fn({
    put: async (name, row) => { await remember(name, row.id); await table(name).put(row) },
    remove: async (name, id) => { await remember(name, id); await table(name).delete(id) },
  }))
  // Any newer change retires the old Undo, so an undo can never overwrite something done since.
  if (label === null || before.size === 0) { show(null); return result }
  show({ id: ++n, text: typeof label === 'function' ? label(result) : label, undo: async () => {
    show(null)
    await db.transaction('rw', db.tables, async () => { for (const b of before.values()) { if (b.row) await table(b.name).put(b.row); else await table(b.name).delete(b.id) } })
  } })
  return result
}
