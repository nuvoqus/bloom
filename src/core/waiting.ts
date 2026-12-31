// Waiting mode: something booked soon makes the time before it hard to use. Pure: the times come from the calendar and nowhere else.
import { asleep, doable } from './day.ts'
import { fromYmd } from './dates.ts'
import { happensOn } from './study.ts'
import type { EventRow, Snapshot, Task } from './types.ts'

/** How long before a booked thing the waiting card may show, and when changing gear begins. */
export const AHEAD = 3 * 3_600_000, GEAR = 10 * 60_000
const at = (day: string, hm: string) => { const d = fromYmd(day), [h, m] = hm.split(':').map(Number); d.setHours(h!, m!, 0, 0); return d.getTime() }
export interface Waiting { event: EventRow; startsAt: number; leaveAt: number; /** Until it is time to go. Never below zero. */ left: number; /** The last ten minutes. */ gear: boolean }
/** The next thing booked today that has a time, once it is near. */
export function waitingFor(s: Pick<Snapshot, 'events'>, today: string, now: number, off: readonly string[] = []): Waiting | null {
  const next = s.events.filter((e) => e.start && happensOn(e, today) && !off.includes(e.id)).map((event) => { const startsAt = at(today, event.start!); return { event, startsAt, leaveAt: startsAt - (event.leave ?? 0) * 60_000 } })
    .filter((x) => x.startsAt > now && x.leaveAt - now <= AHEAD).sort((a, b) => a.leaveAt - b.leaveAt)[0]
  if (!next) return null
  const left = Math.max(0, next.leaveAt - now); return { ...next, left, gear: left <= GEAR }
}
/** Small things that end well before it is time to go. Today's own come first. */
export function fitsBefore(tasks: Task[], today: string, left: number): Task[] {
  const room = Math.min(15, Math.floor((left - GEAR) / 60_000)); if (room < 1) return []
  return tasks.filter((t) => t.status === 'open' && doable(t) && !asleep(t, today) && t.minutes <= room).sort((a, b) => Number(b.anchorDate === today) - Number(a.anchorDate === today) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.minutes - b.minutes || a.createdAt - b.createdAt).slice(0, 3)
}
export const spell = (ms: number) => { const n = Math.max(1, Math.round(ms / 60_000)), h = Math.floor(n / 60), m = n % 60; return !h ? `${n} min` : m ? `${h} h ${m} min` : `${h} h` }
