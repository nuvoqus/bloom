// Three targets for a day: something for a dream, something with a real deadline, something that keeps life running. Pure.
import { asleep, doable, upNext } from './day.ts'
import { addDays } from './dates.ts'
import type { Item, Role, Task } from './types.ts'

export const ROLES: { id: Role; name: string; ask: string; about: string; tint: string; icon: 'star' | 'clock' | 'home' }[] = [
  { id: 'dream', name: 'Dream', ask: 'One thing for a dream', about: 'Something that moves it forward. Two minutes count.', tint: 'butter', icon: 'star' },
  { id: 'deadline', name: 'Deadline', ask: 'One thing with a deadline', about: 'Something with a real date, or a real cost if it waits.', tint: 'pink', icon: 'clock' },
  { id: 'upkeep', name: 'Upkeep', ask: 'One thing that keeps life running', about: 'Emails, laundry, admin. Small and dull is fine.', tint: 'sky', icon: 'home' },
]
const KEEPS = ['home', 'me', 'money', 'meals', 'papers', 'body'], GROWS = ['goals', 'dreams', 'create']
/** What the person said it is for. If they said nothing, only plain facts count: it has a date, or it belongs to a goal. */
export function roleOf(t: Task, items: Item[]): Role | null {
  if (t.role) return t.role
  if (t.itemId && items.some((i) => i.id === t.itemId && (i.kind === 'goal' || i.kind === 'dream'))) return 'dream'
  return t.due || t.assessmentId ? 'deadline' : null
}
export interface Target { role: Role; task: Task | null }
/** Who fills each place today. One the person chose wins, an open one comes before a finished one. */
export const targetsOf = (todays: Task[], items: Item[]): Target[] => ROLES.map(({ id }) => {
  const fit = todays.filter((t) => roleOf(t, items) === id).sort((a, b) => Number(b.role === id) - Number(a.role === id) || Number(a.status === 'done') - Number(b.status === 'done'))
  return { role: id, task: fit[0] ?? null }
})
/** What could fill a place, likeliest first. Never a judgement about what matters: the person picks. */
export function offersFor(role: Role, tasks: Task[], items: Item[], today: string, taken: string[]): Task[] {
  const open = upNext(tasks).filter((t) => t.status === 'open' && doable(t) && !asleep(t, today) && !taken.includes(t.id))
  const score = (t: Task) => { const own = roleOf(t, items)
    return role === 'deadline' ? (t.due ? (t.due <= addDays(today, 7) ? 3 : 2) : own === 'deadline' ? 1 : 0)
      : role === 'dream' ? (own === 'dream' ? 3 : 0) + (GROWS.includes(t.areaId ?? '') ? 2 : 0) + (t.star ? 1 : 0)
        : own === 'upkeep' ? 3 : own ? 0 : (KEEPS.includes(t.areaId ?? '') ? 2 : 0) + (t.minutes <= 15 ? 1 : 0) }
  return open.map((t) => ({ t, s: score(t) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || (a.t.due ?? '9999').localeCompare(b.t.due ?? '9999') || a.t.minutes - b.t.minutes || a.t.createdAt - b.t.createdAt).map((x) => x.t)
}
/** How many things were finished on each of the last seven days, oldest first. */
export const weekOf = (tasks: Task[], now: number): number[] => { const d = new Date(now); d.setHours(0, 0, 0, 0); return Array.from({ length: 7 }, (_, i) => { const from = new Date(d); from.setDate(d.getDate() - 6 + i); const to = new Date(from); to.setDate(from.getDate() + 1); return tasks.filter((t) => t.status === 'done' && t.completedAt !== null && t.completedAt >= from.getTime() && t.completedAt < to.getTime()).length }) }
