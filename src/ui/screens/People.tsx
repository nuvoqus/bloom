'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { daysBetween, fromYmd } from '../../core/dates.ts'
import { type Day, daysAhead, daysOf, faceOf, isBirthday, MOMENTS, readMoment, sayMoment } from '../../core/people.ts'
import type { Item } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { Choice, Field } from '../parts.tsx'

const day = (d: string, today: string) => fromYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
const ahead = (d: string, today: string) => { const n = daysBetween(today, d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 60 ? `In ${n} days` : '' }
const says = (d: Day, today: string) => [d.next ? ahead(d.next, today) : 'It has been', day(d.next ?? d.date, today), d.year && 'every year'].filter(Boolean).join(', ')
const Face = ({ what }: { what: string }) => <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-rest text-xl leading-none">{faceOf(what)}</span>
const OWN = 'Something else'

/** What, when and how often. With `name` it also asks who it is for. */
function EventForm({ who, at, done }: { who: Item | null; at?: Day; done: (id?: string) => void }) {
  const { snap } = useBloom(), names = snap.items.filter((i) => i.kind === 'person'), [name, setName] = useState(''), is = at && MOMENTS.find((m) => m.what === at.what), [pick, setPick] = useState(at ? is?.what ?? OWN : ''), [own, setOwn] = useState(at && !is ? at.what : ''), [date, setDate] = useState(at?.date ?? ''), [year, setYear] = useState(at?.year ?? false), busy = useRef(false)
  const p = who ?? names.find((x) => x.title.trim().toLowerCase() === name.trim().toLowerCase()), born = !!p?.date && !(at && at.id === null), choices = [...MOMENTS.filter((m) => !(born && m.what === 'Birthday')).map((m) => ({ value: m.what, label: `${m.face} ${m.what}` })), { value: OWN, label: OWN }]
  const what = pick === OWN ? own.trim() : pick, birthday = isBirthday(what) && !born, ok = !!what && /^[12]\d{3}-/.test(date) && (!!who || !!name.trim())
  const save = async () => { if (!ok || busy.current) return; busy.current = true; try { let id: string | undefined; if (await run(act.saveDay({ who: who ? { id: who.id } : { name: name.trim() }, ...(at && { row: at.id }), what, date, year: birthday || year }).then((x) => { id = x ?? undefined }))) done(id) } finally { busy.current = false } }
  return (
    <form className="flex flex-col gap-4 py-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
      {!who && <Field label="Who is it for?"><input className="field" list="people-names" maxLength={200} placeholder="A name" value={name} onChange={(e) => setName(e.target.value)} /><datalist id="people-names">{names.map((n) => <option key={n.id} value={n.title} />)}</datalist></Field>}
      <Choice label="What is it?" value={pick} options={choices} onPick={(v) => { setPick(v); setYear(MOMENTS.find((m) => m.what === v)?.year ?? false) }} />
      {pick === OWN && <input className="field" aria-label="In your words" placeholder="In your words" maxLength={80} value={own} onChange={(e) => setOwn(e.target.value)} />}
      <Field label="Which day?"><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {pick && !birthday && <Choice label="How often?" value={year ? 'year' : 'once'} options={[{ value: 'once', label: 'Just once' }, { value: 'year', label: 'Every year' }]} onPick={(v) => setYear(v === 'year')} />}
      <div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={!ok}>{at ? 'Save' : 'Add the event'}</button>{at && <button type="button" className="btn btn-soft" onClick={() => void run(act.removeDay(who!.id, at.id)).then((x) => { if (x) done() })}>Delete event</button>}<button type="button" className="btn-text" onClick={() => done()}>Never mind</button></div>
    </form>
  )
}
/** Every day that matters to one person, in their sheet. */
export function PersonDays({ i }: { i: Item }) {
  const { snap, today } = useBloom(), list = daysOf(i, snap.items, today), [at, edit] = useState<string | null>(null), key = (d: Day) => d.id ?? 'birthday'
  return (
    <section aria-label="Events"><h3 className="text-lg">Events</h3>
      {list.length > 0 && <ul className="card mt-1.5 divide-y divide-hair py-1">{list.map((d) => <li key={key(d)}><button type="button" aria-expanded={at === key(d)} className="flex min-h-14 w-full items-center gap-3 py-1.5 text-left" onClick={() => edit(at === key(d) ? null : key(d))}><Face what={d.what} /><span className="min-w-0 flex-1 break-words"><span className={d.next ? 'font-extrabold' : ''}>{d.what}</span><span className="block text-[15px] text-soft">{says(d, today)}</span></span></button>{at === key(d) && <EventForm who={i} at={d} done={() => edit(null)} />}</li>)}</ul>}
      {at === 'new' ? <div className="card mt-2"><EventForm who={i} done={() => edit(null)} /></div> : <button type="button" className="btn btn-soft mt-2" onClick={() => edit('new')}>Add an event</button>}
    </section>
  )
}
/** An event that was written as a name. Offered, never done by itself. */
export function AsEvent({ i, title, first, then }: { i: Item; title: string; first: () => Promise<boolean>; then: (id: string) => void }) {
  const m = readMoment(title), [date, set] = useState(i.date ?? ''); if (!m) return null
  const go = async () => { if (!(await first())) return; let to = i.id; if (await run(act.splitPerson(i.id, date).then((x) => { to = x }))) then(to) }
  return <section aria-label="Is this an event?" className="card pop-in flex flex-col gap-3"><div className="flex items-center gap-3"><Face what={m.what} /><p className="min-w-0 break-words"><b className="font-extrabold">Is this an event?</b> Bloom can keep {m.name} as the person, with {isBirthday(m.what) ? 'the birthday' : m.what.toLowerCase()} on this day.</p></div><input type="date" className="field" aria-label="Day of the event" value={date} onChange={(e) => set(e.target.value)} /><button type="button" className="btn btn-main self-start" disabled={!/^[12]\d{3}-/.test(date)} onClick={() => void go()}>Yes, make it an event</button></section>
}
/** What is ahead for everyone, at the top of People. */
export function PeopleDays() {
  const { snap, today, open } = useBloom(), list = daysAhead(snap.items, today), [adding, add] = useState(false), [most, more] = useState(5)
  return (
    <section aria-labelledby="people-days" className="flex flex-col gap-2"><h2 id="people-days" className="text-xl">Coming up</h2>
      {list.length > 0 ? <ul className="card divide-y divide-hair py-1">{list.slice(0, most).map((d) => <li key={`${d.who.id}/${d.id}`}><button className="flex min-h-14 w-full items-center gap-3 py-1.5 text-left" onClick={() => open({ kind: 'item', id: d.who.id })}><Face what={d.what} /><span className="min-w-0 flex-1 break-words"><span className="font-extrabold">{sayMoment(d.who.title, d.what)}</span><span className="block text-[15px] text-soft">{says(d, today)}</span></span></button></li>)}</ul> : !adding && <p className="text-soft">Birthdays, graduations, weddings: any day that matters to someone.</p>}
      {list.length > most && <button className="btn-text -ml-2.5 self-start" onClick={() => more(most + 20)}>Show more</button>}
      {adding ? <div className="card"><EventForm who={null} done={() => add(false)} /></div> : <button className="btn btn-soft self-start" onClick={() => add(true)}>Add an event</button>}
    </section>
  )
}
