// Guesses the rest of what someone is typing, from their own words. It runs on the device, offline, and learns only from what is saved here.
import type { Snapshot } from './types.ts'
import { needsSupport } from '../safety/index.ts'

/** Common beginnings, so it helps on the first day too. The person's own words always come first. */
const STARTERS = ['Book a doctor’s appointment', 'Book the dentist', 'Buy groceries', 'Buy a birthday present', 'Call the bank', 'Call home', 'Charge my laptop', 'Check my bank balance', 'Clean the kitchen', 'Clean the bathroom', 'Cook dinner', 'Do the laundry', 'Drink some water', 'Email my lecturer', 'Email my supervisor', 'Fill in the form', 'Finish the reading', 'Fold the laundry', 'Go for a walk', 'Make a list', 'Make the bed', 'Pack my bag', 'Pay the bill', 'Pay the rent', 'Pick up the parcel', 'Plan the week', 'Print the document', 'Read one page', 'Renew my passport', 'Reply to messages', 'Reply to the email', 'Return the parcel', 'Send the invoice', 'Send the email', 'Submit the assignment', 'Take out the rubbish', 'Tidy my desk', 'Tidy the bedroom', 'Wash the dishes', 'Water the plants', 'Write one paragraph', 'Write the introduction', 'Write the report']

export interface Words { lines: Map<string, { text: string; n: number }>; next: Map<string, Map<string, number>>; words: Map<string, { text: string; n: number }> }
const low = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'")
const split = (s: string) => s.split(/\s+/).filter(Boolean)
const bump = (m: Map<string, Map<string, number>>, k: string, w: string, n: number) => { let r = m.get(k); if (!r) m.set(k, (r = new Map())); r.set(w, (r.get(w) ?? 0) + n) }

export function learn(own: string[], starters: string[] = STARTERS): Words {
  const out: Words = { lines: new Map(), next: new Map(), words: new Map() }
  const add = (raw: string, n: number) => {
    const text = raw.replace(/\s+/g, ' ').trim(); if (text.length < 3 || text.length > 200 || needsSupport(text)) return
    const had = out.lines.get(low(text)); out.lines.set(low(text), { text, n: (had?.n ?? 0) + n })
    const w = split(text)
    w.forEach((x, i) => {
      const k = low(x), seen = out.words.get(k); out.words.set(k, { text: seen?.text ?? x, n: (seen?.n ?? 0) + n })
      if (i > 0) bump(out.next, low(w[i - 1]!), x, n)
      if (i > 1) bump(out.next, low(`${w[i - 2]} ${w[i - 1]}`), x, n * 3)
    })
  }
  for (const t of own) add(t, 1)
  for (const t of starters) add(t, 0.1)
  return out
}
export const ownWords = (s: Snapshot) => [
  ...[...s.tasks].filter((t) => t.status !== 'dropped').sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 1500).flatMap((t) => [t.title, t.step ?? '']),
  ...s.courses.map((c) => c.name), ...s.assessments.map((a) => a.title), ...s.events.map((e) => e.title),
].filter(Boolean)

/** Up to `max` endings to add at the end of the text. Each one starts exactly where the typing stopped. */
export function finish(text: string, w: Words, max = 3): string[] {
  const line = text.slice(text.lastIndexOf('\n') + 1).replace(/^\s+/, ''), typed = low(line)
  if (typed.trim().length < 2 || needsSupport(text)) return []
  const out: string[] = [], put = (s: string) => { if (s.trim() && !out.some((o) => low(o).startsWith(low(s)))) out.push(s) }
  const whole = [...w.lines].filter(([k]) => k.length > typed.length && k.startsWith(typed)).sort((a, b) => b[1].n - a[1].n || a[0].length - b[0].length)
  for (const [, v] of whole.slice(0, max)) put(v.text.slice(line.length))
  const parts = split(line), space = /\s$/.test(line), part = space ? '' : (parts.pop() ?? ''), before = parts
  const after = new Map<string, number>()
  for (const k of [before.slice(-2).join(' '), before.at(-1) ?? '']) for (const [x, n] of (k && w.next.get(low(k))) || []) after.set(x, Math.max(after.get(x) ?? 0, n))
  const near = [...after].filter(([x]) => low(x).startsWith(low(part)) && x.length > part.length).sort((a, b) => b[1] - a[1])
  for (const [x] of near.slice(0, max)) put(x.slice(part.length))
  if (part.length >= 2) for (const [, v] of [...w.words].filter(([k]) => k.startsWith(low(part)) && k.length > part.length).sort((a, b) => b[1].n - a[1].n).slice(0, max)) put(v.text.slice(part.length))
  return out.slice(0, max)
}
