// The study space and the calendar, worked out from what is saved. Pure: nothing here writes.
import { isTask } from './guess.ts'
import type { Item as SpaceItem, Bill, Assessment, AssessmentKind, EventRow, Snapshot, Task } from './types.ts'
import { addDays, daysBetween } from './dates.ts'
import { isPlan } from './plans.ts'
import { itemsOnDay, itemsSoon } from './items.ts'
import { kindById } from './kinds.ts'
import { titleIn } from './people.ts'
import { dates } from './money.ts'

/** Open assignments, nearest deadline first, then the ones without a date. */
export const openWork = (s: Pick<Snapshot, 'assessments'>) => s.assessments.filter((a) => a.status === 'open').sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt - b.createdAt)
/** Every step still wanted, in order. */
export const stepsFor = (tasks: Task[], id: string) => tasks.filter((t) => t.assessmentId === id && t.status !== 'dropped').sort((a, b) => a.createdAt - b.createdAt)
export const nextStep = (tasks: Task[], id: string) => stepsFor(tasks, id).find((t) => t.status === 'open')
/** The newest note about where the person got to, on any step. */
export const lastNote = (tasks: Task[], id: string) => tasks.filter((t) => t.assessmentId === id && t.leftOff).sort((a, b) => (b.leftAt ?? 0) - (a.leftAt ?? 0))[0]
export const slipped = (tasks: Task[], id: string, today: string) => stepsFor(tasks, id).some((t) => t.status === 'open' && t.aim !== null && t.aim < today)

/** Days kept free before the deadline: none for a rush, about a seventh of the time otherwise. */
export const spareDays = (today: string, due: string) => { const n = daysBetween(today, due); return n < 3 ? 0 : Math.min(7, Math.max(1, Math.round(n / 7))) }
/** Spreads n steps from today to a little before the deadline. No date, or one already gone, gives no plan. */
export function spread(n: number, today: string, due: string | null): (string | null)[] {
  if (due === null || due < today) return Array.from({ length: n }, () => null)
  const last = daysBetween(today, due) - spareDays(today, due)
  return Array.from({ length: n }, (_, i) => addDays(today, n === 1 ? 0 : Math.round((last * i) / (n - 1))))
}

/** A starting list to edit, never saved without a tap. */
export const STARTERS: Record<AssessmentKind, { title: string; minutes: number }[]> = {
  coursework: [['Read the brief once and underline what it asks for', 10], ['Gather notes and readings in one place', 15], ['Write a rough outline in single lines', 15], ['Write a messy first section', 30], ['Write the remaining sections', 60], ['Check it against what it must include', 20], ['Read it aloud and fix what sounds wrong', 30], ['Sort out references and hand it in', 20]].map(([title, minutes]) => ({ title, minutes }) as { title: string; minutes: number }),
  exam: [['List the topics that can come up', 10], ['Mark each topic: know it, unsure, or new', 10], ['Write down one topic from memory, then check your notes', 15], ['Answer one practice question without notes', 20], ['Come back to the first topic from memory', 15], ['Try a past paper with a timer', 45], ['Look again at what you missed', 20], ['Pack what you need and check the time and place', 5]].map(([title, minutes]) => ({ title, minutes }) as { title: string; minutes: number }),
  project: [['Write in two lines what this project is for', 10], ['List what must exist at the end', 15], ['Pick the smallest part that would work', 15], ['Build that part', 45], ['Show it to someone', 20], ['Build the rest', 60], ['Write up what you did and why', 45], ['Check what it must include and hand it in', 20]].map(([title, minutes]) => ({ title, minutes }) as { title: string; minutes: number }),
}

const ASKS = /\b(must|should|need(?:s)? to|required?|include|submit|discuss|explain|analyse|analyze|evaluate|compare|describe|demonstrate|critically|justify|provide|reference|word (?:count|limit)|\d[\d,]* words|\d+ ?(?:%|marks|pages))\b/i
/** Lines of a pasted brief that look like requirements. A plain word match, so the person checks them before they are saved. */
export function findRequirements(brief: string): string[] {
  const lines = brief.replace(/\r/g, '').split(/\n+|(?<=[.;?!])\s+(?=[A-Z])/).map((raw) => ({ bullet: /^\s*(?:[-*•▪◦–]|\(?[a-z\d]{1,2}[.)])\s+/i.test(raw), text: raw.replace(/^\s*(?:[-*•▪◦–]|\(?[a-z\d]{1,2}[.)])\s+/i, '').replace(/\s+/g, ' ').trim() }))
  return [...new Set(lines.filter((l) => l.text.length > 5 && l.text.length <= 300 && (l.bullet || ASKS.test(l.text))).map((l) => l.text))].slice(0, 30)
}

/** The mark so far, from the work that has both a mark and a weight. Never a prediction. */
export function marks(list: Assessment[]): { mark: number; weight: number } | null {
  const g = list.filter((a) => a.grade !== null && a.weight), weight = g.reduce((n, a) => n + a.weight!, 0)
  return weight ? { mark: Math.round((g.reduce((n, a) => n + a.grade! * a.weight!, 0) / weight) * 10) / 10, weight } : null
}

/** Minutes the plan hopes for in the coming week, and the deadlines in it. Finished steps and other tasks are not counted. */
export function weekAhead(s: Snapshot, today: string) {
  const end = addDays(today, 6), open = openWork(s), ids = new Set(open.map((a) => a.id))
  return { minutes: s.tasks.filter((t) => t.status === 'open' && t.assessmentId && ids.has(t.assessmentId) && t.aim && t.aim <= end).reduce((n, t) => n + t.minutes, 0), deadlines: open.filter((a) => a.due && a.due >= today && a.due <= end).length }
}

/** The next seven days of classes, exams and deadlines, without the empty ones. */
export const academicWeek = (s: Snapshot, today: string) => Array.from({ length: 7 }, (_, n) => addDays(today, n)).map((date) => ({ date, list: itemsOn(s, date).filter((i) => i.kind === 'work' || (i.kind === 'event' && !!i.event.courseId)) })).filter((d) => d.list.length)

export const happensOn = (e: EventRow, date: string) => !e.not?.includes(date) && (e.date === date || (e.weekly && date > e.date && (!e.until || date <= e.until) && daysBetween(e.date, date) % 7 === 0))
export type Item =
  | { kind: 'event'; id: string; title: string; date: string; event: EventRow }
  | { kind: 'work'; id: string; title: string; date: string; work: Assessment }
  | { kind: 'bill'; id: string; title: string; date: string; bill: Bill }
  | { kind: 'item'; id: string; title: string; date: string; item: SpaceItem }
  | { kind: 'due' | 'aim' | 'anchor'; id: string; title: string; date: string; task: Task }
/** Everything on one day: booked things by time, then deadlines, tasks due, Anchors and planned steps. Each task appears once. */
export function itemsOn(s: Snapshot, date: string): Item[] {
  const open = s.tasks.filter((t) => t.status === 'open')
  return [
    ...s.events.filter((e) => happensOn(e, date)).sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '')).map((event): Item => ({ kind: 'event', id: event.id, title: event.title, date, event })),
    ...s.assessments.filter((a) => a.status === 'open' && a.due === date).map((work): Item => ({ kind: 'work', id: work.id, title: work.title, date, work })),
    ...s.bills.filter((b) => !b.ended && (b.next === date || (b.next !== null && b.next < date && dates(b, date).includes(date)))).map((bill): Item => ({ kind: 'bill', id: bill.id, title: bill.name, date, bill })),
    ...itemsOnDay(s.items, date).map((item): Item => ({ kind: 'item', id: item.id, title: titleIn(item, s.items), date, item })),
    ...open.flatMap((task): Item[] => { const kind = task.due === date ? 'due' : task.anchorDate === date ? 'anchor' : task.aim === date ? 'aim' : null; return kind ? [{ kind, id: task.id, title: task.title, date, task }] : [] }).sort((a, b) => ['due', 'anchor', 'aim'].indexOf(a.kind) - ['due', 'anchor', 'aim'].indexOf(b.kind)),
  ]
}

/** What no layout may hide: open things due by tomorrow or already past, assignments due within a week, and what is booked today or tomorrow. */
export function coming(s: Snapshot, today: string): Item[] {
  const next = addDays(today, 1), week = addDays(today, 7)
  return [
    ...[today, next].flatMap((d) => itemsOn(s, d).filter((i) => i.kind === 'event')),
    ...openWork(s).filter((a) => a.due !== null && a.due <= week).map((work): Item => ({ kind: 'work', id: work.id, title: work.title, date: work.due!, work })),
    ...s.bills.filter((b) => !b.ended && b.kind !== 'income' && b.next !== null && b.next <= addDays(today, 3)).map((bill): Item => ({ kind: 'bill', id: bill.id, title: bill.name, date: bill.next!, bill })),
    ...itemsSoon(s.items, today).map(({ item, date }): Item => ({ kind: 'item', id: item.id, title: titleIn(item, s.items), date, item })),
    ...s.tasks.filter((t) => t.status === 'open' && t.due !== null && t.due <= next).sort((a, b) => a.due!.localeCompare(b.due!) || a.createdAt - b.createdAt).map((task): Item => ({ kind: 'due', id: task.id, title: task.title, date: task.due!, task })),
    ...s.tasks.filter((t) => isPlan(t) && t.aim !== null && t.aim >= today && t.aim <= week).sort((a, b) => a.aim!.localeCompare(b.aim!)).map((task): Item => ({ kind: 'aim', id: task.id, title: task.title, date: task.aim!, task })),
  ]
}

/** Finds words in anything saved, finished things included. */
export function find(s: Snapshot, words: string) {
  const q = words.toLowerCase().split(/\s+/).filter(Boolean), hit = (...t: string[]) => { const all = t.join(' ').toLowerCase(); return q.every((w) => all.includes(w)) }
  if (!q.length) return []
  return [
    ...s.assessments.filter((a) => hit(a.title, a.brief, ...a.rubric.map((r) => r.text))).map((a) => ({ kind: 'assessment' as const, id: a.id, title: a.title, about: a.status === 'done' ? 'Handed in' : a.status === 'dropped' ? 'Let go' : 'Assignment' })),
    ...s.courses.filter((c) => hit(c.name, c.term, c.teacher, c.group ?? '', ...(c.parts ?? []).map((p) => p.name))).map((c) => ({ kind: 'course' as const, id: c.id, title: c.name, about: 'Course' })),
    ...s.events.filter((e) => hit(e.title, e.note)).map((e) => ({ kind: 'event' as const, id: e.id, title: e.title, about: 'Calendar' })),
    ...s.items.filter((i) => i.kind !== 'plate' && !(i.kind === 'buy' && i.state === 'home') && hit(titleIn(i, s.items), i.title, i.body, ...Object.entries(i.fields).flatMap(([k, v]) => (k === 'cover' ? [] : [v])), ...i.tags)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40).map((i) => ({ kind: 'item' as const, id: i.id, title: titleIn(i, s.items) || i.body.slice(0, 60), about: kindById(i.kind)!.one })),
    ...s.meds.filter((m) => hit(m.name, m.note)).map((m) => ({ kind: 'page' as const, id: 'body', title: m.name, about: 'Medicine' })),
    ...s.bills.filter((b) => hit(b.name, b.category)).map((b) => ({ kind: 'page' as const, id: 'money', title: b.name, about: b.kind === 'income' ? 'Income' : 'Bill' })),
    ...s.wishes.filter((w) => hit(w.name, w.why)).map((w) => ({ kind: 'page' as const, id: 'money', title: w.name, about: 'Wishlist' })),
    ...s.entries.filter((e) => !e.gone && !e.review && e.kind !== 'correct' && hit(e.what, e.category)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map((e) => ({ kind: 'spend' as const, id: e.id, title: e.what || e.category, about: e.date })),
    ...[...s.tasks, ...(s.thoughts ?? [])].filter((t) => !t.turned && hit(t.title, t.step ?? '', ...(t.steps ?? []), ...(t.subs ?? []).flatMap((x) => x.list.flatMap((y) => [y.text, ...(y.subs ?? []).map((z) => z.text)])), t.note, t.leftOff)).sort((a, b) => b.updatedAt - a.updatedAt).map((t) => ({ kind: 'task' as const, id: t.id, title: t.title, about: t.status === 'done' && isTask(t) ? 'Done' : t.status === 'dropped' ? 'Archived' : t.withWho ? `With ${t.withWho}` : t.assessmentId ? 'Step' : !isTask(t) ? 'Brain dump' : 'Task' })),
  ].slice(0, 60)
}
