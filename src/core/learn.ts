// Courses with their modules, alone or together in a programme, and how far along they are. Pure.
import { doneSteps, leftSteps, subsOf } from './steps.ts'
import type { Course, CoursePart, Sub, Task, Track } from './types.ts'

export const PARTS_MAX = 80, HOURS_MAX = 2000
/** Where a course belongs. One that was never sorted is a degree course if it has a semester, teacher or credits, and a certificate if it has modules, hours, a link or a programme. */
export const trackOf = (c: Course): Track => c.track ?? (c.term || c.teacher || c.credits !== null ? 'degree' : c.parts?.length || c.hours || c.url || c.group ? 'career' : 'degree')
export const onTrack = (courses: Course[], t: Track) => courses.filter((c) => trackOf(c) === t)
/** Degree courses by semester, in the order of their names. Ones without a semester come last, and semesters that are over are marked. */
export function terms(courses: Course[]): { term: string; list: Course[]; over: boolean }[] {
  const by = new Map<string, Course[]>(); for (const c of [...courses].sort((a, b) => a.createdAt - b.createdAt)) by.set(c.term, [...(by.get(c.term) ?? []), c])
  return [...by].map(([term, list]) => ({ term, list, over: list.every((c) => c.finished) })).sort((a, b) => Number(!a.term) - Number(!b.term) || a.term.localeCompare(b.term, undefined, { numeric: true }))
}
export const partsOf = (c: Course): CoursePart[] => c.parts ?? []
/** Ticked, or its course was finished as a whole. */
export const partDone = (c: Course, p: CoursePart) => !!p.on || c.finished
const sum = (l: number[]) => Math.round(l.reduce((n, x) => n + x, 0) * 10) / 10, all = (l: (number | null | undefined)[]): l is number[] => l.length > 0 && l.every((x) => typeof x === 'number' && x > 0)
/** The hours of its modules when every one has them, else the course's own. */
export const hoursOf = (c: Course): number | null => { const h = partsOf(c).map((p) => p.hours); return all(h) ? sum(h) : c.hours ?? null }
/** From 0 to 1. Long modules count for more when the hours of all are known. */
export function shareOf(c: Course): number {
  const parts = partsOf(c); if (c.finished) return 1; if (!parts.length) return 0
  const h = parts.map((p) => p.hours), w = all(h) ? h : parts.map(() => 1); return parts.reduce((n, p, k) => n + (p.on ? w[k]! : 0), 0) / sum(w)
}
export const shareOfAll = (list: Course[]) => { if (!list.length) return 0; if (list.every((c) => shareOf(c) === 1)) return 1; const h = list.map(hoursOf), w = all(h) ? h : list.map(() => 1); return list.reduce((n, c, k) => n + shareOf(c) * w[k]!, 0) / sum(w) }
/** Whole per cents. 100 only when everything is done, and something started is never 0. */
export const percent = (share: number) => (share >= 1 ? 100 : share <= 0 ? 0 : Math.min(99, Math.max(1, Math.round(share * 100))))
export const counts = (list: Course[]) => { const parts = list.flatMap((c) => partsOf(c).map((p) => partDone(c, p))), h = list.map(hoursOf), known = all(h); return { parts: parts.length, done: parts.filter(Boolean).length, courses: list.length, over: list.filter((c) => c.finished).length, hours: known ? sum(h) : null, hoursDone: known ? sum(list.map((c, k) => shareOf(c) * h[k]!)) : null } }
const hoursText = (n: number) => (n === 1 ? '1 hour' : `${n} hours`)
/** "3 of 20 modules, 8 of 57 hours" */
export function sayFar(list: Course[]): string {
  const c = counts(list), whole = c.courses > 1 && (!c.parts || list.some((x) => !partsOf(x).length)), first = whole ? `${c.over} of ${c.courses} courses` : c.parts ? `${c.done} of ${c.parts} ${c.parts === 1 ? 'module' : 'modules'}` : list[0]?.finished ? 'Finished' : ''
  return [first, c.hours !== null && (c.hoursDone ? `${c.hoursDone} of ${hoursText(c.hours)}` : hoursText(c.hours))].filter(Boolean).join(', ')
}
const inLine = (a: Course, b: Course) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.createdAt - b.createdAt
const order = (l: Course[]) => [...l].sort((a, b) => (a.rank === b.rank ? a.createdAt - b.createdAt : inLine(a, b)))
export interface Programme { name: string; list: Course[] }
export const programmes = (courses: Course[]): Programme[] => { const by = new Map<string, Course[]>(); for (const c of order(courses)) if (c.group) by.set(c.group, [...(by.get(c.group) ?? []), c]); return [...by].map(([name, list]) => ({ name, list })) }
/** Courses in no programme. */
export const alone = (courses: Course[]) => order(courses.filter((c) => !c.group))
/** The next module, or the next course when its modules are not known. */
export function nextUp(list: Course[]): { course: Course; part: CoursePart | null; n: number } | null { for (const course of list) { if (course.finished) continue; const parts = partsOf(course), n = parts.findIndex((p) => !p.on); return { course, part: parts[n] ?? null, n: n + 1 } } return null }
/** What was learnt on a day. */
export interface Learnt { key: string; course: Course; text: string; whole: boolean }
export const learntAll = (courses: Course[]): (Learnt & { date: string })[] => courses.flatMap((course) => [...partsOf(course).filter((p) => p.on).map((p) => ({ key: `${course.id}/${p.id}`, date: p.on!, course, text: p.name, whole: false })), ...(course.finished && course.ended ? [{ key: `${course.id}/end`, date: course.ended, course, text: `Finished ${course.name}`, whole: true }] : [])])
export const learntOn = (courses: Course[], date: string): Learnt[] => learntAll(courses).filter((l) => l.date === date)
/** Finished once every module is ticked, and open again when one is not. */
export function settle(c: Course): Course {
  const parts = partsOf(c); if (!parts.length) return c
  if (parts.every((p) => p.on)) return c.finished ? c : { ...c, finished: true, ended: parts.map((p) => p.on!).sort().at(-1)! }
  if (!c.finished) return c; const { ended: _, ...rest } = c; return { ...rest, finished: false }
}
/** One stone for each module, or for a course without them. Never more than `most`. */
export function stones(list: Course[], most = 48): { done: boolean; hue: number }[] {
  const each = list.flatMap((c, hue) => (partsOf(c).length ? partsOf(c).map((p) => ({ done: partDone(c, p), hue })) : [{ done: c.finished, hue }])); if (each.length <= most) return each
  const full = Math.floor((each.filter((s) => s.done).length / each.length) * most); return Array.from({ length: most }, (_, n) => ({ done: n < full, hue: each[Math.floor((n / most) * each.length)]!.hue }))
}

// ---- reading names and hours out of text copied from a course page or a screenshot
export interface Row { name: string; hours: number | null }
export interface Found { /** What the rows are, when the text says so. */ what: 'course' | 'module' | null; title: string; rows: Row[] }
const MARK = /^[\W_]*(course|module|week|unit|lesson|part|chapter|section)\s*#?\s*(\d{1,3})\b(.*)$/i
const TIME = /(?:approx(?:imately|\.)?\s*)?(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)\b(?:\s*(?:to complete|of (?:study|content)|total))?\.?/i
const JUNK = /^(?:\d{1,2}:\d{2}(?:\s*[ap]m)?(?:\s.*)?|\W*|(?:www\.)?[\w-]+\.(?:org|com|edu|net|io)(?:\/\S*)?|coursera|edx|udemy|futurelearn|show (?:more|less|all).*|see (?:more|all).*|read more|what[’']s included|module details|course details|included with.*|enrol?l.*|starts? \w+ \d.*|save now.*|there (?:are|is) \d+ .*|\d+ (?:videos?|readings?|assignments?|quiz(?:zes)?|modules?|courses?|items?|plugins?|ungraded|discussion).*|earn a .*|[<>›»✓]+)$/i
const PROGRAMME = /\b(?:speciali[sz]ation|professional certificate|nanodegree|micromasters|microcredential|programme|program|diploma|bootcamp|degree)$/i
const hoursIn = (s: string): number | null => { const m = TIME.exec(s); if (!m) return null; const n = Number(m[1]!.replace(',', '.')), h = /^m/i.test(m[2]!) ? n / 60 : n; return h > 0 && h <= HOURS_MAX ? Math.max(.1, Math.round(h * 10) / 10) : null }
const neat = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s•·\-–—*:|.)]+|[\s•·\-–—:|›>]+$/g, '').slice(0, 120)
const without = (s: string) => neat(s.replace(TIME, ' ').replace(/\(\s*\)/g, ' '))
/** The last words before line `end`, put back together when a narrow screen broke them over lines. */
function above(lines: string[], end: number, from: number): string {
  const out: string[] = []; for (let n = end - 1; n >= from && out.length < 5; n--) { const l = lines[n]!; if (JUNK.test(l) || l.length > 110 || (/[.!?…]$/.test(l) && l.split(' ').length > 3)) break; out.unshift(l) }
  return neat(out.join(' '))
}
export function readPage(text: string): Found {
  const lines = text.slice(0, 40_000).split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()), at = lines.flatMap((l, n) => { const m = MARK.exec(l); return m ? [{ n, word: m[1]!.toLowerCase(), no: Number(m[2]), rest: m[3]!, hours: hoursIn(m[3]!) }] : [] })
  const end = lines.findIndex((l, n) => PROGRAMME.test(l) && !MARK.test(l) && (!at.length || n < at[0]!.n)), title = end < 0 ? '' : above(lines, end + 1, 0)
  if (!at.length) {
    const rows = lines.filter((l, n) => !JUNK.test(l) && (title === '' || n > end)).map((l) => ({ name: without(l), hours: hoursIn(l) })), out: Row[] = []
    // Hours on a line of their own belong to the name above.
    for (const r of rows) { if (r.name) out.push(r); else if (r.hours && out.length && out.at(-1)!.hours === null) out.at(-1)!.hours = r.hours }
    return { what: null, title, rows: title && text.length > 400 ? [] : out.slice(0, PARTS_MAX) }
  }
  const kind = at.filter((m) => m.word === 'course').length * 2 > at.length ? 'course' : 'module', marks = at.filter((m) => (m.word === 'course') === (kind === 'course')), named = marks.filter((m) => without(m.rest)).length * 2 > marks.length
  // The name is on the same line, above its number (as on Coursera) or below it.
  const start = marks.map((m, k) => above(lines, m.n, k ? marks[k - 1]!.n + 1 : end + 1)), under = !named && !start[0] && marks.slice(1).every((_, k) => lines.slice(marks[k]!.n + 1, marks[k + 1]!.n).some(Boolean))
  const seen = new Set<number>(), rows = marks.flatMap((m, k): Row[] => {
    if (seen.has(m.no)) return []; const stop = marks[k + 1]?.n ?? lines.length, next = lines.slice(m.n + 1, stop).filter((l) => l && !JUNK.test(l)), own = next.find((l) => without(l)), name = named ? without(m.rest) : under ? without(own ?? '') : start[k]!
    if (!name) return []; seen.add(m.no); return [{ name, hours: m.hours ?? (named || under ? hoursIn(next.slice(0, 3).join(' ')) : null) }]
  })
  return { what: kind, title, rows: rows.slice(0, PARTS_MAX) }
}

// ---- a task that was a certificate all along
/** Words that name a certificate, or subtasks that hold to-dos of their own in the Learning space. */
export const looksLikeOne = (t: Task) => t.status === 'open' && !t.assessmentId && !t.repeat && (!t.kind || t.kind === 'task') && (/\b(?:certificat\w*|certification|speciali[sz]ation|nanodegree|micromasters|bootcamp|diploma)\b/i.test(t.title) || (t.areaId === 'study' && (t.subs ?? []).some((x) => x.list.length > 0)))
/** Subtasks with to-dos inside are courses with modules. Without any, only the person knows which of the two they are. */
export const unclear = (t: Task) => leftSteps(t).length + doneSteps(t).length > 0 && ![...leftSteps(t), ...doneSteps(t).map((s) => s.text)].some((x) => subsOf(t, x).length)
export interface Turned { name: string; courses: { name: string; finished: boolean; ended?: string; parts: { name: string; on?: string }[] }[]; /** Its subtasks are courses, so it is a programme. */ programme: boolean; /** Words that have no place on a course. */ note: string }
const NAME = 120, short = (x: string) => x.replace(/\s+/g, ' ').trim().slice(0, NAME)
/** The task as a certificate. Everything in it goes somewhere: names, ticks and days on the courses, the rest in a note. */
export function asCertificate(t: Task, as: 'courses' | 'modules' = 'courses'): Turned {
  const steps = [...doneSteps(t).map((s) => ({ text: s.text, done: true, on: s.on })), ...leftSteps(t).map((text) => ({ text, done: false, on: '' }))], extra: string[] = [], used = new Set<string>()
  const lines = (l: Sub[], pad: string): string[] => l.flatMap((x) => [`${pad}${x.on ? '✓' : '-'} ${x.text}`, ...lines(x.subs ?? [], `${pad}  `)]), keep = (x: string) => { if (x.length > NAME) extra.push(x); return short(x) }, under = (text: string) => { if (used.has(text)) return []; used.add(text); return subsOf(t, text) }
  const name = keep(t.title), deeper = (x: Sub) => { if (x.subs?.length) extra.push([x.text, ...lines(x.subs, '')].join('\n')) }
  if (as === 'modules' || !steps.length) { const over = steps.slice(PARTS_MAX); if (over.length) extra.push(over.map((s) => `${s.done ? '✓' : '-'} ${s.text}`).join('\n')); const parts = steps.slice(0, PARTS_MAX).map((s) => { const l = under(s.text); if (l.length) extra.push([s.text, ...lines(l, '')].join('\n')); return { name: keep(s.text), ...(s.done && { on: s.on || '?' }) } }); return { name, programme: false, courses: [{ name, finished: false, parts }], note: [t.note, ...extra].filter(Boolean).join('\n\n') } }
  const courses = steps.map((s) => ({ name: keep(s.text), finished: s.done, ...(s.on && { ended: s.on }), parts: under(s.text).map((x) => { deeper(x); return { name: keep(x.text), ...(x.on && { on: x.on }) } }) }))
  return { name, programme: true, courses, note: [t.note, ...extra].filter(Boolean).join('\n\n') }
}
