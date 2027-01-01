// The days that matter to the people in someone's life: birthdays, graduations, weddings, anything. Pure.
import { calls, yearly } from './items.ts'
import type { Item } from './types.ts'

/** What an event can be at a tap. `year` is what it starts with; the person can change it. */
export const MOMENTS: { what: string; face: string; year: boolean }[] = [
  { what: 'Birthday', face: '🎂', year: true }, { what: 'Graduation', face: '🎓', year: false }, { what: 'Wedding', face: '💍', year: false }, { what: 'Anniversary', face: '💞', year: true },
  { what: 'New baby', face: '🍼', year: false }, { what: 'Remembrance', face: '🕯️', year: true },
]
const known = (what: string) => MOMENTS.find((m) => m.what.toLowerCase() === what.trim().toLowerCase())
export const isBirthday = (what: string) => known(what)?.what === 'Birthday'
export const faceOf = (what: string) => known(what)?.face ?? (/graduat/i.test(what) ? '🎓' : /wedding|engage/i.test(what) ? '💍' : /baby|christening|naming|dedication/i.test(what) ? '🍼' : /hous|moving/i.test(what) ? '🏡' : '📅')
/** "Ama’s graduation". */
export const sayMoment = (name: string, what: string) => (known(what)?.what === 'Remembrance' ? `Remembering ${name}` : `${name}’s ${known(what) ? what.toLowerCase() : what}`)
/** The name to show for a thing away from its own page. */
export const titleIn = (i: Item, all: Item[]) => { const who = i.kind === 'moment' && all.find((p) => p.id === i.fields.who); return who ? sayMoment(who.title, i.title) : i.title }

/** One day of one person. The birthday sits on the person, so its id is null. */
export interface Day { id: string | null; who: Item; what: string; date: string; year: boolean; /** When it comes next. null = it has been. */ next: string | null }
export const daysOf = (who: Item, items: Item[], today: string): Day[] => [
  ...(who.date ? [{ id: null, who, what: 'Birthday', date: who.date, year: true, next: calls(who, today) }] : []),
  ...items.filter((i) => i.kind === 'moment' && i.fields.who === who.id && i.date).map((i) => ({ id: i.id, who, what: i.title, date: i.date!, year: yearly(i), next: calls(i, today) })),
].sort((a, b) => (a.next ?? '9999').localeCompare(b.next ?? '9999') || b.date.localeCompare(a.date))
/** What is ahead for everyone, soonest first. */
export const daysAhead = (items: Item[], today: string): Day[] => items.filter((i) => i.kind === 'person').flatMap((p) => daysOf(p, items, today)).filter((d) => d.next).sort((a, b) => a.next!.localeCompare(b.next!))

const EVENTS = /^(?:birth ?day|graduation(?: (?:day|party|ceremony))?|wedding(?: day)?|(?:wedding )?anniversary|engagement(?: party)?|baby shower|bridal shower|new baby|christening|baptism|dedication|naming(?: ceremony)?|house ?warming|farewell(?: party)?|retirement(?: party)?|funeral|memorial|remembrance|party|prom|recital|first day(?: of .+| at .+)?|exam|surgery|operation|visit)$/i
/** An event written where a name goes, such as "Ama’s graduation". Only for words that are surely an event, so "Mum’s friend" stays a person. */
export function readMoment(title: string): { name: string; what: string } | null {
  const m = /^(.{1,100}?)(?:['’]s|(?<=s)['’])\s+(.{3,60})$/i.exec(title.trim()); if (!m || !EVENTS.test(m[2]!.trim())) return null
  const w = m[2]!.trim(), what = /^birth ?day$/i.test(w) ? 'Birthday' : w[0]!.toUpperCase() + w.slice(1).toLowerCase(); return { name: m[1]!.trim(), what }
}
