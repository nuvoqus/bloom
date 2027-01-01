// What a habit looks like, how it is counted, and when it is time for the next one. Pure.
import { ymd } from './dates.ts'
import type { Item, Snapshot, Tick } from './types.ts'

const MIN = 60_000
export interface Guess { emoji: string; unit?: string; goal?: number; remind?: number }
/** The first line that fits the name wins, so the narrow ones come first. Eight glasses is the owner's own goal, not advice. */
const LOOKS: [RegExp, Guess][] = [
  [/\b(plants?|garden(ing)?|flowers?)\b/, { emoji: '🪴' }],
  [/\bwater\b|\bhydrat/, { emoji: '💧', unit: 'glasses', goal: 8, remind: 90 }],
  [/\b(make|made|tidy|change)\b.*\bbed\b|\bbedding\b/, { emoji: '🛏️' }],
  [/\b(bible|quran|koran|pray(er|ers|ing)?|devotions?|church|mosque)\b/, { emoji: '🙏' }],
  [/\b(read(ing)?|books?|novels?|chapters?|pages?)\b/, { emoji: '📖', unit: 'pages' }],
  [/\bfloss(ing)?\b|\b(brush|clean)\b.*\bteeth\b|\bteeth\b/, { emoji: '🪥' }],
  [/\b(hair|comb)\b/, { emoji: '💇' }],
  [/\b(bath)\b/, { emoji: '🛁' }], [/\b(shower|wash up|freshen)\b/, { emoji: '🚿' }],
  [/\b(face|skin ?care|sunscreen|spf|moisturi[sz]er?|cream)\b/, { emoji: '🧴' }],
  [/\b(dress(ed|ing)?|clothes|outfit)\b/, { emoji: '👗' }], [/\b(make ?up|lipstick)\b/, { emoji: '💄' }],
  [/\b(breakfast)\b/, { emoji: '🍳' }], [/\b(lunch|dinner|supper|eat|meal|cook(ing)?)\b/, { emoji: '🍲' }], [/\b(fruits?|veg(etables?|gies)?|salad)\b/, { emoji: '🍎' }],
  [/\b(coffee)\b/, { emoji: '☕' }], [/\b(tea)\b/, { emoji: '🍵' }],
  [/\b(medicine|meds?|pills?|tablets?|vitamins?|supplements?)\b/, { emoji: '💊' }],
  [/\b(push ?ups?|press ?ups?)\b/, { emoji: '💪', unit: 'push-ups' }], [/\b(squats?)\b/, { emoji: '🏋️', unit: 'squats' }],
  [/\b(stretch(es|ing)?|yoga|pilates)\b/, { emoji: '🧘' }], [/\b(meditat\w*|breath\w*|mindful\w*)\b/, { emoji: '🧘' }],
  [/\b(run(ning)?|jog(ging)?)\b/, { emoji: '🏃' }], [/\b(dog)\b/, { emoji: '🐕' }], [/\b(cat)\b/, { emoji: '🐈' }], [/\b(walk(ing)?|steps)\b/, { emoji: '🚶' }], [/\b(swim(ming)?)\b/, { emoji: '🏊' }], [/\b(bike|cycl(e|ing))\b/, { emoji: '🚲' }], [/\b(danc(e|ing))\b/, { emoji: '💃' }], [/\b(gym|exercis\w*|workout|weights?)\b/, { emoji: '🏋️' }],
  [/\b(outside|fresh air|sun(light|shine)?)\b/, { emoji: '☀️' }],
  [/\b(journal(ing|ling)?|diary|writ(e|ing)|gratitude|grateful)\b/, { emoji: '✍️' }], [/\b(study|studying|homework|revis(e|ion)|lecture)\b/, { emoji: '📚' }], [/\b(language|french|spanish|swahili|english|german|duolingo)\b/, { emoji: '🗣️' }],
  [/\b(draw(ing)?|paint(ing)?|art|sketch\w*)\b/, { emoji: '🎨' }], [/\b(guitar|piano|sing(ing)?|music|practi[sc]e)\b/, { emoji: '🎵' }],
  [/\b(dishes|washing up)\b/, { emoji: '🍽️' }], [/\b(laundry)\b/, { emoji: '🧺' }], [/\b(clean\w*|tidy\w*|sweep|mop|vacuum|hoover|declutter)\b/, { emoji: '🧹' }], [/\b(rubbish|trash|bins?|garbage)\b/, { emoji: '🗑️' }],
  [/\b(pack|bag|backpack)\b/, { emoji: '🎒' }], [/\b(keys?)\b/, { emoji: '🔑' }], [/\b(plan(ning|ner)?|calendar)\b/, { emoji: '🗓️' }], [/\b(money|budget|sav(e|ing)|spending)\b/, { emoji: '💰' }], [/\b(e-?mails?|inbox)\b/, { emoji: '📧' }],
  [/\b(call|text|message|family|mum|mom|dad|friends?)\b/, { emoji: '💬' }], [/\b(phone|screen|scroll\w*)\b/, { emoji: '📵' }],
  [/\b(wake|get up|alarm)\b/, { emoji: '⏰' }], [/\b(sleep|bedtime|bed|nap|rest)\b/, { emoji: '🌙' }],
]
export const guess = (title: string): Guess => { const t = title.toLowerCase(); return LOOKS.find(([r]) => r.test(t))?.[1] ?? { emoji: '🌱' } }
/** To choose from by hand, for anything the name does not say. */
export const FACES = ['💧', '📖', '🛏️', '👗', '👕', '🪥', '🚿', '🧴', '🍳', '🍎', '💊', '🚶', '🏃', '🧘', '💪', '☀️', '✍️', '📚', '🎨', '🎵', '🧹', '🧺', '🪴', '🎒', '🙏', '💬', '🌙', '⭐']
/** The first picture in what was typed, or nothing. */
export const onlyFace = (text: string) => [...new Intl.Segmenter().segment(text)].map((x) => x.segment).find((x) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x))?.slice(0, 20) ?? ''
type H = Pick<Item, 'title' | 'fields'>
export const faceOf = (i: H) => i.fields.emoji || guess(i.title).emoji
/** What one of them looks like in the row: a glass is a drop, a page is a sheet of paper. */
export const pieceOf = (i: H) => (/^glass/.test(i.fields.unit ?? '') ? '💧' : /^page/.test(i.fields.unit ?? '') ? '📄' : faceOf(i))
const number = (v: string | undefined, max: number) => { const n = Math.round(Number(v)); return n >= 1 ? Math.min(max, n) : null }
export const COUNT_MAX = 9999
/** How it is counted, or null for a plain tick. */
export const countOf = (i: H) => (i.fields.unit ? { unit: i.fields.unit, goal: number(i.fields.goal, COUNT_MAX), remind: i.fields.goal ? number(i.fields.remind, 720) : null } : null)
export const unitFor = (unit: string, n: number) => (n !== 1 ? unit : /(ss|sh|ch|x)es$/.test(unit) ? unit.slice(0, -2) : /[^s]s$/.test(unit) ? unit.slice(0, -1) : unit)
const tickOn = (ticks: Tick[], id: string, date: string) => ticks.find((t) => t.itemId === id && t.date === date)
/** A tick from before counting is one. */
export const countOn = (ticks: Tick[], id: string, date: string) => { const t = tickOn(ticks, id, date); return t ? t.n ?? 1 : 0 }
export const sumOf = (ticks: Tick[], id: string) => ticks.reduce((n, t) => (t.itemId === id ? n + (t.n ?? 1) : n), 0)
/** Done for today: ticked, or the goal reached. Counted without a goal, any amount is enough. */
export const doneOn = (i: Item, ticks: Tick[], date: string) => { const n = countOn(ticks, i.id, date); return n >= (countOf(i)?.goal ?? 1) }

export type Part = 'morning' | 'evening'
export const PARTS: { id: Part | ''; name: string }[] = [{ id: 'morning', name: 'Morning' }, { id: '', name: 'Any time' }, { id: 'evening', name: 'Evening' }]
/** Growing habits by part of the day, and whichever fits the hour comes first. Empty parts are left out. */
export function byPart(items: Item[], hour: number): { id: Part | ''; name: string; list: Item[] }[] {
  const on = items.filter((i) => i.kind === 'habit' && i.state === 'on').sort((a, b) => a.createdAt - b.createdAt), part = (i: Item) => (i.fields.part === 'morning' || i.fields.part === 'evening' ? i.fields.part : '')
  const order = hour < 12 ? ['morning', '', 'evening'] : hour >= 17 ? ['evening', '', 'morning'] : ['', 'morning', 'evening']
  return order.map((id) => ({ ...PARTS.find((p) => p.id === id)!, list: on.filter((i) => part(i) === id) })).filter((g) => g.list.length)
}
export const ROUTINES: Record<Part, { title: string; first: boolean }[]> = {
  morning: [['Make the bed', 1], ['Brush my teeth', 1], ['Shower', 0], ['Get dressed', 1], ['Eat breakfast', 1], ['Look at today’s plan', 0], ['Pack my bag', 0]].map(([title, f]) => ({ title: title as string, first: !!f })),
  evening: [['Wash the dishes', 1], ['Put out clothes for tomorrow', 1], ['Brush my teeth', 1], ['Put the phone away', 0], ['Write one line in my journal', 0], ['Go to bed', 1]].map(([title, f]) => ({ title: title as string, first: !!f })),
}

/** Reminders keep to the day: from 8:00 to 21:00. */
const FROM = 8, TO = 21
export interface Nudge { item: Item; at: number; last: number | null; n: number }
/** The habit it is time for, or null. It stops for the day at the goal. `later` holds what the person put off on this device. */
export function timeFor(s: Pick<Snapshot, 'items' | 'ticks'>, now: number, later: Record<string, number> = {}): Nudge | null {
  const d = new Date(now), today = ymd(now); if (d.getHours() < FROM || d.getHours() >= TO) return null
  const due = s.items.filter((i) => i.kind === 'habit' && i.state === 'on').flatMap((item): Nudge[] => {
    const c = countOf(item), n = countOn(s.ticks, item.id, today); if (!c?.goal || !c.remind || n >= c.goal) return []
    const last = tickOn(s.ticks, item.id, today)?.updatedAt ?? null, start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), FROM).getTime(), at = Math.max((last ?? Math.max(start, item.createdAt)) + c.remind * MIN, later[item.id] ?? 0)
    return now >= at ? [{ item, at, last, n }] : []
  })
  return due.sort((a, b) => a.at - b.at)[0] ?? null
}
/** Times for the phone's own calendar, from 9:00, one every so often, no later than 20:00. */
export const alarmTimes = (every: number): string[] => { const out: string[] = []; for (let m = 540; m <= 1200 && out.length < 12; m += Math.max(30, every)) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return out }
