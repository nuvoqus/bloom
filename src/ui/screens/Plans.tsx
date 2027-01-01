'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { addDays } from '../../core/dates.ts'
import { byDay, nextSaturday, planDay } from '../../core/plans.ts'
import { doneSteps, leftSteps } from '../../core/steps.ts'
import { needsSupport } from '../../safety/index.ts'
import type { Task } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { DayBack, Dialog } from '../parts.tsx'
import { PartChoice } from './Part.tsx'
import { Subtasks } from './Steps.tsx'

/** Someday is as good an answer as a day. */
function When({ value, onPick }: { value: string | null; onPick: (d: string | null) => void }) {
  const { today } = useBloom(), sat = nextSaturday(today), near: [string | null, string][] = [[null, 'Someday'], [today, 'Today'], [addDays(today, 1), 'Tomorrow'], ...(sat > addDays(today, 1) ? [[sat, 'Saturday'] as [string, string]] : [])], on = value && value >= today ? value : null, far = on !== null && !near.some(([d]) => d === on), [other, setOther] = useState(false), [day, setDay] = useState(far ? on : ''), ok = /^[12]\d{3}-/.test(day) && day >= today
  return (
    <fieldset className="min-w-0"><legend className="mb-1.5 font-title text-lg">When?</legend><div className="flex flex-wrap gap-2">{near.map(([d, name]) => <button key={name} type="button" aria-pressed={d === on} className={`btn ${d === on ? 'btn-on' : 'btn-soft'}`} onClick={() => { setOther(false); onPick(d) }}>{name}</button>)}<button type="button" aria-pressed={far} aria-expanded={other} className={`btn ${far ? 'btn-on' : 'btn-soft'}`} onClick={() => setOther(!other)}>{far ? planDay({ aim: on } as Task, today) : 'Pick a day'}</button></div>
      {other && <div className="mt-2 flex items-center gap-2"><input type="date" aria-label="The day" className="field" min={today} value={day} onChange={(e) => setDay(e.target.value)} /><button type="button" className="btn btn-main flex-none" disabled={!ok} onClick={() => { setOther(false); onPick(day) }}>Use it</button></div>}</fieldset>
  )
}

export function PlanSheet({ t }: { t: Task }) {
  const { open } = useBloom(), id = t.id, [title, setTitle] = useState(t.title), [note, setNote] = useState(t.note), [before, setBefore] = useState(false)
  const leave = useRef<() => unknown>(() => {}); useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') leave.current() }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide) }, [])
  const save = () => { const p: act.TaskEdit = {}; if (title.trim() && title !== t.title) p.title = title; if (note !== t.note) p.note = note; if (Object.keys(p).length && t.plan === undefined) p.plan = true; return Object.keys(p).length ? run(act.editTask(id, p)) : Promise.resolve(true) }
  leave.current = () => { if (!needsSupport(title) && !needsSupport(note)) void save() }
  const then = (fn: () => Promise<unknown>, shut = true) => () => void save().then(async (ok) => { if (ok && await run(fn()) && shut) open(null) })
  return (
    <Dialog title="Looking forward to" onClose={() => void save().then(() => open(null))}>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">What is it?</span><input className="field" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
      <When value={t.aim} onPick={(aim) => void run(act.setPlan(id, true, aim))} />
      <p className="-mt-2 text-[15px] text-soft">Only a plan. Nothing is counted until it has happened.</p>
      <PartChoice t={t} />
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Notes</span><textarea className="field [field-sizing:content]" rows={2} placeholder="Where, with whom, what to wear" value={note} maxLength={4000} onChange={(e) => setNote(e.target.value)} /></label>
      <Subtasks t={t} finish={then(() => act.complete(id))} />
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={then(() => act.complete(id))}>It happened</button><button className="btn btn-soft" aria-expanded={before} onClick={() => setBefore(!before)}>It happened earlier</button><button className="btn btn-soft" onClick={then(() => act.setPlan(id, false, null), false)}>Make it a task</button><button className="btn btn-soft" onClick={then(() => act.archive(id))}>Let it go</button><button className="btn btn-soft" onClick={() => void run(act.remove(id)).then((ok) => { if (ok) open(null) })}>Delete</button></div>
      {before && <DayBack label="When did it happen?" from={1} value={null} onPick={(d) => then(() => act.doneOn(id, d))()} />}
    </Dialog>
  )
}

/** Plans look like tickets, not like a list to work through: no box to tick. */
export function PlanCards({ list, label }: { list: Task[]; label: string }) {
  const { today, open } = useBloom()
  return <ul aria-label={label} className="flex flex-col gap-2.5">{[...list].sort(byDay(today)).map((t) => { const left = leftSteps(t).length, of = left + doneSteps(t).length, set = planDay(t, today) !== 'Someday'; return <li key={t.id}><button className={`flex min-h-14 w-full items-center gap-3 rounded-[20px] px-4 py-2.5 text-left ${set ? 'bg-[var(--butter)]' : 'border-2 border-dashed border-line bg-card/60'}`} onClick={() => open({ kind: 'task', id: t.id })}><span className="text-accent"><Icon name="star" size={22} /></span><span className="min-w-0 flex-1 break-words">{t.title}{of > 0 && <span className="block text-[15px] text-soft">{of - left} of {of} arranged</span>}</span><span className="flex-none text-[15px]">{planDay(t, today)}</span></button></li> })}</ul>
}
export function NewPlan({ part, areaId, label = 'Plan something' }: { part?: string; areaId: string | null; label?: string }) {
  const [on, show] = useState(false), [name, set] = useState(''), [day, pick] = useState<string | null>(null), busy = useRef(false)
  const save = async () => { if (!name.trim() || busy.current) return; busy.current = true; try { if (await run(act.capture(name, { areaId, plan: true, aim: day, sorted: true, ...(part && { part }) }))) { show(false); set(''); pick(null) } } finally { busy.current = false } }
  return <><button className="btn btn-soft self-start" onClick={() => show(true)}>{label}</button>{on && <Dialog title="Plan something" onClose={() => show(false)}><form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}><label className="flex flex-col gap-1.5"><span className="font-title text-lg">What is it?</span><input className="field" maxLength={200} placeholder="A picnic by the lake" value={name} onChange={(e) => set(e.target.value)} /></label><When value={day} onPick={pick} /><button className="btn btn-main self-start">Save the plan</button></form></Dialog>}</>
}
