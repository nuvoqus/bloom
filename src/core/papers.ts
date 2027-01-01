// Reading a paper in three small passes. It sits on the sources the Research space already keeps, so there is one library. Pure.
import { byRank, rankIn } from './order.ts'
import type { Item, Snapshot, Tick } from './types.ts'

export interface Pass { n: number; name: string; /** After "I’ve" and in the lists of what was done. */ did: string; time: string; look: string[]; ask: { field: string; q: string; hint: string }[] }
/** After S. Keshav, "How to Read a Paper". One researcher's habit, not a tested method. The questions fill the six columns of the comparison table, two for each pass. */
export const PASSES: Pass[] = [
  { n: 1, name: 'Skim it', did: 'Skimmed', time: 'About 10 minutes', look: ['The title and abstract', 'The introduction', 'Only the headings', 'The conclusion'], ask: [{ field: 'design', q: 'What kind of study is it?', hint: 'Interviews, an experiment, a review…' }, { field: 'finding', q: 'What do they say they found?', hint: 'One line, in your own words' }] },
  { n: 2, name: 'Read it', did: 'Read', time: 'Up to an hour, in as many sittings as you like', look: ['The whole paper, skipping the finest details', 'The figures and tables, slowly', 'References worth following up'], ask: [{ field: 'sample', q: 'Who or what did they look at, and how many?', hint: '24 students, 3 schools…' }, { field: 'strong', q: 'What convinced you?', hint: 'A line is plenty' }] },
  { n: 3, name: 'Dig in', did: 'Dug into', time: 'Only for a paper your work leans on', look: ['What they take for granted', 'How you would have done it', 'What is missing'], ask: [{ field: 'weak', q: 'What would you question?', hint: 'Small sample, no comparison…' }] },
]
export const papersOf = (items: Item[]) => items.filter((i) => i.kind === 'paper')
const waiting = ['new', 'toread'], over = ['read', 'in']
export const isRead = (i: Item) => over.includes(i.state)
export const papersNow = (items: Item[]) => papersOf(items).filter((i) => i.state === 'now').sort((a, b) => a.createdAt - b.createdAt)
/** The last pass that is done, 0 to 3. */
export const passOf = (ticks: Tick[], id: string) => ticks.reduce((n, t) => (t.itemId === id ? Math.min(3, Math.max(n, t.n ?? 0)) : n), 0)
/** The day a pass was done, or null. */
export const passDay = (ticks: Tick[], id: string, n: number) => ticks.filter((t) => t.itemId === id && (t.n ?? 0) >= n).map((t) => t.date).sort()[0] ?? null
export const lastRead = (ticks: Tick[], id: string) => ticks.filter((t) => t.itemId === id).map((t) => t.date).sort().at(-1) ?? null
export const sayPass = (title: string, n: number | null) => (n ? `${PASSES[Math.min(3, n) - 1]!.did} ${title}` : `Read some of ${title}`)

const MONTH = /^[12]\d{3}-(0[1-9]|1[0-2])$/
/** A month hoped for. One that has gone by is simply this month: a plan is a wish, never a deadline. */
export const hopedFor = (plan: string | undefined, today: string) => { const here = today.slice(0, 7); return !plan || !MONTH.test(plan) ? null : plan < here ? here : plan }
/** Waiting papers, in the person's own order if there is one. Otherwise with a month first, soonest on top, then the ones chosen to read, then the ones not looked at yet. */
export const upNext = (items: Item[], today: string): { i: Item; month: string | null }[] => byRank(papersOf(items).filter((i) => waiting.includes(i.state)).map((i) => ({ i, month: hopedFor(i.fields.plan, today) })).sort((a, b) => (a.month ?? '9999').localeCompare(b.month ?? '9999') || b.i.state.localeCompare(a.i.state) || a.i.createdAt - b.i.createdAt), (x) => rankIn(x.i))
/** Read ones, latest first. */
export const papersRead = (s: Pick<Snapshot, 'items' | 'ticks'>): { i: Item; day: string | null }[] => papersOf(s.items).filter(isRead).map((i) => ({ i, day: lastRead(s.ticks, i.id) })).sort((a, b) => (b.day ?? '').localeCompare(a.day ?? '') || b.i.updatedAt - a.i.updatedAt)
