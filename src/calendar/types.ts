// What the three calendars have in common. Each one turns its own format into these shapes, so the rules for what follows what are written once (`plan.ts`).
import type { EventRow } from '../core/types.ts'

export type Brand = 'google' | 'apple' | 'outlook'
export const BRANDS: { id: Brand; name: string; about: string }[] = [
  { id: 'google', name: 'Google Calendar', about: 'Sign in with Google' },
  { id: 'apple', name: 'Apple Calendar', about: 'iCloud, with a password made just for Bloom' },
  { id: 'outlook', name: 'Outlook Calendar', about: 'Sign in with Microsoft' },
]
export const brandName = (b: Brand) => BRANDS.find((x) => x.id === b)!.name

/** The part of an event that both sides keep. */
export type Plain = Pick<EventRow, 'title' | 'note' | 'date' | 'start' | 'end' | 'weekly' | 'until'>
/** One of Bloom's own events, as the other calendar has it now. */
export interface Master { /** Its name over there. */ rid: string; bloomId: string; /** Changes whenever it is changed over there. */ tag: string; changed: number; /** null = it was given a shape Bloom has no field for, such as "every weekday". */ plain: Plain | null }
/** One happening on one day, repeats already spelled out. */
export interface Happening { key: string; /** Set when it is one of Bloom's own. */ bloomId: string | null; /** The day and time it would have had, for one week of a repeat. */ was: { date: string; start: string | null } | null; title: string; note: string; where: string; date: string; start: string | null; end: string | null; /** Its last day, for things longer than one. */ last: string; link: string | null }
export interface Seen { masters: Master[]; happenings: Happening[] }

/** What a calendar can do for Bloom. */
export interface Remote {
  read(from: string, to: string): Promise<Seen>
  /** One of Bloom's own by its name over there. null = it is gone. */
  look(rid: string, bloomId: string): Promise<Master | null>
  put(e: EventRow, rid: string | null): Promise<Master>
  remove(rid: string): Promise<void>
}
export type Trouble = 'link' | 'offline' | 'busy' | 'down' | 'password' | 'off'
const says: Record<Trouble, string> = {
  link: 'This calendar needs linking again.', offline: 'No connection just now. Bloom will try again by itself.', busy: 'The calendar is busy. Bloom will try again by itself.', down: 'The calendar had a problem on its side. Bloom will try again by itself.',
  password: 'Apple did not accept that email and password. Use a password made for Bloom, not your usual one.', off: 'This calendar is not set up on this copy of Bloom yet.',
}
export class CalendarError extends Error { constructor(readonly code: Trouble) { super(says[code]) } }
export const troubleOf = (status: number): Trouble => (status === 401 ? 'link' : status === 429 || status === 403 ? 'busy' : 'down')

/** What this device remembers about the link. Kept outside the database and backups, with the other linked accounts. */
export interface CalendarLink {
  /** Made new for each link, so work begun under an old link can never write into a new one. */
  id: string; brand: Brand
  access?: string; refresh?: string; until?: number
  apple?: { user: string; password: string; home: string; into: string; calendars: string[] }
  /** Bloom's events that both sides agree on: its name there, its mark there, and when it was last changed here. */
  known: Record<string, { rid: string; tag: string; at: number }>
  /** Removed here, still to be removed there. */
  gone: string[]
  others: boolean; syncedAt: number | null; trouble: Trouble | null
}
