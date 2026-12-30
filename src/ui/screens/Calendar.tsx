'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { addDays, addMonth, fromYmd, ymd } from '../../core/dates.ts'
import { dueText } from '../../core/day.ts'
import { find, itemsOn, type Item } from '../../core/study.ts'
import { minutes, run, useBloom, type Sheet } from '../ctx.tsx'
import { Choice, Dialog } from '../parts.tsx'
import { at } from './Study.tsx'

const color = { event: '#a3c0ea', work: '#ee9db7', due: '#ee9db7', anchor: '#f3cd79', aim: '#a3d1b1', bill: '#e8c188' }
export const target = (i: Item): Sheet => (i.kind === 'event' ? { kind: 'event', id: i.id } : i.kind === 'work' ? { kind: 'assessment', id: i.id } : i.kind === 'bill' ? { kind: 'page', id: 'money' } : { kind: 'task', id: i.id })
const says = (i: Item): string => {
  if (i.kind === 'event') return i.event.start ? at(i.event.start) + (i.event.end ? ` to ${at(i.event.end)}` : '') : 'All day'
  if (i.kind === 'bill') return i.bill.kind === 'income' ? 'Money coming in' : 'Bill'
  return i.kind === 'work' ? (i.work.kind === 'exam' ? 'Exam' : 'Assignment due') : i.kind === 'due' ? 'Due' : i.kind === 'anchor' ? 'Anchor' : `Step, ${minutes(i.task.minutes)}`
}
export function ItemRow({ i, side }: { i: Item; side?: string }) {
  const { open } = useBloom()
  return <li><button className="flex min-h-12 w-full items-center gap-3 py-2 text-left" onClick={() => open(target(i))}><span aria-hidden="true" className="h-3.5 w-3.5 flex-none rounded-full" style={{ background: color[i.kind] }} /><span className="min-w-0 flex-1 break-words">{i.title}</span><span className="max-w-[48%] flex-none text-right text-[15px] text-soft">{side ?? says(i)}</span></button></li>
}
/** The words beside something in Coming up: always names the day. */
export const when = (i: Item, today: string) => (i.kind === 'event' ? `${i.date === today ? 'Today' : 'Tomorrow'}${i.event.start ? `, ${at(i.event.start)}` : ''}` : i.kind === 'work' && i.work.kind === 'exam' ? dueText(i.date, today).replace('Was due', 'Was').replace('Due today', 'Exam today').replace('Due tomorrow', 'Exam tomorrow').replace('Due', 'Exam on') : dueText(i.date, today))

export function Calendar() {
  const { snap, today, open } = useBloom(), [day, setDay] = useState(today), view = snap.prefs.calendarView, d = fromYmd(day)
  const monday = (x: string) => addDays(x, -((fromYmd(x).getDay() + 6) % 7)), first = ymd(new Date(d.getFullYear(), d.getMonth(), 1, 12)), last = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday(day), i)), before = week.includes(today) ? week.filter((x) => x < today) : [], grid: string[] = []
  for (let x = monday(first); x <= last || grid.length % 7; x = addDays(x, 1)) grid.push(x)
  const move = (n: number) => setDay(view === 'week' ? addDays(day, 7 * n) : n > 0 ? addMonth(first) : ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12)))
  const heading = view === 'month' ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : `${fromYmd(week[0]!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${fromYmd(week[6]!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
  const oneDay = (x: string, title?: string) => { const items = itemsOn(snap, x); return (
    <section key={x} aria-label={fromYmd(x).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <div className="flex items-center justify-between"><h3 className={`text-lg ${x < today ? 'text-soft' : ''}`}>{title ?? fromYmd(x).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric' })}{x === today && !title ? ', today' : ''}</h3><button className="btn-text -mr-2.5" aria-label={`Add on ${fromYmd(x).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} onClick={() => open({ kind: 'event', id: null, date: x })}>Add</button></div>
      {items.length ? <ul className="card divide-y divide-rest py-1">{items.map((i) => <ItemRow key={`${i.kind}${i.id}`} i={i} />)}</ul> : title ? <p className="text-soft">Nothing on this day.</p> : null}
    </section>) }
  return (
    <>
      <header className="flex items-center justify-between gap-2"><h1 className="text-[34px]">Calendar</h1><button className="btn btn-soft" onClick={() => open({ kind: 'search' })}>Search</button></header>
      <Choice label="Show" value={view} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} onPick={(v) => run(act.setCalendarView(v))} />
      <div className="flex items-center justify-between gap-1"><h2 className="text-xl" aria-live="polite">{heading}</h2><div className="flex flex-none"><button className="btn-text min-w-11 text-xl no-underline" aria-label={`${view === 'week' ? 'Week' : 'Month'} before`} onClick={() => move(-1)}>‹</button><button className="btn-text" onClick={() => setDay(today)}>Today</button><button className="btn-text min-w-11 text-xl no-underline" aria-label={`${view === 'week' ? 'Week' : 'Month'} after`} onClick={() => move(1)}>›</button></div></div>
      {view === 'week' ? <>
        {before.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Earlier this week</summary><div className="mt-1 flex flex-col gap-3">{before.map((x) => oneDay(x))}</div></details>}
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-x-10">{week.filter((x) => !before.includes(x)).map((x) => oneDay(x))}</div>
      </> : <div className="columns">
        <div><div className="card px-2">
          <div aria-hidden="true" className="grid grid-cols-7 text-center text-[15px] text-soft">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className="grid grid-cols-7">{grid.map((x) => { const items = itemsOn(snap, x), on = x === day; return (
            <button key={x} aria-pressed={on} aria-label={`${fromYmd(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${x === today ? ', today' : ''}, ${items.length === 1 ? '1 thing' : `${items.length} things`}`} onClick={() => setDay(x)}
              className={`flex min-h-13 flex-col items-center gap-1 rounded-2xl pt-2 ${on ? 'btn-on' : x === today ? 'font-extrabold ring-2 ring-line ring-inset' : x.slice(0, 7) !== day.slice(0, 7) ? 'text-soft' : ''}`}>{Number(x.slice(8))}<span className="flex h-2 gap-0.5">{items.slice(0, 3).map((i) => <span key={`${i.kind}${i.id}`} className="h-2 w-2 rounded-full" style={{ background: color[i.kind] }} />)}</span></button>) })}</div>
        </div></div>
        <div>{oneDay(day, fromYmd(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
      </div>}
      <p className="text-[15px] text-soft">Planned steps are only a plan. Moving or missing one is fine.</p>
    </>
  )
}

export function EventSheet({ id, date, courseId }: { id: string | null; date?: string; courseId?: string }) {
  const { snap, today, open } = useBloom(), e = snap.events.find((x) => x.id === id)
  const [f, set] = useState<act.EventEdit>(() => (e ? { title: e.title, date: e.date, start: e.start, end: e.end, weekly: e.weekly, until: e.until, courseId: e.courseId, note: e.note } : { title: '', date: date ?? today, start: null, end: null, weekly: !!courseId, until: null, courseId: courseId ?? null, note: '' }))
  const bad = !!f.start && !!f.end && f.end <= f.start
  const field = (label: string, el: React.ReactNode) => <label className="flex min-w-0 flex-col gap-1.5"><span className="font-title text-lg">{label}</span>{el}</label>
  return (
    <Dialog title={e ? 'In your calendar' : 'Add to the calendar'} onClose={() => open(null)}>
      <form className="flex flex-col gap-4" onSubmit={(x) => { x.preventDefault(); if (!bad && f.title.trim() && f.date) void run(act.saveEvent(id, f)).then((ok) => ok && open(null)) }}>
        {field('What is it?', <input className="field" required maxLength={200} placeholder="Lecture, dentist, dinner" value={f.title} onChange={(x) => set({ ...f, title: x.target.value })} />)}
        {field('Which day?', <input type="date" required className="field" value={f.date} onChange={(x) => set({ ...f, date: x.target.value })} />)}
        <div className="grid grid-cols-2 gap-3">{field('From', <input type="time" className="field" value={f.start ?? ''} onChange={(x) => set({ ...f, start: x.target.value || null })} />)}{field('To', <input type="time" className="field" value={f.end ?? ''} disabled={!f.start} onChange={(x) => set({ ...f, end: x.target.value || null })} />)}</div>
        {bad && <p role="alert">The end is before the start.</p>}
        <Choice label="How often?" value={f.weekly ? 'weekly' : 'once'} options={[{ value: 'once', label: 'Once' }, { value: 'weekly', label: 'Every week' }]} onPick={(v) => set({ ...f, weekly: v === 'weekly' })} />
        {f.weekly && field('Until, if you know', <input type="date" className="field" min={f.date} value={f.until ?? ''} onChange={(x) => set({ ...f, until: x.target.value || null })} />)}
        {snap.courses.length > 0 && field('For a module?', <select className="field" value={f.courseId ?? ''} onChange={(x) => set({ ...f, courseId: x.target.value || null })}><option value="">No</option>{snap.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>)}
        {field('Notes', <textarea className="field" rows={2} maxLength={2000} placeholder="Room, link, what to bring" value={f.note} onChange={(x) => set({ ...f, note: x.target.value })} />)}
        {e?.weekly && <p className="text-[15px] text-soft">This changes every week of it.</p>}
        <div className="flex flex-wrap gap-2.5"><button className="btn btn-main">{e ? 'Save' : 'Add it'}</button>{e && <button type="button" className="btn-text" onClick={() => run(act.removeEvent(e.id)).then(() => open(null))}>Remove</button>}</div>
      </form>
    </Dialog>
  )
}

export function SearchSheet() {
  const { snap, open } = useBloom(), [q, set] = useState(''), list = find(snap, q)
  return (
    <Dialog title="Search" onClose={() => open(null)}>
      <input type="search" autoFocus aria-label="Find anything you saved" placeholder="Any word you remember" className="field" value={q} onChange={(e) => set(e.target.value)} />
      <p role="status" className="text-soft">{!q.trim() ? 'Finished and let-go things are here too.' : list.length === 0 ? 'Nothing with those words.' : list.length === 1 ? '1 found' : `${list.length} found`}</p>
      {list.length > 0 && <ul className="card divide-y divide-rest py-1">{list.map((r) => <li key={r.kind + r.id + r.title}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: r.kind, id: r.id })}><span className="min-w-0 break-words">{r.title}</span><span className="flex-none text-[15px] text-soft">{r.about}</span></button></li>)}</ul>}
    </Dialog>
  )
}
