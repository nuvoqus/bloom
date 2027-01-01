'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { habitDone, reads, tickedByBook } from '../../core/books.ts'
import { dayWords } from '../../core/dates.ts'
import { setDevice } from '../../core/device.ts'
import { alarmTimes, byPart, countOf, countOn, COUNT_MAX, doneOn, faceOf, FACES, guess, onlyFace, type Part, PARTS, pieceOf, ROUTINES, sumOf, timeFor, unitFor } from '../../core/habits.ts'
import { alarmFile } from '../../core/health.ts'
import { ticked } from '../../core/items.ts'
import type { Item } from '../../core/types.ts'
import { Icon, Plants } from '../art.tsx'
import { chime, readySound } from '../chime.ts'
import { clock, minutes, run, useBloom, useDevice } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Choice, DayBack, Field, Fold, Switch } from '../parts.tsx'
import { celebrate } from '../Sky.tsx'
import { TopBack } from '../Top.tsx'
import { FromBook } from './Reading.tsx'
import { nameOf } from './Space.tsx'

const grown = (n: number) => (n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 20 ? 3 : 4)
export const Face = ({ i, size = 26 }: { i: Pick<Item, 'title' | 'fields'>; size?: number }) => <span aria-hidden="true" className="leading-none" style={{ fontSize: size }}>{faceOf(i)}</span>

/** One that is counted: each tap fills the next glass, or adds pages. */
export function Counter({ i, onOpen, date }: { i: Item; onOpen?: () => void; /** A day gone by. */ date?: string }) {
  const { snap, today: now } = useBloom(), today = date ?? now, c = countOf(i)!, n = countOn(snap.ticks, i.id, today), few = !!c.goal && c.goal <= 12, all = sumOf(snap.ticks, i.id), piece = pieceOf(i), name = nameOf(i), [edit, setEdit] = useState<string | null>(null)
  const add = (by: number) => { readySound(); void run(act.addCount(i.id, by, today)).then((ok) => { if (ok && c.goal && n < c.goal && n + by >= c.goal) celebrate() }) }
  const save = () => void run(act.setCount(i.id, Number(edit), today)).then((ok) => { if (ok) setEdit(null) }), said = `${n}${c.goal ? ` of ${c.goal}` : ''} ${unitFor(c.unit, c.goal ?? n)}`
  return (
    <div className="card flex flex-col gap-2" role="group" aria-label={name}>
      <div className="flex items-center gap-2.5"><Face i={i} /><p className="min-w-0 flex-1">{onOpen ? <button className="block min-h-11 max-w-full text-left font-extrabold break-words" onClick={onOpen}>{name}</button> : <span className="block font-extrabold break-words">{name}</span>}</p><p role="status" className="flex-none text-right text-[15px] text-soft">{said}</p></div>
      {(few || n > 0) && <button aria-hidden="true" tabIndex={-1} onClick={() => add(1)} className="grid justify-items-start gap-y-1 rounded-2xl text-[min(26px,7vw)] leading-tight" style={{ gridTemplateColumns: `repeat(${c.goal === 8 || !few ? 8 : 6}, minmax(0, 1fr))` }}>{Array.from({ length: few ? Math.max(c.goal!, Math.min(n, 16)) : Math.min(n, 12) }, (_, k) => <span key={`${k}${k < n}`} className={k < n ? 'pop' : 'opacity-25 grayscale'}>{piece}</span>)}{!few && n > 12 && <span className="col-span-3 self-center font-body text-[15px] text-soft">and {n - 12} more</span>}</button>}
      {c.goal && !few && <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (n / c.goal) * 100)}%` }} /></div>}
      {edit !== null ? <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (/^\d+$/.test(edit)) save() }}><input className="field" autoFocus inputMode="numeric" maxLength={4} aria-label={`${c.unit} ${dayWords(today, now)}`} value={edit} onFocus={(e) => e.target.select()} onChange={(e) => setEdit(e.target.value.trim())} /><button className="btn btn-main flex-none" disabled={!/^\d+$/.test(edit)}>Save</button></form>
        : <div className="flex flex-wrap items-center gap-2">{few ? <><button className="btn btn-go flex-1" aria-label={`Add a ${unitFor(c.unit, 1)}: ${name}`} onClick={() => add(1)}>+ 1 {unitFor(c.unit, 1)}</button><button className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label={`Take one back: ${name}`} disabled={!n} onClick={() => run(act.addCount(i.id, -1, today))}>−</button></>
          : <>{[1, 5, 10].map((by) => <button key={by} className="btn btn-soft min-w-0 flex-1 px-1" aria-label={`Add ${by}: ${name}`} onClick={() => add(by)}>+{by}</button>)}<button className="btn btn-soft flex-none px-3" aria-label={`Type how many: ${name}`} onClick={() => setEdit(String(n))}>Type</button></>}</div>}
      {reads(i) && <FromBook date={today} />}
      {!c.goal && all > n && <p className="text-[15px] text-soft">{all} {unitFor(c.unit, all)} so far</p>}
    </div>
  )
}
function Tap({ i }: { i: Item }) {
  const { snap, today, go } = useBloom(), book = tickedByBook(i, snap, today), on = book || ticked(snap, i.id, today)
  return <button aria-pressed={on} aria-label={`${nameOf(i)}: ${book ? 'done today, from your books' : on ? 'done today' : 'I did it'}`} onClick={() => (book ? go('life', 'reading') : run(act.tick(i.id)))} className={`card flex h-full min-h-24 w-full flex-col items-center gap-1 px-1.5 text-center ${on ? 'bg-deep! text-on-deep' : ''}`}><span key={String(on)} className={`relative grid size-11 place-items-center rounded-full bg-rest ${on ? 'pop' : ''}`}><Face i={i} />{on && <span className="absolute -right-1.5 -bottom-1 grid size-6 place-items-center rounded-full bg-accent text-bg"><Icon name="check" size={16} bold /></span>}</span><span className="line-clamp-2 max-w-full text-[15px] leading-tight break-words">{nameOf(i)}</span></button>
}
/** On Today: a tap each, with the part of the day that fits the hour first. */
export function HabitTaps() {
  const { snap, now } = useBloom(), groups = byPart(snap.items, new Date(now).getHours())
  return <div className="mt-2 flex flex-col gap-3">{groups.map((g) => { const num = g.list.filter((i) => countOf(i)), plain = g.list.filter((i) => !countOf(i)); return <div key={g.id} className="flex flex-col gap-2">{(groups.length > 1 || g.id) && <h3 className="text-[15px] font-normal text-soft">{g.name}</h3>}{num.map((i) => <Counter key={i.id} i={i} />)}{plain.length > 0 && <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{plain.map((i) => <li key={i.id}><Tap i={i} /></li>)}</ul>}</div> })}</div>
}
/** The small row on the habits tile: clear once done, pale until then. */
export const HabitDots = ({ list }: { list: Item[] }) => { const { snap, today } = useBloom(); return <><span className="sr-only">{list.filter((i) => habitDone(i, snap, today)).length} of {list.length} done</span><span aria-hidden="true" className="flex flex-wrap gap-1.5">{list.slice(0, 6).map((i) => { const on = habitDone(i, snap, today); return <i key={`${i.id}${on}`} className={`grid size-8 place-items-center rounded-full bg-card not-italic ${on ? 'pop outline-2 outline-accent' : 'opacity-60'}`}><Face i={i} size={18} /></i> })}</span></> }

type F = Record<string, string>
const GAPS = [60, 90, 120, 180]
/** Picture, counting, reminders and part of the day. Everything starts from the name, so it can all be left alone. */
export function HabitSetup({ title, fields: f, set }: { title: string; fields: F; set: (p: F) => void }) {
  const [faces, setFaces] = useState(false), g = guess(title), face = faceOf({ title, fields: f }), unit = f.unit ?? '', list = [...new Set([g.emoji, ...FACES])], [own, setOwn] = useState(unit)
  const count = (on: boolean) => { const u = on ? g.unit ?? 'times' : ''; setOwn(u); set({ unit: u, goal: on ? String(g.goal ?? '') : '', remind: on ? String(g.remind ?? '') : '' }) }
  return (
    <div className="flex flex-col gap-4">
      <div><p className="font-title text-lg">Picture</p><div className="mt-1 flex items-center gap-3"><span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-full bg-rest text-[30px] leading-none">{face}</span><button type="button" className="btn btn-soft" aria-expanded={faces} onClick={() => setFaces(!faces)}>{faces ? 'Keep this one' : 'Change the picture'}</button></div>
        {faces && <div className="mt-2 flex flex-col gap-2"><div role="group" aria-label="Pictures" className="grid grid-cols-6 gap-1.5">{list.map((x) => <button key={x} type="button" aria-label={`Picture ${x}`} aria-pressed={x === face} className={`grid min-h-11 place-items-center rounded-2xl text-[24px] leading-none ${x === face ? 'btn-on' : 'bg-rest'}`} onClick={() => set({ emoji: x })}>{x}</button>)}</div><Field label="Or any emoji from your keyboard"><input className="field" maxLength={20} value={f.emoji ?? ''} onChange={(e) => set({ emoji: onlyFace(e.target.value) })} /></Field></div>}</div>
      <Choice label="How do you track it?" value={unit ? 'count' : 'tick'} options={[{ value: 'tick', label: 'One tap a day' }, { value: 'count', label: 'Count it' }]} onPick={(v) => { if ((v === 'count') !== !!unit) count(v === 'count') }} />
      {unit && <>
        <div className="grid grid-cols-2 gap-3"><Field label="Count what?"><input className="field" maxLength={20} placeholder="glasses" value={own} onChange={(e) => { setOwn(e.target.value); if (e.target.value.trim()) set({ unit: e.target.value.trim() }) }} onBlur={() => { if (!own.trim()) setOwn(unit) }} /></Field><Field label="Goal a day"><input className="field" inputMode="numeric" maxLength={4} placeholder="No goal" value={f.goal ?? ''} onChange={(e) => { const n = e.target.value.replace(/\D/g, '').replace(/^0+/, ''); set({ goal: Number(n) > COUNT_MAX ? String(COUNT_MAX) : n }) }} /></Field></div>
        {f.goal && <Choice label="Remind me" about="From 8:00 to 21:00, until the goal is reached." value={Number(f.remind) || 0} options={[0, ...GAPS].map((v) => ({ value: v, label: v ? `After ${minutes(v)}` : 'No' }))} onPick={(v) => set({ remind: v ? String(v) : '' })} />}
      </>}
      <Choice label="When?" value={(f.part ?? '') as Part | ''} options={PARTS.map((p) => ({ value: p.id, label: p.name }))} onPick={(v) => set({ part: v })} />
    </div>
  )
}
/** A web app cannot ring a locked phone. The phone's calendar can. */
export function PhoneAlarms({ i }: { i: Item }) {
  const { today } = useBloom(), c = countOf(i), times = c?.remind ? alarmTimes(c.remind) : []; if (!times.length) return null
  return <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center text-left">Remind me when my phone is locked</summary><div className="mt-1 flex flex-col gap-2.5 text-[15px]"><p>Bloom can only remind you while it’s open on the screen. Your phone’s calendar can ring when Bloom is closed, so Bloom can make a file with {times.length} daily alarms: {times.join(', ')}.</p><p className="text-soft">Open the file on your phone and choose Add All. In the Calendar app, first make a new calendar just for this, and pick it when you add them. To stop the alarms, delete that calendar. They ring at the same times each day, even after you reach your goal.</p><button className="btn btn-soft self-start" onClick={() => void handOver('bloom-habit-alarms.ics', alarmFile(`habit-${i.id}`, `${faceOf(i)} ${nameOf(i)}`, times, today), 'text/calendar')}>Make the alarms</button></div></details>
}

const sentence = (f: F) => `${f.unit ? `${f.goal ? `${f.goal} ${unitFor(f.unit, Number(f.goal))} a day` : `You count ${f.unit}`}${f.goal && f.remind ? `, with a reminder after ${minutes(Number(f.remind))}` : ''}` : 'One tap a day'}${f.part ? `, in the ${f.part}` : ''}.`
function Planting({ onClose, first }: { onClose: () => void; first: boolean }) {
  const [name, setName] = useState(''), [tiny, setTiny] = useState(''), [own, setOwn] = useState<F | null>(null), [more, setMore] = useState(false), g = guess(name), f: F = own ?? { ...(g.unit && { unit: g.unit }), ...(g.goal && { goal: String(g.goal) }), ...(g.remind && { remind: String(g.remind) }) }, can = name.trim() !== ''
  const add = () => { if (can) void run(act.plantHabits([{ title: name, fields: { ...f, tiny } }])).then((ok) => { if (ok) onClose() }) }
  return (
    <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); add() }}>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">What would you like to do more often?</span><input className="field" required maxLength={200} placeholder="Drink water" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {can && !more && <div className="flex items-center gap-3 rounded-2xl bg-rest py-1.5 pr-1.5 pl-3"><Face i={{ title: name, fields: f }} size={30} /><p className="min-w-0 flex-1" role="status">{sentence(f)}</p><button type="button" className="btn-text flex-none" onClick={() => { setOwn(f); setMore(true) }}>Change</button></div>}
      {more && <HabitSetup title={name} fields={f} set={(p) => setOwn((was) => ({ ...(was ?? f), ...p }))} />}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">A small version, for hard days</span><input className="field" maxLength={200} placeholder="One sip" value={tiny} onChange={(e) => setTiny(e.target.value)} /></label>
      <div className="flex gap-2.5"><button className="btn btn-main">Plant it</button>{!first && <button type="button" className="btn-text" onClick={onClose}>Never mind</button>}</div>
    </form>
  )
}
/** A ready list for the morning or the evening. What is already there is left out. */
function Routine({ part, onClose }: { part: Part; onClose: () => void }) {
  const { snap } = useBloom(), had = new Set(snap.items.filter((i) => i.kind === 'habit' && i.fields.part === part).map((i) => i.title.toLowerCase())), list = ROUTINES[part].filter((x) => !had.has(x.title.toLowerCase())), [on, set] = useState(() => list.filter((x) => x.first).map((x) => x.title))
  return (
    <section className="card flex flex-col gap-2.5" aria-label={`Your ${part} routine`}><h2 className="text-lg">What belongs in your {part}?</h2><p className="text-[15px] text-soft">Few is fine. You can add your own later.</p>
      <ul className="flex flex-col gap-1.5">{list.map(({ title }) => { const y = on.includes(title); return <li key={title}><button aria-pressed={y} onClick={() => set(y ? on.filter((x) => x !== title) : [...on, title])} className={`flex min-h-13 w-full items-center gap-3 rounded-2xl border-2 px-3 text-left ${y ? 'border-accent bg-rest' : 'border-hair'}`}><Face i={{ title, fields: {} }} /><span className="min-w-0 flex-1 break-words">{title}</span>{y && <span className="text-accent"><Icon name="check" size={20} bold /></span>}</button></li> })}</ul>
      <div className="flex gap-2.5"><button className="btn btn-main" disabled={!on.length} onClick={() => void run(act.plantHabits(list.filter((x) => on.includes(x.title)).map((x) => ({ title: x.title, fields: { part } })))).then((ok) => { if (ok) onClose() })}>{on.length === 1 ? 'Add 1 habit' : `Add ${on.length} habits`}</button><button className="btn-text" onClick={onClose}>Never mind</button></div>
    </section>
  )
}

export function HabitGarden() {
  const { snap, today, now, open, go } = useBloom(), all = snap.items.filter((i) => i.kind === 'habit'), groups = byPart(snap.items, new Date(now).getHours()), on = groups.flatMap((g) => g.list), off = all.filter((i) => i.state !== 'on'), [adding, setAdding] = useState<'one' | Part | null>(null), pinned = snap.prefs.pins.includes('garden'), [date, setDate] = useState(today), then = dayWords(date, today)
  const row = (i: Item) => { if (countOf(i)) return <li key={i.id}><Counter key={date} date={date} i={i} onOpen={() => open({ kind: 'item', id: i.id })} /></li>; const book = tickedByBook(i, snap, date), done = book || ticked(snap, i.id, date); return (
    <li key={i.id} className="card flex items-center gap-3"><button className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open({ kind: 'item', id: i.id })}><Face i={i} /><span className="min-w-0"><span className="block font-extrabold break-words">{nameOf(i)}</span>{i.fields.tiny && <span className="block text-[15px] break-words text-soft">Small version: {i.fields.tiny}</span>}</span></button>
      <button className={`btn flex-none ${done ? 'btn-on' : 'btn-soft'}`} aria-pressed={done} aria-label={`${nameOf(i)}: ${done ? `done ${then}` : 'I did it'}`} onClick={() => (book ? go('life', 'reading') : run(act.tick(i.id, date)))}>{done ? (date === today ? 'Done today' : 'Done') : 'I did it'}</button></li>) }
  return (
    <>
      <TopBack title="Habit garden" to="life" label="My Life" />
      {on.length > 0 && <Plants stages={on.slice(0, 4).map((i) => grown(snap.ticks.filter((t) => t.itemId === i.id).length))} />}
      <p className="text-center text-[15px]">Plants grow when you show up. They never wilt.</p>
      {on.length > 0 && <div className="flex flex-col gap-1.5"><DayBack label="Which day?" value={date} onPick={setDate} />{date !== today && <p role="status" className="text-[15px] text-soft">You’re filling in what you did {then}.</p>}</div>}
      {groups.map((g) => <section key={g.id} aria-label={g.name}>{(groups.length > 1 || g.id) && <h2 className="mb-2 text-lg">{g.name}</h2>}<ul className="flex flex-col gap-2.5">{g.list.map(row)}</ul></section>)}
      {adding === 'morning' || adding === 'evening' ? <Routine key={adding} part={adding} onClose={() => setAdding(null)} /> : adding || !all.length ? <Planting first={!all.length} onClose={() => setAdding(null)} /> : <button className="btn btn-main" onClick={() => setAdding('one')}>Add a habit</button>}
      {!adding && <div className="flex flex-wrap gap-2.5">{(['morning', 'evening'] as const).map((p) => <button key={p} className="btn btn-soft min-w-0 flex-1 px-2" onClick={() => setAdding(p)}><span aria-hidden="true">{p === 'morning' ? '🌅' : '🌙'}</span>{p === 'morning' ? 'Morning routine' : 'Evening routine'}</button>)}</div>}
      <p className="text-center text-[15px] text-soft">No streaks. The small version counts, and a missed day changes nothing.</p>
      {on.length > 0 && <ul className="card py-1"><Switch name="Show on Today" about="Your habits, a tap each" on={pinned} onClick={() => run(act.togglePin('garden'))} /></ul>}
      {off.length > 0 && <Fold title={`Resting (${off.length})`}><ul className="divide-y divide-hair">{off.map((i) => <li key={i.id}><button className="min-h-12 w-full text-left break-words" onClick={() => open({ kind: 'item', id: i.id })}>{nameOf(i)}</button></li>)}</ul></Fold>}
    </>
  )
}

/** Time for the next glass. It sits at the top of the page, rings once, and never stops what the person is doing. */
export function HabitNudge() {
  const { snap, now } = useBloom(), later = useDevice().later, due = timeFor(snap, now, later), at = due?.at ?? 0, rang = useRef(0), sound = snap.prefs.still.sound
  useEffect(() => { if (!at || rang.current === at) return; rang.current = at; if (sound && Date.now() - at < 60_000) { void chime(); navigator.vibrate?.(120) } }, [at, sound])
  if (!due) return null
  const i = due.item, c = countOf(i)!, one = unitFor(c.unit, 1)
  return (
    <section aria-label={`Reminder: ${nameOf(i)}`} className="card pop-in flex flex-col gap-2.5"><p className="flex items-center gap-3" role="status"><Face i={i} size={30} /><span className="min-w-0"><span className="block font-extrabold break-words">Time for {nameOf(i).toLowerCase() === 'drink water' ? 'a glass of water?' : `“${nameOf(i)}”?`}</span><span className="block text-[15px] text-soft">{due.last ? `Last one at ${clock(due.last)}. ${due.n} of ${c.goal} today.` : `The first of ${c.goal} today.`}</span></span></p>
      <div className="flex gap-2.5"><button className="btn btn-go flex-1" aria-label={`I had it: add a ${one}`} onClick={() => { readySound(); void run(act.addCount(i.id, 1)).then((ok) => { if (ok && due.n + 1 === c.goal) celebrate() }) }}>+ 1 {one}</button><button className="btn btn-soft flex-1" onClick={() => setDevice({ later: { ...later, [i.id]: Date.now() + 30 * 60_000 } })}>In 30 min</button></div></section>
  )
}
