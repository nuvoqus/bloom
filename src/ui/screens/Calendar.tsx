'use client'
import { planDay } from '../../core/plans.ts'
import { PartMark, PartName } from './Part.tsx'
import { sayParts } from '../../core/under.ts'
import { yearly } from '../../core/items.ts'
import { learntOn } from '../../core/learn.ts'
import { sayLearnt } from './Learn.tsx'
import { readOn, sayRead } from '../../core/books.ts'
import { useState } from 'react'
import type { EventRow } from '../../core/types.ts'
import { brandName, CalendarError } from '../../calendar/types.ts'
import { DayShape } from './Blocks.tsx'
import * as act from '../../core/actions.ts'
import { addDays, addMonth, fromYmd, ymd } from '../../core/dates.ts'
import { steppedOn } from '../../core/steps.ts'
import { dueText, finishedOn } from '../../core/day.ts'
import { kindById } from '../../core/kinds.ts'
import { find, itemsOn, type Item } from '../../core/study.ts'
import { minutes, run, useBloom, useDevice, type Sheet } from '../ctx.tsx'
import { Choice, Dialog } from '../parts.tsx'
import { Icon } from '../art.tsx'
import { Top } from '../Top.tsx'
import { PlanAhead } from './Deck.tsx'
import { at } from './Study.tsx'

const color = { event: '#a3c0ea', work: '#ee9db7', due: '#ee9db7', anchor: '#f3cd79', aim: '#a3d1b1', bill: '#e8c188', item: '#c3a9e6' }
export const target = (i: Item): Sheet => (i.kind === 'event' ? { kind: 'event', id: i.id } : i.kind === 'work' ? { kind: 'assessment', id: i.id } : i.kind === 'bill' ? { kind: 'page', id: 'money' } : i.kind === 'item' ? { kind: 'item', id: i.id } : { kind: 'task', id: i.id })
const says = (i: Item): string => {
  if (i.kind === 'event') return i.event.start ? at(i.event.start) + (i.event.end ? ` to ${at(i.event.end)}` : '') : 'All day'
  if (i.kind === 'bill') return i.bill.kind === 'income' ? 'Money coming in' : 'Bill'
  if (i.kind === 'item') { const w = kindById(i.item.kind)!; return w.date?.when === 'birthday' ? 'Birthday' : i.item.kind === 'moment' ? (yearly(i.item) ? 'Every year' : 'Event') : w.date?.when === 'expires' ? 'Runs out' : `${w.one}${w.date?.when === 'by' ? ' due' : ''}` }
  return i.kind === 'work' ? (i.work.kind === 'exam' ? 'Exam' : 'Assignment due') : i.kind === 'due' ? 'Due' : i.kind === 'anchor' ? 'Planned' : `Step, ${minutes(i.task.minutes)}`
}
export function ItemRow({ i, side }: { i: Item; side?: string }) {
  const { open } = useBloom()
  return <li><button className="flex min-h-12 w-full items-center gap-3 py-2 text-left" onClick={() => open(target(i))}><span aria-hidden="true" className="h-3.5 w-3.5 flex-none rounded-full" style={{ background: color[i.kind] }} />{'task' in i && <PartMark t={i.task} />}<span className="min-w-0 flex-1 break-words">{i.title}{'task' in i && <PartName t={i.task} />}</span><span className="max-w-[48%] flex-none text-right text-[15px] text-soft">{side ?? says(i)}</span></button></li>
}
/** The words beside something in Coming up: always names the day. */
export const when = (i: Item, today: string) => (i.kind === 'aim' ? planDay(i.task, today) : i.kind === 'event' ? `${i.date === today ? 'Today' : 'Tomorrow'}${i.event.start ? `, ${at(i.event.start)}` : ''}` : i.kind === 'item' && kindById(i.item.kind)!.date?.when !== 'by' ? (kindById(i.item.kind)!.date?.when === 'expires' ? dueText(i.date, today).replace('Was due', 'Ran out').replace('Due', 'Runs out') : dueText(i.date, today).replace(/^Due (today|tomorrow)$/, (_, d: string) => `${d[0]!.toUpperCase()}${d.slice(1)}`).replace('Due ', '')) : i.kind === 'work' && i.work.kind === 'exam' ? dueText(i.date, today).replace('Was due', 'Was').replace('Due today', 'Exam today').replace('Due tomorrow', 'Exam tomorrow').replace('Due', 'Exam on') : dueText(i.date, today))

/** Twelve months, with only what has a real date: deadlines, one-off events, birthdays, papers running out. */
function Year({ y, pick }: { y: number; pick: (d: string) => void }) {
  const { snap, today } = useBloom()
  return <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 12 }, (_, m) => {
    const first = `${y}-${String(m + 1).padStart(2, '0')}-01`, days = new Date(y, m + 1, 0).getDate(), list = Array.from({ length: days }, (_, n) => addDays(first, n)).flatMap((x) => itemsOn(snap, x).filter((i) => (i.kind === 'event' && !i.event.weekly) || i.kind === 'work' || i.kind === 'item' || i.kind === 'due'))
    return <button key={first} className={`card min-h-24 text-left align-top ${today.startsWith(first.slice(0, 7)) ? 'ring-2 ring-line ring-inset' : ''}`} onClick={() => pick(first)}><span className="block font-title text-lg">{fromYmd(first).toLocaleDateString('en-GB', { month: 'long' })}</span>{list.slice(0, 4).map((i) => <span key={`${i.kind}${i.id}${i.date}`} className="block text-[15px] break-words"><span className="text-soft">{Number(i.date.slice(8))}</span> {i.title}</span>)}{list.length > 4 && <span className="block text-[15px] text-soft">and {list.length - 4} more</span>}{!list.length && <span className="block text-[15px] text-soft">Open</span>}</button>
  })}</div>
}

const tint = { event: 'pink', work: 'sky', due: 'peach', anchor: 'lilac', aim: 'mint', bill: 'peach', item: 'butter' }
/** In the week, everything is a soft coloured block, so days can be told apart at a glance. The words say what the colour means. */
function WeekItem({ i }: { i: Item }) {
  const { open } = useBloom()
  return <li><button className="flex min-h-12 w-full flex-col justify-center rounded-[14px] px-3 py-1.5 text-left" style={{ background: `var(--${tint[i.kind]})` }} onClick={() => open(target(i))}><span className="break-words">{'task' in i && <><PartMark t={i.task} /> </>}{i.title}{'task' in i && <PartName t={i.task} />}</span><span className="text-[15px]">{says(i)}</span></button></li>
}
export function Calendar() {
  const cal = useDevice().calendar, { snap, today, open } = useBloom(), [day, setDay] = useState(today), view = snap.prefs.calendarView, d = fromYmd(day)
  const monday = (x: string) => addDays(x, -((fromYmd(x).getDay() + 6) % 7)), first = ymd(new Date(d.getFullYear(), d.getMonth(), 1, 12)), last = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday(day), i)), before = week.includes(today) ? week.filter((x) => x < today) : [], grid: string[] = []
  for (let x = monday(first); x <= last || grid.length % 7; x = addDays(x, 1)) grid.push(x)
  const move = (n: number) => setDay(view === 'year' ? `${d.getFullYear() + n}-01-01` : view === 'day' ? addDays(day, n) : view === 'week' ? addDays(day, 7 * n) : n > 0 ? addMonth(first) : ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12)))
  const unit = { day: 'Day', week: 'Week', month: 'Month', year: 'Year' }[view], heading = view === 'year' ? String(d.getFullYear()) : view === 'day' ? (day === today ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })) : view === 'month' ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : `${fromYmd(week[0]!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${fromYmd(week[6]!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
  const oneDay = (x: string, title: string) => { const items = itemsOn(snap, x); return (
    <section key={x} aria-label={fromYmd(x).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}>
      <div className="flex items-center justify-between"><h3 className={`text-lg ${x < today ? 'text-soft' : ''}`}>{title}</h3><button className="btn-text -mr-2.5" aria-label={`Add on ${fromYmd(x).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} onClick={() => open({ kind: 'event', id: null, date: x })}>Add</button></div>
      {items.length ? <ul className="card divide-y divide-hair py-1">{items.map((i) => <ItemRow key={`${i.kind}${i.id}`} i={i} />)}</ul> : !finishedOn(snap.tasks, x).length && !steppedOn(snap.tasks, x).length && <p className="text-soft">Nothing on this day.</p>}
      <DoneThen date={x} />
    </section>) }
  /** One day of the week as one row, so an empty day takes no more room than its name. */
  const line = (x: string) => { const items = itemsOn(snap, x), f = fromYmd(x), full = f.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); return (
    <li key={x} aria-label={full} className="flex items-start gap-3 py-1">
      <div className={`flex w-11 flex-none flex-col items-center rounded-2xl py-1 leading-tight ${x === today ? 'bg-accent text-bg' : ''}`}><span className="text-[15px]">{f.toLocaleDateString('en-GB', { weekday: 'short' })}</span><span className="font-title text-xl">{f.getDate()}</span></div>
      <div className="min-w-0 flex-1">{items.length ? <ul className="flex flex-col gap-1.5">{items.map((i) => <WeekItem key={`${i.kind}${i.id}`} i={i} />)}</ul> : (x >= today || (!finishedOn(snap.tasks, x).length && !steppedOn(snap.tasks, x).length && !readOn(snap, x).length)) && <p className="flex min-h-12 items-center text-soft">{x < today ? '' : 'Free'}</p>}<DoneThen date={x} /></div>
      <button className="btn-text min-w-11 flex-none text-2xl" aria-label={`Add on ${full}`} onClick={() => open({ kind: 'event', id: null, date: x })}>+</button>
    </li>) }
  return (
    <>
      <Top title="Plan" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Show" className="flex rounded-2xl bg-rest p-1">{(['day', 'week', 'month', 'year'] as const).map((v) => <button key={v} aria-pressed={view === v} className={`min-h-11 rounded-xl px-[clamp(8px,3vw,16px)] ${view === v ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => run(act.setCalendarView(v))}>{{ day: 'Day', week: 'Week', month: 'Month', year: 'Year' }[v]}</button>)}</div>
        <div className="flex"><button className="btn btn-main" aria-label="Add to the calendar" onClick={() => open({ kind: 'event', id: null, date: view === 'week' && week.includes(today) ? today : day })}>Add</button></div>
      </div>
      <div className="flex items-center justify-between gap-1"><h2 className="text-xl" aria-live="polite">{heading}</h2><div className="flex flex-none"><button className="btn-text min-w-11 text-xl" aria-label={`${unit} before`} onClick={() => move(-1)}>‹</button><button className="btn-text" onClick={() => setDay(today)}>Today</button><button className="btn-text min-w-11 text-xl" aria-label={`${unit} after`} onClick={() => move(1)}>›</button></div></div>
      {((view === 'day' && day === today) || (view === 'week' && week.includes(today))) && <DayShape offer />}
      {view === 'day' ? oneDay(day, d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) : view === 'week' ? <>
        {before.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Earlier this week</summary><ul className="card divide-y divide-hair py-1">{before.map(line)}</ul></details>}
        <ul className="card divide-y divide-hair py-1">{week.filter((x) => !before.includes(x)).map(line)}</ul>
      </> : view === 'year' ? <Year y={d.getFullYear()} pick={(x) => { setDay(x); void run(act.setCalendarView('month')) }} /> : <div className="columns">
        <div><div className="card px-2">
          <div aria-hidden="true" className="grid grid-cols-7 text-center text-[15px] text-soft">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className="grid grid-cols-7">{grid.map((x) => { const items = itemsOn(snap, x), on = x === day; return (
            <button key={x} aria-pressed={on} aria-label={`${fromYmd(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${x === today ? ', today' : ''}, ${items.length === 1 ? '1 thing' : `${items.length} things`}`} onClick={() => setDay(x)}
              className={`flex min-h-13 flex-col items-center gap-1 rounded-2xl pt-2 ${on ? 'btn-on' : x === today ? 'font-extrabold ring-2 ring-line ring-inset' : x.slice(0, 7) !== day.slice(0, 7) ? 'text-soft' : ''}`}>{Number(x.slice(8))}<span className="flex h-2 gap-0.5">{items.slice(0, 3).map((i) => <span key={`${i.kind}${i.id}`} className="h-2 w-2 rounded-full" style={{ background: color[i.kind] }} />)}</span></button>) })}</div>
        </div></div>
        <div>{oneDay(day, fromYmd(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
      </div>}
      <PlanAhead />
      {cal?.trouble && !['offline', 'busy', 'down'].includes(cal.trouble) && <p role="status">{new CalendarError(cal.trouble).message} <a className="underline" href="#settings/calendar">Open calendar settings</a></p>}
      <p className="text-[15px] text-soft">Planned steps are only a plan. Moving or missing one is fine.</p>
    </>
  )
}

/** What was finished that day, so a day gone by is not only what was planned. */
function DoneThen({ date }: { date: string }) {
  const { snap, open } = useBloom(), list = finishedOn(snap.tasks, date), part = steppedOn(snap.tasks, date), read = readOn(snap, date), learnt = learntOn(snap.courses, date); if (!list.length && !part.length && !read.length && !learnt.length) return null
  return <ul aria-label="Done" className="mt-1.5 flex flex-wrap gap-1.5">{list.map((t) => <li key={t.id} className="max-w-full"><button aria-label={`${t.title}, done`} className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest px-3 py-1 text-left" onClick={() => open({ kind: 'task', id: t.id })}><span className="flex-none text-accent"><Icon name="check" size={18} bold /></span><span className="min-w-0 break-words">{t.title}</span></button></li>)}{part.map(({ task: t, steps }) => <li key={t.id} className="max-w-full"><button aria-label={`${sayParts(steps)}, done, part of ${t.title}`} className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest px-3 py-1 text-left" onClick={() => open({ kind: 'task', id: t.id })}><span className="flex-none text-accent"><Icon name="check" size={18} bold /></span><span className="min-w-0 break-words">{sayParts(steps)}<span className="block text-[15px] text-soft">{t.title}</span></span></button></li>)}{read.map((r) => <li key={r.book.id} className="max-w-full"><button aria-label={`${sayRead(r)}, done`} className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest px-3 py-1 text-left" onClick={() => open({ kind: 'item', id: r.book.id })}><span className="flex-none text-accent"><Icon name="book" size={18} /></span><span className="min-w-0 break-words">{sayRead(r)}</span></button></li>)}{learnt.map((x) => <li key={x.key} className="max-w-full"><button aria-label={`${sayLearnt(x)}, done`} className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest px-3 py-1 text-left" onClick={() => open({ kind: 'course', id: x.course.id })}><span className="flex-none text-accent"><Icon name="book" size={18} /></span><span className="min-w-0 break-words">{x.text}</span></button></li>)}</ul>
}
/** Something from the person's other calendar. It is changed there, so Bloom can never spoil it. */
function OutSheet({ e }: { e: EventRow }) {
  const { open } = useBloom(), cal = useDevice().calendar, name = cal ? brandName(cal.brand) : 'your calendar'
  return (
    <Dialog title={e.title} onClose={() => open(null)}>
      <p>{fromYmd(e.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}{e.start ? `, ${at(e.start)}${e.end ? ` to ${at(e.end)}` : ''}` : ', all day'}</p>
      {e.out!.where && <p className="break-words">{e.out!.where}</p>}{e.note && <p className="break-words whitespace-pre-wrap">{e.note}</p>}
      <p className="text-[15px] text-soft">From {name}. Change it there and it changes here.</p>
      {e.out!.link && <a className="btn btn-soft self-start" href={e.out!.link} target="_blank" rel="noreferrer">Open in {name}</a>}
    </Dialog>
  )
}
export function EventSheet(p: { id: string | null; date?: string; courseId?: string }) {
  const { snap } = useBloom(), e = snap.events.find((x) => x.id === p.id)
  return e?.out ? <OutSheet e={e} /> : <OwnSheet {...p} />
}
function OwnSheet({ id, date, courseId }: { id: string | null; date?: string; courseId?: string }) {
  const { snap, today, open } = useBloom(), cal = useDevice().calendar, e = snap.events.find((x) => x.id === id)
  const [f, set] = useState<act.EventEdit>(() => (e ? { title: e.title, date: e.date, start: e.start, end: e.end, weekly: e.weekly, until: e.until, courseId: e.courseId, note: e.note, leave: e.leave ?? null } : { title: '', date: date ?? today, start: null, end: null, weekly: !!courseId, until: null, courseId: courseId ?? null, note: '', leave: null }))
  const bad = !!f.start && !!f.end && f.end <= f.start
  const field = (label: string, el: React.ReactNode) => <label className="flex min-w-0 flex-col gap-1.5"><span className="font-title text-lg">{label}</span>{el}</label>
  return (
    <Dialog title={e ? 'In your calendar' : 'Add to the calendar'} onClose={() => open(null)}>
      <form className="flex flex-col gap-4" onSubmit={(x) => { x.preventDefault(); if (!bad && f.title.trim() && f.date) void run(act.saveEvent(id, f)).then((ok) => ok && open(null)) }}>
        {field('What is it?', <input className="field" required maxLength={200} placeholder="Lecture, dentist, dinner" value={f.title} onChange={(x) => set({ ...f, title: x.target.value })} />)}
        {field('Which day?', <input type="date" required className="field" value={f.date} onChange={(x) => set({ ...f, date: x.target.value })} />)}
        <div className="grid grid-cols-2 gap-3">{field('From', <input type="time" className="field" value={f.start ?? ''} onChange={(x) => set({ ...f, start: x.target.value || null })} />)}{field('To', <input type="time" className="field" value={f.end ?? ''} disabled={!f.start} onChange={(x) => set({ ...f, end: x.target.value || null })} />)}</div>
        {bad && <p role="alert">The end is before the start.</p>}
        {f.start && field('Time to get ready and get there', <select className="field" value={f.leave ?? 0} onChange={(x) => set({ ...f, leave: Number(x.target.value) || null })}>{[...new Set([0, 10, 15, 20, 30, 45, 60, 90, 120, f.leave ?? 0])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n ? minutes(n) : 'None'}</option>)}</select>)}
        <Choice label="How often?" value={f.weekly ? 'weekly' : 'once'} options={[{ value: 'once', label: 'Once' }, { value: 'weekly', label: 'Every week' }]} onPick={(v) => set({ ...f, weekly: v === 'weekly' })} />
        {f.weekly && field('Until, if you know', <input type="date" className="field" min={f.date} value={f.until ?? ''} onChange={(x) => set({ ...f, until: x.target.value || null })} />)}
        {snap.courses.length > 0 && field('For a course?', <select className="field" value={f.courseId ?? ''} onChange={(x) => set({ ...f, courseId: x.target.value || null })}><option value="">No</option>{snap.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>)}
        {field('Notes', <textarea className="field" rows={2} maxLength={2000} placeholder="Room, link, what to bring" value={f.note} onChange={(x) => set({ ...f, note: x.target.value })} />)}
        {cal && <p className="text-[15px] text-soft">Also kept in {brandName(cal.brand)}.</p>}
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
      <p role="status" className="text-soft">{!q.trim() ? 'Finished and archived things are here too.' : list.length === 0 ? 'Nothing with those words.' : list.length === 1 ? '1 found' : `${list.length} found`}</p>
      {list.length > 0 && <ul className="card divide-y divide-hair py-1">{list.map((r) => <li key={r.kind + r.id + r.title}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: r.kind, id: r.id })}><span className="min-w-0 break-words">{r.title}</span><span className="flex-none text-[15px] text-soft">{r.about}</span></button></li>)}</ul>}
    </Dialog>
  )
}
