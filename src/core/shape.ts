// How Bloom fits itself to one person. Pure: it reads what is already saved and nothing else.
// A pattern becomes an offer, with the numbers behind it. Nothing lasting changes until the answer is yes.
import type { Day, Session, Snapshot, Task } from './types.ts'
import { addDays, DAY, daysBetween, ymd } from './dates.ts'
import { pageOf, realTime } from './items.ts'
import { manualId } from './joys.ts'
import { kindById } from './kinds.ts'
import { MODULES, type ModuleDef, isPage } from './modules.ts'
import { compose, type Workspace } from './compose.ts'
import { blankDay, energyOf, liveSession } from './day.ts'

const LOOK_BACK = 28
/** Days without any new offer after an answer, and days before a refused offer may return. */
export const REST = 3, NO_REST = 60

export interface Offer { id: string; value: string; title: string; reason: string; yes: string }
export interface Shape {
  /** Fewer things on screen today: low energy or Survival mode. */
  quiet: boolean
  pages: ModuleDef[]
  /** Pages not opened yet, or tucked away. */
  waiting: ModuleDef[]
  workspace: Workspace
  catcher: boolean
  music: boolean; typing: boolean; voice: boolean
  /** Pages that hold something and so cannot be tucked away. */
  busy: string[]
  offer: Offer | null
}

const bucket = (min: number) => (min <= 7 ? 5 : min <= 12 ? 10 : 15)
export const isOpen = (s: Snapshot, m: ModuleDef) => (s.modules.find((r) => r.id === m.id)?.size ?? (m.starts === 'open' ? 'simple' : 'tucked')) !== 'tucked'
/** Modules under way or assignments still open keep the Study page in place. */
const studying = (s: Snapshot) => s.courses.some((c) => !c.finished) || s.assessments.some((a) => a.status === 'open')
/** Someone still using the health journal is never offered to tuck it away. */
const journalling = (s: Snapshot, now: number) => s.meds.some((m) => !m.stoppedOn) || s.checkins.some((c) => now - c.updatedAt < LOOK_BACK * DAY)
/** Money on record keeps its page in place. */
const counting = (s: Snapshot) => s.accounts.some((a) => !a.closed) || s.bills.some((b) => !b.ended)
/** Thoughts kept in a space hold it open too. */
const holds = (tasks: Task[], id: string) => tasks.some((t) => t.areaId === id && t.status === 'open')
/** Whatever a space holds keeps it in place, so nothing is ever tucked away with things inside. */
const keeps = (s: Snapshot, id: string) => s.items.some((i) => pageOf(i) === id && (!kindById(i.kind)!.screen || kindById(i.kind)!.screen === 'meals')) || (id === 'study' && s.cards.length > 0)

export function patterns(s: Snapshot, now: number): Offer[] {
  const out: Offer[] = [], today = ymd(now)
  const ended = s.sessions.filter((x): x is Session & { ranMin: number } => x.outcome !== 'live' && !x.open && x.ranMin !== null && x.startedAt <= now && now - x.startedAt < LOOK_BACK * DAY)
    .sort((a, b) => b.startedAt - a.startedAt).slice(0, 12)
  if (ended.length >= 10 && !s.prefs.timerByHand) {
    const count = new Map<number, number>()
    for (const x of ended) count.set(bucket(x.ranMin), (count.get(bucket(x.ranMin)) ?? 0) + 1)
    const [min, n] = [...count].sort((a, b) => b[1] - a[1])[0]!
    if (n / ended.length >= 0.7 && min !== s.prefs.timerMin) out.push({ id: 'timer', value: String(min), title: `Use ${min} minutes for new tasks?`, reason: `${n} of your last ${ended.length} timers ran about that long.`, yes: `Use ${min} minutes` })
  }
  if (daysBetween(s.prefs.startedOn, today) >= 21 && s.tasks.length >= 5) {
    for (const m of MODULES) {
      if (m.kind !== 'page' || !isOpen(s, m) || holds([...s.tasks, ...(s.thoughts ?? [])], m.id) || (m.id === 'study' && studying(s)) || keeps(s, m.id) || (m.id === 'body' && journalling(s, now)) || (m.id === 'money' && counting(s))) continue
      const row = s.modules.find((r) => r.id === m.id)
      if (row && now - row.changedAt < LOOK_BACK * DAY) continue
      if (s.tasks.some((t) => t.areaId === m.id && now - t.updatedAt < LOOK_BACK * DAY)) continue
      if (!row && daysBetween(s.prefs.startedOn, today) < LOOK_BACK) continue
      out.push({ id: `tuck-${m.id}`, value: 'tucked', title: `Hide the ${m.name} page?`, reason: 'Nothing has been on that page for four weeks. It comes back when you add something.', yes: 'Hide it' })
    }
  }
  const part = bestPart(s, now)
  if (part && !s.items.some((i) => i.id === manualId('best'))) out.push({ id: 'rhythm', value: part.id, title: 'Write this in How I work best?', reason: `You finished ${part.n} of your last ${part.of} things ${part.when}.`, yes: 'Write it down' })
  const taps = s.ticks.filter((t) => t.date > addDays(today, -14) && t.date <= today && s.items.some((i) => i.id === t.itemId && i.kind === 'habit' && i.state === 'on')).length
  if (taps >= 6 && !s.prefs.pins.includes('garden')) out.push({ id: 'pin-garden', value: 'garden', title: 'Keep your habits on Today?', reason: `You ticked them ${taps} times in two weeks.`, yes: 'Show them' })
  // Days where the person answered nothing at all, counted only from days Bloom asked.
  const asked = s.days.filter((d) => d.id < today && d.id > addDays(today, -LOOK_BACK) && (d.skipped || d.energy || d.body || d.attention)).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 10), passed = asked.filter((d) => d.skipped && !d.energy && !d.body && !d.attention).length
  if (s.prefs.askFirst !== false && asked.length === 10 && passed >= 8) out.push({ id: 'ask', value: 'off', title: 'Stop asking about your weather?', reason: `You skipped it on ${passed} of the last 10 days. It stays one tap away on Today.`, yes: 'Stop asking' })
  return out
}

const PARTS = [{ id: 'morning', when: 'in the morning', from: 5, to: 12 }, { id: 'afternoon', when: 'in the afternoon', from: 12, to: 17 }, { id: 'evening', when: 'in the evening', from: 17, to: 22 }, { id: 'night', when: 'at night', from: 22, to: 29 }] as const
/** The part of the day where most things get finished. Needs at least twelve, spread over a week or more, and a clear majority. */
export function bestPart(s: Pick<Snapshot, 'tasks'>, now: number): { id: string; when: string; n: number; of: number } | null {
  const done = s.tasks.filter((t) => t.status === 'done' && !t.noHour && t.completedAt !== null && t.completedAt <= now && now - t.completedAt < LOOK_BACK * DAY).sort((a, b) => b.completedAt! - a.completedAt!).slice(0, 40)
  if (done.length < 12 || new Set(done.map((t) => ymd(t.completedAt!))).size < 7) return null
  const top = PARTS.map((p) => ({ ...p, n: done.filter((t) => { const h = new Date(t.completedAt!).getHours(), x = h < 5 ? h + 24 : h; return x >= p.from && x < p.to }).length })).sort((a, b) => b.n - a.n)[0]!
  return top.n / done.length >= 0.6 ? { id: top.id, when: top.when, n: top.n, of: done.length } : null
}
/** What Bloom can say about how things go, in plain counts. It reads tasks and timers, never health, money or what was written. */
export function noticed(s: Snapshot, now: number): string[] {
  const out: string[] = [], part = bestPart(s, now), real = realTime(s.tasks, s.sessions)
  if (part) out.push(`You finished ${part.n} of your last ${part.of} things ${part.when}.`)
  if (real) out.push(real.ratio >= 1.25 ? `Things usually take you about ${Math.round(real.ratio * 10) / 10} times as long as planned. That is from ${real.n} finished timers.` : real.ratio <= 0.8 ? `Things usually take you less time than planned. That is from ${real.n} finished timers.` : `Your time guesses are close. That is from ${real.n} finished timers.`)
  const showed = s.sessions.filter((x) => x.outcome !== 'live' && x.how && x.how !== 'all' && x.endedAt && now - x.endedAt < LOOK_BACK * DAY).length
  if (showed >= 3) out.push(`In four weeks you sat down with something ${showed} times without finishing it. Each of those was a start.`)
  return out
}

export function shapeOf(s: Snapshot, day: Day | undefined, now: number): Shape {
  const today = ymd(now), survival = !!day?.survival, quiet = survival || (day?.energy != null && energyOf(day) === 'low')
  const tool = (id: string) => isOpen(s, MODULES.find((m) => m.id === id)!)
  const allPages = MODULES.filter((m) => m.kind === 'page').map((m) => { const name = s.modules.find((r) => r.id === m.id)?.name; return name ? { ...m, name } : m })
  // A page with something on it is always shown, whatever was saved.
  const shown = (m: ModuleDef) => isOpen(s, m) || holds([...s.tasks, ...(s.thoughts ?? [])], m.id) || (m.id === 'study' && studying(s)) || keeps(s, m.id) || (m.id === 'money' && counting(s))
  const lastAnswer = s.offers.reduce<string | null>((a, o) => (a && a > o.answeredOn ? a : o.answeredOn), null)
  const rested = !lastAnswer || daysBetween(lastAnswer, today) >= (s.prefs.offers === 'seldom' ? 14 : REST)
  const offer = !quiet && s.prefs.offers !== 'off' && !s.prefs.lockedLayout && rested && !liveSession(s.sessions)
    ? patterns(s, now).find((p) => { const a = s.offers.find((o) => o.id === p.id); return !a || a.yes || daysBetween(a.answeredOn, today) >= NO_REST }) ?? null : null
  return { quiet, pages: allPages.filter(shown), waiting: allPages.filter((m) => !shown(m)), workspace: compose(s, day ?? blankDay(today), today, { budget: true, body: tool('body'), money: tool('money') || counting(s), now }), catcher: tool('catcher'), music: tool('music'), typing: tool('typing'), voice: tool('voice'), busy: allPages.filter((m) => holds([...s.tasks, ...(s.thoughts ?? [])], m.id) || (m.id === 'study' && studying(s)) || keeps(s, m.id) || (m.id === 'money' && counting(s))).map((m) => m.id), offer }
}
export { isPage }
