// Turns a jumble into drafts. The person always confirms them, so when unsure: leave the words alone.
import type { Area, NewTask, Repeat } from './types.ts'
import { addDays, fromYmd, ymd } from '../core/dates.ts'

const VERBS = 'add|answer|apply|arrange|bake|book|borrow|brush|build|buy|call|cancel|change|charge|chase|clean|clear|collect|compare|complete|cook|debug|declutter|deploy|design|do|download|draft|drink|drop|eat|edit|email|exercise|feed|figure|file|fill|find|finish|fix|fold|get|go|grade|hand|hang|hoover|install|iron|jog|learn|make|mark|meditate|meet|memorise|memorize|message|mop|order|organise|organize|pack|paint|pay|phone|pick|plan|post|practice|practise|pray|prep|prepare|print|proofread|put|read|refill|register|renew|repair|replace|reply|research|reset|respond|return|review|revise|ring|schedule|scan|sell|send|set|shower|sign|sleep|sort|start|stretch|study|submit|sweep|take|text|thank|throw|tidy|translate|transfer|update|upload|vacuum|visit|walk|wash|watch|water|whatsapp|wipe|work|wrap|write'
const verb = new RegExp(`^(?:${VERBS})\\b(?!['’]s)`, 'i')
/** Words that are a whole task on their own */
const noun = /^(?:the |my )?(?:\w+ )?(?:laundry|dishes|washing up|groceries|homework|assignment|essay|taxes|gym|yoga|housework|errands|shopping)$/i
const FILLER = /^(?:(?:and|then|also|oh|ok|okay|so|plus|um|please|maybe|finally|first|next)\b[,\s]+|(?:i\s+)?(?:really\s+)?(?:need|have|want|ought|got|must remember)\s+to\s+|i\s+(?:must|should|gotta)\s+|i['’]ve\s+got\s+to\s+|(?:gotta|must|should)\s+|(?:to\s*-?\s*do|todo)\s*:\s*|(?:don['’]?t|do\s+not)\s+forget\s+(?:to\s+)?|remember\s+to\s+)/i

const tidy = (s: string) => {
  let t = s.trim().replace(/^(?:[-*+•◦▪·–—]|\[[ xX]?\]|☐|□)\s*/, '').replace(/^\(?\d{1,2}[.)]\s+/, '')
  for (let was = ''; was !== t;) { was = t; t = t.replace(FILLER, '').trim() }
  return t.replace(/^[,;:\s]+|[,;\s]+$/g, '').replace(/(?<!\b[ap]\.m|\.\.)[.!]+$/i, '').trim()
}
const words = (s: string) => s.split(/\s+/).filter(Boolean).length

/** "wash up and call mum" is two things. "bread and milk", "clean and tidy" and "print it and sign it" are not. */
function splitAnd(s: string): string[] {
  const out: string[] = []; let rest = s, from = 0
  for (const m of s.matchAll(/,?\s+(?:and|&)\s+/gi)) {
    const at = m.index - (s.length - rest.length)
    if (at < from) continue
    const a = rest.slice(0, at), b = rest.slice(at + m[0].length)
    const clause = b.split(/,?\s+and\s+/i)[0]!
    if (words(a) < 2 && !noun.test(a) || !(verb.test(a) || noun.test(a)) || !verb.test(clause) || words(clause) < 2) continue
    if (/\b(?:it|them|this|that|him|her)\b/i.test(clause) || /^go\b/i.test(a)) continue
    out.push(a); rest = b
  }
  return [...out, rest]
}
function splitCommas(s: string): string[] {
  const parts = s.split(/\s*,\s+(?!\d{4}\b)/).map((x) => x.trim()).filter(Boolean)
  if (parts.length < 2) return [s]
  const stands = (p: string) => verb.test(tidy(p)) || noun.test(tidy(p))
  // "eggs, dentist, essay": a plain list. Names ("Smith, Jones and co") stay together.
  if (!parts.some(stands)) {
    const names = parts.every((p) => /^\p{Lu}/u.test(p)) || /\b(?:and|&)\s+(?:co|sons|partners)\b/i.test(s)
    return names || parts.some((p) => words(p) > 4) ? [s] : parts
  }
  if (!verb.test(tidy(parts[0]!)) && parts.every((p) => words(p) <= 4)) return parts
  const out = [parts[0]!]
  for (const p of parts.slice(1)) if (stands(p)) out.push(p); else out[out.length - 1] += `, ${p}`
  return out
}

// ---- Dates and times. Found only when clear; cut from the title only when that leaves a clean title.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const LEAD = '(?:(by|on|due(?:\\s+(?:by|on))?|before|for|this|next|until|every|each)\\s+)?'
interface Hit { at: number; end: number; due: string | null; repeat?: Repeat; lead: boolean; loose?: boolean }

const valid = (y: number, m: number, d: number) => { const x = new Date(y, m, d, 12); return x.getMonth() === m && x.getDate() === d ? ymd(x) : null }
/** No year given: the next time that date comes round. */
const nextDay = (m: number, d: number, today: string, year?: string): string | null => {
  const y = fromYmd(today).getFullYear()
  if (year) { const x = valid(Number(year.length === 2 ? `20${year}` : year), m, d); return x && x >= today ? x : null }
  for (let i = 0; i < 5; i++) { const x = valid(y + i, m, d); if (x && x >= today) return x }
  return null
}

function findDate(s: string, today: string): Hit | null {
  const dow = fromYmd(today).getDay()
  const hit = (m: RegExpMatchArray, due: string | null, extra: Partial<Hit> = {}): Hit => ({ at: m.index!, end: m.index! + m[0].length, due, lead: !!m[1], ...extra })
  let m: RegExpMatchArray | null
  if ((m = s.match(/\bevery\s+(day|weekday|week|month)\b/i))) {
    const repeat = ({ day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly' } as Record<string, Repeat>)[m[1]!.toLowerCase()]!
    let due = today
    if (repeat === 'weekdays') while ([0, 6].includes(fromYmd(due).getDay())) due = addDays(due, 1)
    return hit(m, due, { repeat })
  }
  if ((m = s.match(/\b(day after tomorrow)\b/i))) return hit(m, addDays(today, 2), { loose: true })
  if ((m = s.match(new RegExp(`\\b${LEAD}(today|tonight|this (?:morning|afternoon|evening)|tomorrow(?:\\s+(?:morning|afternoon|evening|night))?|tmrw|tmr)\\b(?!['’])`, 'i')))) {
    const w = m[2]!
    // "Watch Tomorrow Never Dies"
    if (!(m.index! > 0 && /^\p{Lu}/u.test(w) && /^\s+\p{Lu}/u.test(s.slice(m.index! + m[0].length)))) return hit(m, /^(?:tom|tm)/i.test(w) ? addDays(today, 1) : today, { loose: true })
  }
  if ((m = s.match(/\b(in)\s+(\d{1,2}|two|three|four|five|six|seven|ten)\s+(days?|weeks?)\b(?!['’])/i))) {
    const n = Number(m[2]) || ({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 } as Record<string, number>)[m[2]!.toLowerCase()]!
    return hit(m, addDays(today, /^w/i.test(m[3]!) ? n * 7 : n))
  }
  for (m of s.matchAll(new RegExp(`\\b${LEAD}(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\b\\.?(?:,?\\s+(20\\d\\d)\\b)?(?!['’])`, 'gi'))) {
    const due = nextDay(MONTHS.indexOf(m[3]!.slice(0, 3).toLowerCase()), Number(m[2]), today, m[4])
    if (due && !(m[3] === 'may' && !m[1])) return hit(m, due)
  }
  for (m of s.matchAll(new RegExp(`\\b${LEAD}${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d)\\b)?(?!['’:]|\\s*(?:km|k|m|min|minutes|pages|people|times)\\b)`, 'gi'))) {
    const due = nextDay(MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()), Number(m[3]), today, m[4])
    if (due && !(/^(?:may|march|mar)$/.test(m[2]!) && !m[1])) return hit(m, due)
  }
  for (m of s.matchAll(new RegExp(`(?<![\\d/.])\\b${LEAD}(\\d{1,2})/(\\d{1,2})(?:/(20\\d\\d|\\d\\d))?(?![\\d/])`, 'gi'))) {
    const due = nextDay(Number(m[3]) - 1, Number(m[2]), today, m[4])
    // "24/7" and "1/2 cup" are not dates
    const odd = !m[1] && !m[4] && (/^(?:24\/7|1\/[2-9]|[23]\/[345])$/.test(m[0]) || m.index! + m[0].length < s.length)
    if (due && !odd) return hit(m, due)
  }
  if ((m = s.match(/\b(by|on|due|before)\s+the\s+(\d{1,2})(?:st|nd|rd|th)\b(?!['’]|\s+(?!at\b|with\b|to\b|about\b)\w)/i))) {
    const d = Number(m[2]), now = fromYmd(today)
    for (let i = 0; i < 3; i++) { const x = valid(now.getFullYear() + (now.getMonth() + i > 11 ? 1 : 0), (now.getMonth() + i) % 12, d); if (x && x >= today) return hit(m, x) }
  }
  for (m of s.matchAll(new RegExp(`\\b${LEAD}(?:(sun|mon|tues|wednes|thurs|fri|satur)day|(mon|tues?|wed|thu(?:rs?)?|fri|sat|sun))\\b(?!['’])(\\s+(?:morning|afternoon|evening|night)\\b)?`, 'gi'))) {
    const short = m[3], lead = m[1]?.toLowerCase(), end = m.index! + m[0].length
    // "sat", "sun" and "wed" are words too
    if (short && !lead && !(end === s.length && /^\p{Lu}/u.test(short) && m.index! > 0)) continue
    if (short && /^(?:sun|sat|wed)$/i.test(short) && (lead === 'for' || lead === 'before') && end !== s.length) continue
    const target = DAYS.findIndex((d) => d.startsWith((m![2] ?? short)!.slice(0, 3).toLowerCase()))
    let n = (target - dow + 7) % 7
    if (lead === 'next') n = ((8 - dow) % 7 || 7) + ((target + 6) % 7)   // the one in next calendar week
    else if (n === 0 && lead !== 'this' && lead !== 'every' && lead !== 'each') n = 7
    const every = lead === 'every' || lead === 'each'
    return hit(m, addDays(today, n), every ? { repeat: 'weekly' } : {})
  }
  return null
}

const TIME = /(?:\b(at|by|from|@)\s*)?(?<![\d:/.])(?:(\d{1,2})(?:[:.]([0-5]\d))?\s*(a\.?m|p\.?m)\b\.?|([01]\d|2[0-3]):([0-5]\d)(?!\s*[ap]\.?m|[\d:])|\b(noon|midday)\b)(\s*(?:-|–|to|until)\s*\d{1,2}(?:[:.]\d\d)?\s*(?:[ap]\.?m\b)?)?/i
function findTime(s: string): { at: number; end: number; time: string; range: boolean } | null {
  const m = s.match(TIME); if (!m) return null
  let h: number, min = '00'
  if (m[2]) {
    h = Number(m[2]); min = m[3] ?? '00'
    if (h < 1 || h > 12) return null
    h = (h % 12) + (/^p/i.test(m[4]!) ? 12 : 0)
  } else if (m[5]) { h = Number(m[5]); min = m[6]! } else if (m[1]) h = 12
  else return null                                            // "noon" alone may be part of a name
  return { at: m.index!, end: m.index! + m[0].length, time: `${String(h).padStart(2, '0')}:${min}`, range: !!m[8] }
}

const JOIN = /^\s*(?:$|[,.;:!?)–-]|(?:about|with|at|to|from|in|for|by|on|and|before|after|because|so|re)\b)/i
export function readDate(title: string, now = Date.now()): { title: string; due: string | null; dueTime: string | null; repeat: Repeat | null } {
  const today = ymd(now); let s = title
  const cut = (a: number, b: number) => { s = `${s.slice(0, a).trimEnd()} ${s.slice(b).trimStart()}`.trim() }
  const t = findTime(s)
  if (t && !t.range) cut(t.at, t.end)
  const d = findDate(s, today)
  if (d) {
    const before = s.slice(0, d.at).trim(), after = s.slice(d.end)
    const clean = JOIN.test(after) || (!before && verb.test(tidy(after)))
    if (clean || d.loose || d.repeat) cut(d.at, d.end)
    else if (!d.lead) return { title, due: null, dueTime: null, repeat: null }   // "Prepare Monday meeting notes"
  }
  let due = d?.due ?? null
  if (t && !due) {                                            // a time alone: the next time the clock shows it
    const [h = 0, m = 0] = t.time.split(':').map(Number), n = new Date(now)
    due = h * 60 + m > n.getHours() * 60 + n.getMinutes() ? today : addDays(today, 1)
  }
  s = s.replace(/\s+([,.])/g, '$1').replace(/\s*\(\s*\)/g, '').replace(/[\s,:–-]+$/, '').replace(/^[\s,:–-]+/, '').replace(/\s+(?:by|on|at|due|before|until|@)$/i, '').trim()
  return { title: s.length > 1 ? s : title, due, dueTime: due ? (t?.time ?? null) : null, repeat: d?.repeat ?? null }
}

// ---- Area
const AREA: Record<Area, RegExp> = {
  study: /\b(?:stud(?:y|ying)|exams?|midterm|quiz|essay|assignments?|homework|lectures?|professor|prof|tutor(?:ial)?|thesis|dissertation|coursework|class(?:es)?|course|modules?|revis(?:e|ion)|textbook|chapter|problem set|pset|campus|university|seminar|flashcards?|lab report|semester|library)\b/gi,
  work: /\b(?:work|clients?|boss|manager|colleagues?|stand-?up|stakeholders?|invoices?|timesheet|sprint|roadmap|office|interview|job|cv|résumé|payroll|quarterly|performance review|onboarding|deploy|pull request|customers?|product spec|linkedin)\b/gi,
  home: /\b(?:bills?|rent|laundry|dishes|dishwasher|kitchen|bathroom|bedroom|garage|clean|tidy|vacuum|hoover|mop|groceries|shopping|supermarket|milk|bread|eggs|bank|tax(?:es)?|plumber|electrician|landlord|passport|insurance|electricity|wifi|rubbish|trash|bins?|garden|plants|car|parcel|cook|dinner|furniture|licen[cs]e|visa|budget|fridge|washing|water bill)\b/gi,
  wellbeing: /\b(?:gym|walk|jog|run|yoga|stretch|exercise|workout|swim|sleep|bedtime|nap|meditat\w+|therap(?:y|ist)|doctor|gp|dentist|optician|physio|breathe?|journal|drink water|haircut|shower|rest|relax|vitamins|checkup)\b/gi,
}
export function guessArea(title: string): Area | null {
  const s = title.replace(/\b(?:run|walk) (?:the )?(?:tests?|script|errands?|through)\b|\bin (?:the )?long run\b|\bworks?\s+(?:on|out)\b|\bhomework\b/gi, (x) => (/homework/i.test(x) ? x : ''))
  const n = (Object.keys(AREA) as Area[]).map((a) => [a, s.match(AREA[a])?.length ?? 0] as const).sort((a, b) => b[1] - a[1])
  return n[0]![1] > n[1]![1] ? n[0]![0] : null
}

const MOST = 30
/** Everything written, as one task: a short name, and every word in the note. */
export function asOne(text: string): NewTask {
  const all = text.trim(), first = all.split(/\n/)[0]!.replace(/\s+/g, ' ').trim(), flat = all.replace(/\s+/g, ' ')
  if (flat.length <= 160) return { title: flat }
  return { title: first.length <= 160 ? first : `${first.slice(0, 150).replace(/\s+\S*$/, '')}\u2026`, note: all }
}
export function split(text: string, now = Date.now()): NewTask[] {
  const items = text.normalize('NFC').replace(/[^\S\n]+/g, ' ').replace(/\n[\s]+/g, '\n').split(/\r?\n|\s*;\s*|\s*[•◦▪]\s*|\s+(?=\(?\d{1,2}[.)]\s+[\p{L}])/u)
    .flatMap((l) => l.split(/(?<=[\p{L}\d)]{2}[.!?])(?<!\b(?:dr|mr|mrs|ms|prof|st|vs|no|etc|approx|dept|e\.g|i\.e|a\.m|p\.m)\.)\s+(?=\p{L})/iu))
    .flatMap((l) => l.split(/,?\s+(?:and\s+)?(?:then|after that)\s*,?\s+(?=\p{L})(?!i\s)|,\s*(?:and\s+)?also\s+/iu))
    .flatMap(splitCommas).flatMap((l) => splitAnd(tidy(l))).map(tidy).filter((l) => /[\p{L}\p{N}]/u.test(l))
  const drafts = items.map((raw): NewTask => {
    const long = raw.length > 200, d = readDate(long ? raw.slice(0, 200) : raw, now)
    const title = d.title.charAt(0).toUpperCase() + d.title.slice(1)
    return { title, area: guessArea(title), due: d.due, dueTime: d.dueTime, ...(d.repeat ? { repeat: d.repeat } : {}), ...(long ? { note: raw } : {}) }
  })
  if (drafts.length <= MOST) return drafts
  // A very long list: the rest becomes one draft of its own, with a name that says so.
  return [...drafts.slice(0, MOST - 1), { title: `The rest of the list (${items.length - MOST + 1} more)`, area: null, due: null, dueTime: null, note: items.slice(MOST - 1).join('\n') }]
}
