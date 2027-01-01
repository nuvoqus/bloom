// Shopping and the week's meals. A thing to buy is not a task: no minutes, no day, no part of life. It is on the list, in the basket, or at home.
import { addDays } from './dates.ts'
import { isDo } from './guess.ts'
import { doneSteps, leftSteps, subsOf } from './steps.ts'
import type { Item, Task } from './types.ts'

const SHELVES: [name: string, words: string][] = [
  ['Fruit and vegetables', 'apples?|bananas?|oranges?|lemons?|limes?|berries|strawberries|blueberries|grapes?|mangoe?s?|avocados?|tomatoe?s?|potatoe?s?|onions?|garlic|ginger|carrots?|cucumbers?|peppers?|spinach|salad|lettuce|cabbage|broccoli|courgettes?|mushrooms?|aubergines?|fruit|vegetables|veg|herbs|parsley|coriander|basil|beans sprouts|kale|pumpkin'],
  ['Fridge', 'milk|butter|cheese|yogh?urts?|cream|eggs?|chicken|beef|pork|ham|bacon|sausages?|mince|meat|fish|salmon|tofu|hummus|juice'],
  ['Frozen', 'frozen|ice cream|ice'],
  ['Bread and breakfast', 'bread|rolls?|buns?|toast|bagels?|wraps|tortillas?|cereal|oats|porridge|muesli|granola|jam|honey'],
  ['Cupboard', 'rice|pasta|noodles|flour|sugar|salt|oil|vinegar|lentils?|beans?|chickpeas?|tins?|tinned|stock|sauce|spices?|coffee|tea|nuts|biscuits|crisps|chocolate|snacks?|water|couscous'],
  ['Home and bathroom', 'soap|shampoo|conditioner|toothpaste|toothbrush(?:es)?|toilet (?:paper|roll)|tissues|kitchen roll|washing|detergent|sponges?|bin bags|bleach|cleaner|deodorant|pads|tampons|razors?|batteries|candles?|foil|plasters'],
]
const TESTS = SHELVES.map(([name, words]) => [name, new RegExp(`\\b(?:${words})\\b`, 'i')] as const)
/** Roughly where it is in a shop. The last word that fits decides, so "tomato sauce" is in the cupboard. */
export const shelfFor = (x: string) => { let at = -1, best = 'Everything else'; if (/\b(?:frozen|ice cream)\b/i.test(x)) return 'Frozen'; for (const [name, re] of TESTS) for (const m of x.matchAll(new RegExp(re, 'gi'))) if (m.index > at) { at = m.index; best = name } return best }
export const SHELF_NAMES = [...SHELVES.map(([n]) => n), 'Everything else']
export const sameThing = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** "Milk, eggs and bread" is three things. Only the last "and" splits, and only in a list with commas, so "fish and chips" stays one. */
export const thingsIn = (text: string): string[] => { const out: string[] = []; for (const line of text.split('\n')) { const l = line.replace(/^\s*(?:[-*•☐✓]|\d+[.)])\s+/, '').split(/[,;]\s*/); if (l.length > 1) { const last = l.pop()!.replace(/^and\s+/i, ''); l.push(...last.split(/\s+and\s+/i)) } for (const x of l) { const t = x.replace(/\s+/g, ' ').replace(/^and\s+/i, '').replace(/[.]$/, '').trim().slice(0, 120); if (t && !out.some((o) => sameThing(o, t))) out.push(t[0]!.toUpperCase() + t.slice(1)) } } return out.slice(0, 80) }

const buys = (items: Item[]) => items.filter((i) => i.kind === 'buy'), byTime = (a: Item, b: Item) => a.createdAt - b.createdAt
export const toBuy = (items: Item[]) => buys(items).filter((i) => i.state === 'need').sort(byTime)
export const inBasket = (items: Item[]) => buys(items).filter((i) => i.state === 'got').sort(byTime)
/** What was bought before, the most usual first. */
export const usualBuys = (items: Item[]) => buys(items).filter((i) => i.state === 'home').sort((a, b) => Number(b.fields.times ?? 0) - Number(a.fields.times ?? 0) || b.updatedAt - a.updatedAt)
/** In the order of a shop, but only once the list is long enough for that to help. */
export const grouped = (list: Item[]): [string, Item[]][] => (list.length < 6 ? [['', list]] : SHELF_NAMES.flatMap((n): [string, Item[]][] => { const l = list.filter((i) => shelfFor(i.title) === n); return l.length ? [[n, l]] : [] }))

export const weekOf = (today: string) => Array.from({ length: 7 }, (_, n) => addDays(today, n))
export const platesOn = (items: Item[], date: string) => items.filter((i) => i.kind === 'plate' && i.date === date).sort(byTime)
export const needsOf = (meal?: Item) => (meal?.fields.buy ?? '').split('\n').flatMap(thingsIn)
/** What the planned meals need and the list does not have yet. */
export function weekNeeds(items: Item[], today: string): string[] {
  const had = [...toBuy(items), ...inBasket(items)].map((i) => i.title), out: string[] = []
  for (const d of weekOf(today)) for (const p of platesOn(items, d)) for (const x of needsOf(items.find((i) => i.id === p.fields.meal))) if (![...had, ...out].some((h) => sameThing(h, x))) out.push(x)
  return out
}

/** Things to buy hiding in a task: "Buy milk" on the Meals page, a groceries task with subtasks, or what a meal put there before there was a list. */
export function shoppingIn(t: Task, items: Item[]): string[] | null {
  if (t.status !== 'open' || t.assessmentId || t.repeat || t.withWho || !isDo(t)) return null
  const steps = leftSteps(t)
  if (steps.length) return /\b(?:grocer(?:y|ies)|shopping|supermarket)\b/i.test(t.title) && !doneSteps(t).length ? steps.flatMap((s) => { const in_ = subsOf(t, s).filter((x) => !x.on); return in_.length ? in_.map((x) => x.text) : [s] }) : null
  if (t.note) return null
  if (t.itemId) return items.some((i) => i.id === t.itemId && i.kind === 'meal' && needsOf(i).some((n) => sameThing(n, t.title))) ? [t.title] : null
  const m = t.areaId === 'meals' ? /^(?:buy|get|pick up)\s+(?:some\s+|more\s+)?(.+)$/i.exec(t.title) : null
  return m && !/\b(?:grocer(?:y|ies)|shopping|food|things|stuff)\b/i.test(m[1]!) ? thingsIn(m[1]!) : null
}

// ---- Packing
export const packLines = (v: string | undefined) => (v ?? '').split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean)
export const USUAL_PACK = ['Passport or ID', 'Phone charger', 'Medicines', 'Toothbrush', 'Underwear and socks', 'Headphones']

// ---- Chores that come round
export const CHORES: [string, 'week' | 'fortnight' | 'month' | 'quarter'][] = [['Change the bedding', 'fortnight'], ['Clean the bathroom', 'week'], ['Do the laundry', 'week'], ['Vacuum', 'week'], ['Take out the rubbish', 'week'], ['Water the plants', 'week'], ['Clean out the fridge', 'month'], ['Look through the post', 'week'], ['Descale the kettle', 'quarter']]
/** When it was last done: the newest finished copy with the same name. */
export const lastDone = (t: Task, all: Task[]) => all.reduce<number | null>((n, x) => (x.status === 'done' && x.completedAt && (x.copyId === t.id || sameThing(x.title, t.title)) && x.completedAt > (n ?? 0) ? x.completedAt : n), null)
