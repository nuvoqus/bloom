// "Still there?": when to ask, and what counts while nobody answers. Pure.
// Rules from the research and the owner: ask once (a pause or a break may ring a second time), never nag, wait longer after each yes, and never count time nobody confirmed.
import { DAY } from './dates.ts'
import { leftOf } from './day.ts'
import type { RestNow, Session, StillPrefs } from './types.ts'

const MIN = 60_000
/** After this long without an answer the question is about coming back, and the time since it was asked waits for the person's word. */
export const AWAY = 3 * MIN
export const EVERY = [0, 15, 25, 45] as const
export const BACK = [0, 5, 10, 20, 30] as const
export const freshStill = (): StillPrefs => ({ on: true, every: 25, sound: true, nightQuiet: false })
export interface Ask { /** The moment the question became due. Also its name: one question is asked once. */ at: number; end: boolean; away: boolean }

/** The next gap grows by half after every "still on it", up to an hour, so a good stretch is interrupted less and less. */
export const gapOf = (every: number, yes: number) => Math.min(Math.max(60, every), every * 1.5 ** yes) * MIN

export function askOf(s: Session | undefined, p: StillPrefs, now: number): Ask | null {
  if (!s || !p.on || s.leftMs !== null) return null
  const mid = p.every ? (s.seenAt ?? s.startedAt) + gapOf(p.every, s.yes ?? 0) : Infinity
  if (s.open) return now >= mid ? { at: mid, end: false, away: now - mid > AWAY } : null
  // Close to the end, the end itself is the better moment.
  const at = mid < s.endsAt - 3 * MIN ? mid : s.endsAt
  return now >= at ? { at, end: at === s.endsAt, away: now - at > AWAY } : null
}
export interface Nudge { kind: 'pause' | 'rest'; /** When it became due, which is also its name. */ at: number; /** When the pause began, or the break ended. A break without a clock counts from its start. */ since: number }
/** A break without a clock is asked about after half an hour. One nobody came back from is forgotten after three, unless a clock waits behind it. */
export const LONG_REST = 30 * MIN, LOST = 180 * MIN
/** Gone longer than they meant: a pause that stretched, or a break that is over. */
export function nudgeOf(s: Session | undefined, rest: RestNow | null, p: StillPrefs, now: number): Nudge | null {
  const back = p.back ?? 10; if (!p.on || !back) return null
  if (rest) { const at = rest.until ?? rest.from + LONG_REST; return now >= at && (s || now - at < LOST) ? { kind: 'rest', at, since: rest.until ?? rest.from } : null }
  if (!s || s.leftMs === null || !s.pausedAt) return null
  const at = s.nudgeAt ?? s.pausedAt + back * MIN; return now >= at ? { kind: 'pause', at, since: s.pausedAt } : null
}
/** The person was there all along: the whole time counts, and a finished timer gets another round. */
export function carryOn(s: Session, a: Ask, more: number, now: number): Session {
  const next = { ...s, seenAt: now, yes: (s.yes ?? 0) + 1 }
  return a.end ? { ...next, plannedMin: s.plannedMin + (now - a.at) / MIN + more, endsAt: now + more * MIN } : next
}
/** They drifted and are back: nothing since the question counts, and the timer picks up where it stood. */
export function backAgain(s: Session, a: Ask, more: number, now: number): Session {
  const next = { ...s, seenAt: now, yes: 0 }
  return a.end ? { ...next, plannedMin: s.plannedMin + more, endsAt: now + more * MIN } : { ...next, endsAt: s.endsAt + (now - a.at) }
}
/** Where to stop counting: now if they just answered, the moment of the question if they had been away. */
export const countedTo = (s: Session, a: Ask | null, now: number) => (a?.away ? Math.min(now, a.at) : now)
export const ranMs = (s: Session, now: number) => s.plannedMin * MIN - leftOf(s, now)
/** 22:00 to 7:00. */
export const isNight = (now: number) => { const h = new Date(now).getHours(); return h >= 22 || h < 7 }
export const ago = (ms: number) => { const m = Math.round(ms / MIN); return m < 60 ? `${m} minutes` : ms < DAY ? `${Math.round(m / 60)} ${Math.round(m / 60) === 1 ? 'hour' : 'hours'}` : 'more than a day' }
