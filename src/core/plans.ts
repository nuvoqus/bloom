// A plan is something to look forward to, like an evening out. It is not work: no clock in front, no minutes, no "due". It has a day, or it waits for someday, and it never counts for anything until it happened.
import { addDays, fromYmd } from './dates.ts'
import type { Task } from './types.ts'

const OUTING = /\b(?:fine dining|dining out|dine out|eating out|brunch|picnic|cinema|movies?|movie night|concert|gig|festival|museum|gallery|exhibition|theatre|ballet|opera|spa|massage|beach|hike|hiking|party|getaway|solo date|dates?|date night|night out|night in|day out|day trip|weekend away|girls.? night|game night|holiday|vacation|dance|dancing|karaoke|road trip|staycation|safari|high tea|dinner (?:with|at|out|date)|lunch (?:with|at|out|date)|coffee (?:with|at|date)|drinks (?:with|at))\b/i
/** Getting something ready is a task, and so is anything with a date that is not that kind of date. */
const WORK = /^(?:book|buy|cook|plan|prepare|make|call|order|send|pay|clean|pack|find|cancel|write|ask|wash|check|set|pick|choose|confirm|move|update|edit|study|read|apply|submit|finish|fix|email|arrange|research|build)\b|\b(?:due|expiry|release|start|end|exam|interview|court|up to) dates?\b/i
export const soundsLikePlan = (title: string) => OUTING.test(title) && !WORK.test(title.trim())
/** What the person said wins. Without a word from them, the name decides, and a deadline or a repeat makes it a task. */
export const isPlan = (t: Task) => t.status === 'open' && !t.assessmentId && !t.withWho && (t.plan ?? (!t.due && !t.repeat && !t.anchorDate && soundsLikePlan(t.title)))
const short = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
/** A day that went by is not late. It is simply open again. */
export const planDay = (t: Task, today: string) => (!t.aim || t.aim < today ? 'Someday' : t.aim === today ? 'Today' : t.aim === addDays(today, 1) ? 'Tomorrow' : short(t.aim))
export const nextSaturday = (today: string) => { const n = (6 - fromYmd(today).getDay() + 7) % 7; return addDays(today, n) }
export const byDay = (today: string) => (a: Task, b: Task) => { const of = (t: Task) => (t.aim && t.aim >= today ? t.aim : '9999'); return of(a).localeCompare(of(b)) || a.createdAt - b.createdAt }
