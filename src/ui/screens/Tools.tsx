'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dueText } from '../../core/day.ts'
import { dumped } from '../../core/guess.ts'
import { JOYS, MANUAL, manualId, SIZE_NAMES, type Joy, type JoySize } from '../../core/joys.ts'
import { ticked } from '../../core/items.ts'
import { AHEAD, fitsBefore, spell, waitingFor } from '../../core/waiting.ts'
import { isNight } from '../../core/still.ts'
import type { Item, Task } from '../../core/types.ts'
import { Icon, Plants } from '../art.tsx'
import { chime, readySound } from '../chime.ts'
import { clock, minutes, run, useBloom } from '../ctx.tsx'
import { shareWords } from '../files.ts'
import { Capture, Fold, Switch } from '../parts.tsx'
import { TopBack } from '../Top.tsx'
import { nameOf } from './Space.tsx'

// ---- Little joys
const sizeOf = (i: Item): JoySize => ({ '2 minutes': 2, '30 minutes': 30 } as Record<string, JoySize>)[i.fields.size ?? ''] ?? 10
/** Choosing one starts a rest of that length, so the timer waits and nothing is lost. */
export function Joys() {
  const { snap, go, open } = useBloom(), [size, setSize] = useState<JoySize>(10), [all, setAll] = useState(false), [chosen, choose] = useState<string | null>(null), [text, set] = useState(''), [adding, setAdding] = useState(false)
  const own = snap.items.filter((i) => i.kind === 'joy' && sizeOf(i) === size).sort((a, b) => b.createdAt - a.createdAt), list: (Joy & { own?: string })[] = [...own.map((i) => ({ text: nameOf(i), icon: 'star' as const, tint: 'butter', own: i.id })), ...JOYS[size]], shown = all ? list : list.slice(0, 4)
  const start = (x: Joy) => { readySound(); void run(act.takeRest(size, Date.now(), x.text)).then((ok) => { if (ok) go('rest') }) }
  const pick = () => { const rest = list.filter((x) => x.text !== chosen), x = rest[Math.floor(Math.random() * rest.length)]!; if (!shown.includes(x)) setAll(true); choose(x.text) }
  const picked = list.find((x) => x.text === chosen)
  return (
    <>
      <TopBack title="Little joys" to="life" label="My Life" />
      <h2 className="text-[22px]">How long have you got?</h2>
      <div role="group" aria-label="Minutes" className="-mt-2 flex rounded-full bg-rest p-1">{([2, 10, 30] as const).map((n) => <button key={n} aria-pressed={size === n} className={`min-h-11 flex-1 rounded-full ${size === n ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => { setSize(n); choose(null); setAll(false) }}>{n} min</button>)}</div>
      {picked && <section className="card text-center" role="status"><p className="text-soft">How about this?</p><p className="font-title text-[22px]">{picked.text}</p><div className="mt-3 flex justify-center gap-2.5"><button className="btn btn-main" onClick={() => start(picked)}>Yes, for {size} min</button><button className="btn btn-soft" onClick={pick}>Another</button></div></section>}
      <ul className="grid grid-cols-2 gap-3">{shown.map((x) => <li key={x.own ?? x.text}><button className="flex min-h-26 w-full flex-col justify-between gap-2 rounded-[20px] border border-hair p-3.5 text-left" style={{ background: `var(--${x.tint})` }} onClick={() => start(x)}><Icon name={x.icon} size={24} /><span className="break-words">{x.text}</span></button></li>)}</ul>
      <div className="flex gap-2.5"><button className="btn btn-soft flex-1" onClick={pick}>Pick for me</button>{!all && list.length > 4 && <button className="btn btn-soft flex-1" onClick={() => setAll(true)}>Show more</button>}</div>
      {adding ? <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(act.newItem('joy', { title: text, fields: { size: SIZE_NAMES[size] } })).then((ok) => { if (ok) { set(''); setAdding(false) } }) }}><input className="field" autoFocus aria-label={`Your own, about ${size} minutes`} placeholder={`Your own, about ${size} min`} maxLength={200} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-main flex-none">Add</button></form> : <button className="btn-text self-center" onClick={() => setAdding(true)}>Add your own</button>}
      {own.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Change your own</summary><ul className="card divide-y divide-hair py-1">{own.map((i) => <li key={i.id}><button className="min-h-12 w-full text-left break-words" onClick={() => open({ kind: 'item', id: i.id })}>{nameOf(i)}</button></li>)}</ul></details>}
    </>
  )
}

// ---- Brain dump
const ago = (ms: number) => { const d = Math.floor(ms / 86_400_000); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago` }
const SHOWS = [['all', 'All'], ['thought', 'Thoughts'], ['idea', 'Ideas'], ['worry', 'Worries'], ['note', 'Notes']] as const
const FACES: Record<string, string> = { thought: '💭', idea: '💡', worry: '🌧️', note: '📝' }
/** Everything that was only on the mind. Nothing here is a task: nothing to tick, time or finish. */
export function BrainDump({ first = 'all' }: { first?: 'all' | 'idea' }) {
  const { snap, now } = useBloom(), mine = dumped(snap.thoughts ?? []), [show, pick] = useState<(typeof SHOWS)[number][0]>(first), list = show === 'all' ? mine : mine.filter((t) => t.kind === show), [on, set] = useState<string | null>(null), [many, more] = useState(12)
  // One older idea comes back to say hello, a different one each day.
  const old = mine.filter((t) => t.kind === 'idea' && now - t.createdAt > 14 * 86_400_000), back = (show === 'all' || show === 'idea') && old.length ? old[Math.floor(now / 86_400_000) % old.length] : undefined, rest = list.filter((t) => t !== back), kinds = SHOWS.filter(([k]) => k === 'all' || mine.some((t) => t.kind === k))
  const row = (t: Task) => <ThoughtRow key={t.id} t={t} on={on === t.id} toggle={() => set(on === t.id ? null : t.id)} />
  return (
    <>
      <TopBack title="Brain dump" to="life" label="My Life" />
      <p className="text-center text-[15px] text-soft">Out of your head, and that’s all. Nothing here is a task.</p>
      <Capture label="Add a thought" placeholder="What’s on your mind?" button="Save" more={{ kind: show === 'all' ? 'thought' : show, sorted: true }} />
      {kinds.length > 2 && <div role="group" aria-label="Show" className="flex flex-wrap gap-2">{kinds.map(([k, name]) => <button key={k} aria-pressed={show === k} className={`btn min-h-11 px-3.5 ${show === k ? 'btn-on' : 'border border-hair bg-card'}`} onClick={() => pick(k)}>{name}</button>)}</div>}
      {back && <section aria-label="Remember this one?"><h2 className="text-xl">Remember this one?</h2><ul className="mt-2">{row(back)}</ul></section>}
      {rest.length > 0 ? <ul aria-label="On my mind" className="flex flex-col gap-2.5">{rest.slice(0, many).map(row)}</ul> : !back && <p className="text-center">Empty. A quiet mind is fine too.</p>}
      {rest.length > many && <button className="btn-text self-start" onClick={() => more(many + 40)}>Show more</button>}
    </>
  )
}
/** A thought, with what can happen to it folded away until it is tapped. */
export function ThoughtRow({ t, on, toggle }: { t: Task; on: boolean; toggle: () => void }) {
  const { shape, now, today, open } = useBloom(), space = [...shape.pages, ...shape.waiting].find((m) => m.id === t.areaId)?.name
  return (
    <li className="card py-1.5"><button className="flex min-h-12 w-full items-center gap-3 text-left" aria-expanded={on} onClick={toggle}><span aria-hidden="true" className="text-xl leading-none">{FACES[t.kind ?? 'thought']}</span><span className="min-w-0 flex-1"><span className="block break-words">{t.title}</span><span className="block text-[15px] text-soft">{[t.kind && t.kind !== 'thought' && `${t.kind[0]!.toUpperCase()}${t.kind.slice(1)}`, ago(now - t.createdAt), space, t.due && `it had a day: ${dueText(t.due, today).replace(/^(Was due|Due) /, '')}`].filter(Boolean).join(' · ')}</span></span></button>
      {on && <div className="grid grid-cols-2 gap-2 border-t border-hair pt-2.5 pb-1"><button className="btn btn-soft px-1" onClick={() => run(act.ideaTo(t.id, 'task'))}>Make a task</button><button className="btn btn-soft px-1" onClick={() => run(act.ideaTo(t.id, 'project'))}>Make a project</button><button className="btn-text" onClick={() => open({ kind: 'task', id: t.id })}>Open</button><button className="btn-text" onClick={() => run(act.archive(t.id))}>Let it go</button></div>}</li>
  )
}

// ---- How I work best
export function Manual() {
  const { snap } = useBloom(), [said, say] = useState(''), answer = (id: string) => snap.items.find((i) => i.id === manualId(id))?.body ?? '', filled = MANUAL.filter((m) => answer(m.id))
  const share = async () => say(await shareWords(`How I work best\n\n${filled.map((m) => `${m.ask}:\n${answer(m.id)}`).join('\n\n')}`))
  return (
    <>
      <TopBack title="How I work best" to="life" label="My Life" />
      <p className="text-center text-[15px] text-soft">Notes from you, for a day when you can’t remember. Fill in one, some or none.</p>
      {MANUAL.map((m) => <label key={m.id} className="flex flex-col gap-1.5"><span className="font-title text-lg">{m.ask}</span><textarea key={answer(m.id)} className="field [field-sizing:content]" rows={2} maxLength={4000} placeholder={m.hint} defaultValue={answer(m.id)} onBlur={(e) => { const v = e.target.value.trim(); if (v !== answer(m.id)) void run(act.saveManual(m.id, m.ask, v)) }} /></label>)}
      <p className="text-[15px] text-soft">Saved as you go, on this device. The first one also shows when you tap I’m stuck.</p>
      {filled.length > 0 && <><button className="btn btn-soft" onClick={() => void share()}>Share this with someone</button><p role="status" className="text-center">{said}</p></>}
    </>
  )
}

// ---- Waiting mode
export function WaitingCard() {
  const { snap, today, now, live, day, open, go } = useBloom(), w = snap.prefs.waiting === false ? null : waitingFor(snap, today, now, day.waitOff)
  if (!w) return null
  const fits = live ? [] : fitsBefore(snap.tasks, today, w.left), go_ = (w.event.leave ?? 0) > 0, time = w.left <= 0
  return (
    <section aria-label="Waiting mode" className="flex flex-col gap-3">
      <div className="rounded-[24px] bg-(--lilac) p-4.5">
        <p className="font-extrabold">{w.gear ? 'Time to change gear' : 'Waiting mode'}</p><h2 className="mt-0.5 text-2xl break-words">{w.event.title} at {clock(w.startsAt)}</h2>
        <p className="mt-1">{time ? (go_ ? 'Time to go.' : 'It’s starting.') : go_ ? `Leave at ${clock(w.leaveAt)}. That’s in ${spell(w.left)}.` : `That’s in ${spell(w.left)}.`}</p>
        <div aria-hidden="true" className="mt-3 h-3 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full bg-[#8b6bb8]" style={{ width: `${100 - Math.min(100, (w.left / AHEAD) * 100)}%` }} /></div>
        {w.gear ? <p className="mt-3">{live ? 'A good place to stop: save your work and write down where you were.' : 'Shoes, keys, water. Then you’re ready.'}</p> : <p className="mt-3 text-[15px]">Bloom keeps it here, so you don’t have to keep checking the clock.</p>}
        <div className="mt-1 flex flex-wrap gap-x-4">{w.gear && live && <button className="btn btn-main mt-2" onClick={() => { const id = live.id; void run(act.stopTimer()).then((ok) => { if (ok) go('finish', id) }) }}>Stop here and leave a note</button>}{w.event.leave == null && !w.gear && <button className="btn-text px-0" onClick={() => open({ kind: 'event', id: w.event.id })}>Add travel time</button>}<button className="btn-text px-0" onClick={() => run(act.hideWaiting(w.event.id))}>Hide this</button></div>
      </div>
      {!w.gear && !live && <>
        {fits.length > 0 && <><h2 className="text-xl">Small enough to do before then</h2><ul className="card divide-y divide-hair py-1">{fits.map((t) => <li key={t.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => go('step', t.id)}><span className="min-w-0 break-words">{t.title}</span><span className="flex-none text-[15px] text-soft">{minutes(t.minutes)}</span></button></li>)}</ul></>}
        <button className="btn btn-soft" onClick={() => go('life', 'joys')}>Or just wait, that’s fine</button></>}
    </section>
  )
}
/** One soft sound when ten minutes are left, while Bloom is open and sounds are on. */
export function GearChime() {
  const { snap, today, now, day } = useBloom(), w = snap.prefs.waiting === false ? null : waitingFor(snap, today, now, day.waitOff), key = w ? `${w.event.id}${w.leaveAt}` : '', rang = useRef(''), was = useRef<string | null>(null), gear = !!w?.gear, s = snap.prefs.still
  useEffect(() => { if (!key) return; if (!gear) { was.current = key; return } if (was.current !== key || rang.current === key) return; rang.current = key; if (s.sound && !(s.nightQuiet && isNight(Date.now()))) void chime() }, [key, gear, s])
  return null
}
/** On Now, only in the last ten minutes. */
export function GearNote() {
  const { snap, today, now, day } = useBloom(), w = snap.prefs.waiting === false ? null : waitingFor(snap, today, now, day.waitOff)
  return w?.gear ? <WaitingCard /> : null
}
