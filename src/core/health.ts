// The health journal, worked out from what the person recorded. Pure. It counts; it never diagnoses, predicts or guesses hormones.
import type { Bleeding, CheckIn, Med, Snapshot } from './types.ts'
import { addDays, daysBetween } from './dates.ts'

export const SYMPTOMS = ['Acne', 'Extra hair growth', 'Hair loss', 'Pain or cramps', 'Tiredness', 'Headache', 'Bloating', 'Cravings', 'Brain fog', 'Low mood', 'Worry', 'Hot flushes', 'Tender breasts', 'Snoring']
export const FIRST_SYMPTOMS = ['Pain or cramps', 'Tiredness', 'Acne', 'Headache']
export const blankCheckIn = (id: string): CheckIn => ({ id, energy: null, mood: null, stress: null, focus: null, sleep: null, weight: null, food: null, movement: null, bleeding: null, symptoms: {}, note: '', createdAt: 0, updatedAt: 0 })
export const isBlank = (c: CheckIn) => [c.energy, c.mood, c.stress, c.focus, c.sleep, c.weight, c.food, c.movement, c.bleeding].every((x) => x === null) && !Object.keys(c.symptoms).length && !c.note

export interface Bleed { start: string; end: string; days: number; heavy: number }
const flowing = (b: Bleeding | null) => b === 'light' || b === 'medium' || b === 'heavy'
/** Days of bleeding joined into one, allowing a single day without a record between them. Spotting alone does not start one. */
export function bleeds(list: CheckIn[]): Bleed[] {
  const out: Bleed[] = [], none = new Set(list.filter((c) => c.bleeding === 'none').map((c) => c.id))
  for (const c of list.filter((x) => flowing(x.bleeding)).sort((a, b) => a.id.localeCompare(b.id))) {
    const last = out.at(-1), gap = last ? daysBetween(last.end, c.id) : 99
    if (last && (gap === 1 || (gap === 2 && !none.has(addDays(last.end, 1))))) { last.end = c.id; last.days = daysBetween(last.start, c.id) + 1; if (c.bleeding === 'heavy') last.heavy++ }
    else out.push({ start: c.id, end: c.id, days: 1, heavy: c.bleeding === 'heavy' ? 1 : 0 })
  }
  return out
}
/** Days from the start of one to the start of the next. */
export const cycles = (b: Bleed[]) => b.slice(1).map((x, i) => daysBetween(b[i]!.start, x.start))

export interface Mention { id: string; text: string; source: 'guideline' | 'nhs' }
/** Things published guidance says are worth raising with a clinician. Plain counts of what was recorded, never a cause. */
export function mentions(list: CheckIn[], today: string): Mention[] {
  const b = bleeds(list), c = cycles(b), last = b.at(-1), out: Mention[] = []
  if (!last) return out
  const recent = b.filter((x) => daysBetween(x.end, today) <= 180), long = recent.filter((x) => x.days > 7).at(-1)
  if (long) out.push({ id: `long-${long.start}`, text: `Bleeding was recorded for ${long.days} days in a row, from ${long.start}. More than seven days is worth raising.`, source: 'nhs' })
  const since = daysBetween(last.start, today)
  if (since > 90) out.push({ id: `gap-${last.start}`, text: `The last bleeding recorded began ${since} days ago. A gap of more than 90 days is worth raising.`, source: 'guideline' })
  const odd = c.slice(-6).filter((n) => n < 21 || n > 35)
  if (c.length >= 2 && odd.length >= 2) out.push({ id: `odd-${last.start}`, text: `${odd.length} of the last ${Math.min(6, c.length)} cycles recorded were shorter than 21 days or longer than 35.`, source: 'guideline' })
  const heavy = recent.filter((x) => x.heavy >= 2)
  if (heavy.length >= 2) out.push({ id: `heavy-${heavy.at(-1)!.start}`, text: 'Heavy bleeding was recorded on two or more days, more than once in the past six months.', source: 'nhs' })
  return out
}

export const takingOn = (m: Med, date: string) => m.startedOn <= date && (!m.stoppedOn || date <= m.stoppedOn)
export const doseId = (medId: string, date: string, time: string) => `${medId}|${date}|${time}`
/** Every dose with a time on that day, in order. */
export const dosesOn = (s: Pick<Snapshot, 'meds' | 'doses'>, date: string) => {
  const done = new Set(s.doses.filter((d) => d.date === date).map((d) => d.id))
  return s.meds.filter((m) => takingOn(m, date)).flatMap((med) => med.times.map((time) => ({ med, time, taken: done.has(doseId(med.id, date, time)) }))).sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name))
}

/** A daily alarm for the phone's own calendar, because a web app cannot wake a locked phone by itself. The words are plain unless the person asks for the name. */
export const reminderFile = (m: Med, showName: boolean, from: string) => alarmFile(m.id, showName ? `Take ${m.name}${m.dose ? `, ${m.dose}` : ''}` : 'Bloom reminder', m.times, from)
/** The same alarms every day, in the form every calendar app can open. */
export function alarmFile(id: string, words: string, times: string[], from: string): string {
  const title = words.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\s+/g, ' '), day = from.replace(/-/g, '')
  const fold = (l: string) => l.match(/.{1,60}/gu)!.join('\r\n ')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bloom//EN', ...times.flatMap((t) => ['BEGIN:VEVENT', `UID:${id}-${t.replace(':', '')}@bloom`, `DTSTAMP:${day}T000000Z`, `DTSTART:${day}T${t.replace(':', '')}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'TRANSP:TRANSPARENT', `SUMMARY:${title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${title}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}

export const PARTS = [['bleeding', 'Bleeding'], ['symptoms', 'Symptoms'], ['daily', 'Energy, mood, stress, focus'], ['sleep', 'Sleep'], ['body', 'Food, movement and weight'], ['meds', 'Medicines'], ['results', 'Test results'], ['questions', 'Questions to ask'], ['notes', 'Your notes']] as const
export type Part = (typeof PARTS)[number][0]
const level = ['', 'a little', 'some', 'a lot'], low = ['', 'low', 'okay', 'high'], round = (n: number) => Math.round(n * 10) / 10
const average = (list: (number | null)[]) => { const n = list.filter((x): x is number => x !== null); return n.length ? { mean: round(n.reduce((a, b) => a + b, 0) / n.length), days: n.length } : null }

/** A plain summary to read, print or share. It says how many days were recorded, so gaps are not mistaken for "nothing happened". */
export function summary(s: Snapshot, from: string, to: string, parts: Part[]): string {
  const days = s.checkins.filter((c) => c.id >= from && c.id <= to).sort((a, b) => a.id.localeCompare(b.id)), has = (p: Part) => parts.includes(p), out: string[] = [`Health summary, ${from} to ${to}`, `${days.length} of ${daysBetween(from, to) + 1} days have a check-in. Days without one are unknown, not symptom-free. Written by the person themselves; no part is a diagnosis.`]
  const block = (title: string, lines: string[]) => out.push('', title.toUpperCase(), ...(lines.length ? lines : ['Nothing recorded.']))
  if (has('questions')) block('Questions to ask', s.questions.filter((q) => !q.asked).map((q) => `- ${q.text}`))
  if (has('bleeding')) {
    const all = bleeds(s.checkins), b = all.filter((x) => x.end >= from && x.start <= to), c = cycles(b), spots = days.filter((d) => d.bleeding === 'spotting').map((d) => d.id)
    block('Bleeding', [...b.map((x) => `- ${x.start} to ${x.end} (${x.days} ${x.days === 1 ? 'day' : 'days'}${x.heavy ? `, ${x.heavy} heavy` : ''})`), ...(c.length ? [`Days between starts: ${c.join(', ')}`] : []), ...(spots.length ? [`Spotting: ${spots.join(', ')}`] : [])])
  }
  if (has('symptoms')) {
    const by = new Map<string, number[]>(); for (const d of days) for (const [k, n] of Object.entries(d.symptoms)) by.set(k, [...(by.get(k) ?? []), n])
    block('Symptoms', [...by].sort((a, b) => b[1].length - a[1].length).map(([k, n]) => `- ${k}: ${n.length} ${n.length === 1 ? 'day' : 'days'}, at most ${level[Math.max(...n)]}`))
  }
  if (has('daily')) block('Energy, mood, stress and focus', (['energy', 'mood', 'stress', 'focus'] as const).flatMap((k) => { const v = days.map((d) => d[k]).filter((x) => x !== null); return v.length ? [`- ${k[0]!.toUpperCase()}${k.slice(1)}: ${[1, 2, 3].map((n) => `${low[n]} on ${v.filter((x) => x === n).length}`).join(', ')} of ${v.length} days`] : [] }))
  if (has('sleep')) { const a = average(days.map((d) => d.sleep)); block('Sleep', a ? [`- ${a.mean} hours on average, over ${a.days} nights recorded`] : []) }
  if (has('body')) { const w = days.filter((d) => d.weight !== null), m = average(days.map((d) => d.movement)), f = days.filter((d) => d.food !== null); block('Food, movement and weight', [...(f.length ? [`- Eating: ${[1, 2, 3].map((n) => `${['', 'hard', 'okay', 'good'][n]} on ${f.filter((x) => x.food === n).length}`).join(', ')} of ${f.length} days`] : []), ...(m ? [`- Movement: ${m.mean} minutes on average, over ${m.days} days recorded`] : []), ...w.map((d) => `- Weight ${d.id}: ${d.weight} kg`)]) }
  if (has('meds')) block('Medicines', s.meds.filter((m) => m.startedOn <= to && (!m.stoppedOn || m.stoppedOn >= from)).map((m) => `- ${m.name}${m.dose ? `, ${m.dose}` : ''}${m.times.length ? `, at ${m.times.join(' and ')}` : ''}, since ${m.startedOn}${m.stoppedOn ? `, stopped ${m.stoppedOn}` : ''}${m.note ? `. ${m.note}` : ''}`))
  if (has('results')) block('Test results', s.results.filter((r) => r.date >= from && r.date <= to).sort((a, b) => a.date.localeCompare(b.date)).map((r) => `- ${r.date} ${r.name}: ${r.value}${r.unit ? ` ${r.unit}` : ''}${r.range ? ` (lab range ${r.range})` : ''}${r.source ? `, ${r.source}` : ''}`))
  if (has('notes')) block('Notes', days.filter((d) => d.note).map((d) => `- ${d.id}: ${d.note}`))
  return `${out.join('\n')}\n`
}
