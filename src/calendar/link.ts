// Links one calendar of the person's choice, and keeps it and Bloom in step.
import { change } from '../core/change.ts'
import { addDays, ymd } from '../core/dates.ts'
import { db } from '../core/db.ts'
import { device, SEEN, setDevice } from '../core/device.ts'
import type { EventRow } from '../core/types.ts'
import { google } from './google.ts'
import { outlook } from './outlook.ts'
import { extras, plan, settle, type Extra, type Step } from './plan.ts'
import { brandName, CalendarError, troubleOf, type Brand, type CalendarLink, type Master, type Remote } from './types.ts'

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)))
const back = () => `${location.origin}/`
export type Ready = { apple: boolean; google: string | null; outlook: string | null }
export async function ready(): Promise<Ready> { const r = await fetch('/api/calendar/token').catch(() => null); if (!r?.ok) throw new CalendarError('offline'); return (await r.json()) as Ready }

const SCOPES = { google: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly', outlook: 'offline_access Calendars.ReadWrite' }
const begin = (brand: Brand, more: Partial<CalendarLink>) => { forget(); setDevice({ calendar: { id: random(), brand, known: {}, gone: [], others: true, syncedAt: null, trouble: null, ...more } }) }
export async function signIn(brand: 'google' | 'outlook', clientId: string) {
  const verifier = random(), state = `calendar.${random()}`, hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  setDevice({ linkingCalendar: { brand, verifier, state } })
  const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: back(), scope: SCOPES[brand], state, code_challenge: hash, code_challenge_method: 'S256', ...(brand === 'google' ? { access_type: 'offline', prompt: 'consent' } : { response_mode: 'query', prompt: 'select_account' }) })
  location.assign(`${brand === 'google' ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize'}?${q}`)
}
/** Runs when the sign-in page sends the person back. null = this visit is not that. */
export async function finishCalendar(): Promise<string | null> {
  const q = new URLSearchParams(location.search), wait = device().linkingCalendar
  if (!q.get('state')?.startsWith('calendar.')) return null
  history.replaceState(null, '', '/#settings/calendar'); setDevice({ linkingCalendar: undefined })
  if (!wait || q.get('state') !== wait.state) return 'That sign-in had expired. Please start it again.'
  if (!q.get('code')) return 'The calendar was not linked.'
  try {
    const t = await trade({ brand: wait.brand, code: q.get('code')!, verifier: wait.verifier, back: back() })
    if (!t.refresh || (wait.brand === 'google' && !t.scope.includes('calendar.events'))) return 'Bloom needs the calendar boxes ticked on that page. Please try again.'
    begin(wait.brand, { access: t.access, refresh: t.refresh, until: Date.now() + t.seconds * 1000 }); return `${brandName(wait.brand)} is linked`
  } catch { return 'The calendar did not finish linking. Please try again.' }
}
/** Fetched only by those who use it, because reading Apple's format takes a large helper. */
const icloud = () => import('./apple.ts').catch(() => { throw new CalendarError('offline') })
export async function linkApple(user: string, password: string) { begin('apple', { apple: await (await icloud()).meet(user, password) }) }
const forget = () => { try { localStorage.removeItem(SEEN) } catch { /* nothing kept */ } held = null }
/** Events already in the other calendar stay there. */
export const unlinkCalendar = () => { forget(); setDevice({ calendar: undefined, linkingCalendar: undefined }) }
export const showOthers = (others: boolean) => { const c = device().calendar; if (c) setDevice({ calendar: { ...c, others } }) }

async function trade(body: object): Promise<{ access: string; refresh: string | null; seconds: number; scope: string }> {
  let r: Response; try { r = await fetch('/api/calendar/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw new CalendarError('offline') }
  if (!r.ok) throw new CalendarError(r.status === 503 ? 'off' : troubleOf(r.status)); return (await r.json()) as { access: string; refresh: string | null; seconds: number; scope: string }
}
/** Changes the link only while it is still the same one. */
const keep = (id: string, p: Partial<CalendarLink>) => { const c = device().calendar; if (c?.id === id) setDevice({ calendar: { ...c, ...p } }) }
const tokenFor = (id: string) => async (stale?: string): Promise<string> => {
  const c = device().calendar; if (c?.id !== id) throw new CalendarError('link')
  if (c.access && c.access !== stale && (c.until ?? 0) - 60_000 > Date.now()) return c.access
  const t = await trade({ brand: c.brand, refresh: c.refresh }); keep(id, { access: t.access, refresh: t.refresh ?? c.refresh, until: Date.now() + t.seconds * 1000 }); return t.access
}

let held: { raw: string; x: Extra } | null = null
const none: Extra = { rows: [], not: {} }
/** What the other calendar held at the last look. */
export function seen(): Extra {
  try { const raw = device().calendar ? localStorage.getItem(SEEN) : null; if (!raw) return none; if (held?.raw !== raw) held = { raw, x: JSON.parse(raw) as Extra }; return held.x } catch { return none }
}

/** More than this many vanishing at once looks like a deleted calendar, not like choices, so Bloom keeps its events. */
const MANY = 5
export async function runOnce(id: string, remote: Remote, today = ymd()): Promise<void> {
  const from = addDays(today, -31), to = addDays(today, 366), look = await remote.read(from, to), link = () => device().calendar
  const events = await db.events.toArray(), masters = new Map<string, Master>(look.masters.map((m) => [m.bloomId, m])), lost: { event: EventRow }[] = [], settled = new Set(events.map((e) => e.id))
  if (link()?.id !== id) return
  const agree = (bloomId: string, m: Master, at: number) => keep(id, { known: { ...link()!.known, [bloomId]: { rid: m.rid, tag: m.tag, at } } })
  const drop = (bloomId: string) => { const { [bloomId]: _, ...known } = link()!.known; keep(id, { known, gone: link()!.gone.filter((x) => x !== bloomId) }) }
  const take = async (bloomId: string, m: Master, expected: EventRow | undefined) => {
    const p = m.plain!, now = Date.now(); let done = false
    await change(null, async (w) => { const had = await db.events.get(bloomId); if (had?.updatedAt !== expected?.updatedAt) return; done = true; await w.put('events', { ...(had ?? { courseId: null, createdAt: now }), ...p, id: bloomId, updatedAt: now }) })
    if (done) agree(bloomId, m, now)
  }
  const act = async (s: Step): Promise<void> => {
    if (link()?.id !== id) return
    if (s.do === 'agree') { const e = events.find((x) => x.id === s.id)!; agree(s.id, s.master, e.updatedAt) }
    else if (s.do === 'take') { await take(s.id, s.master, events.find((x) => x.id === s.id)) }
    else if (s.do === 'send') { const m = await remote.put(s.event, s.rid); agree(s.event.id, m, s.event.updatedAt); settled.delete(s.event.id) }
    else if (s.do === 'clear') { if (await db.events.get(s.id)) return; await remote.remove(s.rid); drop(s.id) }
    else { const m = await remote.look(s.rid, s.event.id); if (!m) lost.push({ event: s.event }); else { settled.delete(s.event.id); for (const x of settle(s.event, m, link()!.known[s.event.id])) await act(x) } }
  }
  const steps = plan(events, look.masters, link()!, today); for (const s of steps) await act(s)
  if (link()?.id !== id) return
  if (lost.length > MANY) lost.forEach((l) => drop(l.event.id))
  else if (lost.length) {
    let n = 0; await change((x: number) => (x ? (x === 1 ? `“${lost[0]!.event.title.slice(0, 40)}” was deleted in your other calendar` : `${x} events were deleted in your other calendar`) : null), async (w) => { for (const l of lost) { const had = await db.events.get(l.event.id); if (had && had.updatedAt === l.event.updatedAt) { await w.remove('events', had.id); n++ } } return n })
    lost.forEach((l) => drop(l.event.id))
  }
  if (link()?.id !== id) return
  // Removed here while this ran: not shown again as if it were someone else's.
  const now = await db.events.toArray(), off = new Set(link()!.gone), x = extras(now, [...masters.values()], look.happenings.filter((h) => !h.bloomId || !off.has(h.bloomId)), settled, from, to)
  try { localStorage.setItem(SEEN, JSON.stringify(x)) } catch { /* no room: Bloom's own events still sync */ }
  held = null; keep(id, { syncedAt: Date.now(), trouble: null })
}
let running: Promise<void> | null = null, again = false
/** Brings both sides together. Never throws: trouble is kept on the link, where Settings and Plan show it. */
export function sync(): Promise<void> {
  const c = device().calendar; if (!c) return Promise.resolve()
  const go = async () => {
    const now = device().calendar; if (now?.id !== c.id) return
    try { await runOnce(c.id, now.brand === 'apple' ? (await icloud()).apple(now.apple!) : now.brand === 'google' ? google(tokenFor(c.id)) : outlook(tokenFor(c.id))) } catch (e) { keep(c.id, { trouble: e instanceof CalendarError ? e.code : 'down' }) }
  }
  if (running) { again = true; return running }
  running = (async () => { do { again = false; await (navigator.locks ? navigator.locks.request('bloom-calendar', go) : go()) } while (again) })().finally(() => { running = null })
  return running
}
