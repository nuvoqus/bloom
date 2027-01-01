'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { BLOCKS_MAX, GENTLE, nowIn, partsOf, pushed, startingAt, toHm, toMin, type Part } from '../../core/blocks.ts'
import type { DayBlock } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Dialog, Field, Switch } from '../parts.tsx'

const useParts = () => {
  const { snap, now, day } = useBloom(), at = new Date(now), m = at.getHours() * 60 + at.getMinutes(), blocks = snap.prefs.blocks ?? [], off = snap.prefs.weekends !== true && [0, 6].includes(at.getDay()), parts = partsOf(blocks, day.late)
  return { blocks, off, parts, m, ...nowIn(parts, m) }
}
const lineOf = (on: Part | null, next: Part | null) => (on ? { big: on.name, small: `until ${toHm(on.to)}${next ? `, then ${next.name}` : ''}` } : next ? { big: 'Free time', small: `until ${toHm(next.from)}, then ${next.name}` } : { big: 'The day’s shape is done', small: 'The rest of it is yours' })
/** One strip: where the day is now, and what comes after. `offer` also shows the way in when there is no shape yet. */
export function DayShape({ offer = false }: { offer?: boolean }) {
  const { open } = useBloom(), { blocks, off, parts, m, on, next } = useParts()
  if (!blocks.length) return offer ? <button className="tile flex min-h-16 w-full items-center gap-3 rounded-[20px] px-4 py-2 text-left" style={{ '--tint': 'var(--lilac)' } as React.CSSProperties} onClick={() => open({ kind: 'blocks' })}><span className="text-accent"><Icon name="palette" size={24} /></span><span className="min-w-0 flex-1"><span className="block font-extrabold">Give my day a shape</span><span className="block text-[15px]">A few coloured parts, so you know what it’s time for</span></span><Icon name="next" size={20} /></button> : null
  if (off && !offer) return null
  const a = parts[0]!.from, z = Math.max(...parts.map((p) => p.to)), x = (n: number) => `${((n - a) / (z - a)) * 100}%`, line = off ? { big: 'No shape at weekends', small: 'Tap to change that' } : lineOf(on, next)
  return (
    <button onClick={() => open({ kind: 'blocks' })} className="card block w-full text-left"><span className="sr-only">Shape of my day: </span><span className="flex items-baseline justify-between gap-3"><span className="min-w-0 font-title text-lg break-words">{line.big}</span></span><span className="block text-[15px] break-words text-soft">{line.small}</span>
      {!off && <span aria-hidden="true" className="relative mt-2.5 mb-1 block h-4">{parts.map((p) => <i key={p.id} className={`grow-in absolute inset-y-0 rounded-full border border-line/40 ${p === on ? 'ring-2 ring-accent' : p.to <= m ? 'opacity-50' : ''}`} style={{ left: x(p.from), width: `calc(${((p.to - p.from) / (z - a)) * 100}% - 3px)`, background: `var(--${p.tint})` }} />)}{m >= a && m <= z && <i className="absolute -inset-y-1.5 w-[3px] rounded-full bg-accent" style={{ left: x(m) }} />}</span>}
    </button>
  )
}

export function BlocksSheet() {
  const { snap, day, now, open } = useBloom(), { blocks, off, parts, m, on } = useParts(), [edit, setEdit] = useState(false), later = parts.some((p) => p.from > m)
  const late = (by: number) => void run(act.setLate(pushed(blocks, day.late ?? {}, m, by), now)), save = (l: DayBlock[]) => void run(act.setBlocks(l))
  const add = () => { const last = partsOf(blocks).at(-1); save([...blocks, { id: crypto.randomUUID(), name: 'Something', start: toHm(last ? Math.min(1425, last.to) : 9 * 60), min: 30 }]) }
  if (!blocks.length) return (
    <Dialog title="Shape of my day" onClose={() => open(null)}>
      <p>A few coloured parts that tell you what it’s time for. Nothing is marked as missed, and the day can slide when you do.</p>
      <ul aria-label="A gentle day" className="flex flex-col gap-1.5">{partsOf(GENTLE.map((b, i) => ({ ...b, id: String(i) }))).map((p) => <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl px-4 py-2" style={{ background: `var(--${p.tint})` }}><span>{p.name}</span><span className="text-[15px]">{minutes(p.min)}</span></li>)}</ul>
      <button className="btn btn-go" onClick={() => { save(GENTLE.map((b) => ({ ...b, id: crypto.randomUUID() }))); setEdit(true) }}>Start from this</button><button className="btn btn-soft" onClick={() => { add(); setEdit(true) }}>Start with one part</button>
    </Dialog>
  )
  return (
    <Dialog title="Shape of my day" onClose={() => open(null)}>
      {!edit ? <>
        <ul className="flex flex-col gap-1.5">{parts.map((p) => <li key={p.id} aria-current={p === on ? 'time' : undefined} className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 ${p === on ? 'ring-3 ring-accent' : ''}`} style={{ background: `var(--${p.tint})`, minHeight: Math.min(132, 44 + p.min * .45) }}><span className="w-12 flex-none tabular-nums">{toHm(p.from)}</span><span className={`min-w-0 flex-1 break-words ${p === on ? 'font-extrabold' : ''}`}>{p.name}{p === on && !off && <span className="block text-[15px] font-normal">Now, until {toHm(p.to)}</span>}</span><span className="flex-none text-[15px]">{minutes(p.to - p.from)}</span></li>)}</ul>
        {later && !off && <div className="flex flex-col gap-2"><p className="text-center">Running late? The rest can move.</p><div className="flex gap-2"><button className="btn btn-main flex-1 px-2" onClick={() => late(15)}>15 min later</button><button className="btn btn-main flex-1 px-2" onClick={() => late(30)}>30 min later</button></div></div>}
        {Object.keys(day.late ?? {}).length > 0 && <button className="btn-text self-center" onClick={() => void run(act.setLate({}, now))}>Back to the usual times</button>}
        <button className="btn btn-soft" onClick={() => setEdit(true)}>Change the parts</button>
      </> : <>
        <Field label="My day starts at"><input type="time" required className="field" value={toHm(Math.min(...blocks.map((b) => toMin(b.start))))} onChange={(e) => { if (e.target.value) save(startingAt(blocks, e.target.value)) }} /></Field>
        <ul className="flex flex-col gap-3">{partsOf(blocks).map((p) => <li key={p.id}><One p={p} save={(x) => save(blocks.map((b) => (b.id === p.id ? { ...b, ...x } : b)))} remove={() => save(blocks.filter((b) => b.id !== p.id))} /></li>)}</ul>
        {blocks.length < BLOCKS_MAX && <button className="btn btn-soft" onClick={add}>Add a part</button>}
        <ul className="card py-1"><Switch name="Weekends too" on={snap.prefs.weekends === true} onClick={() => run(act.setLook({ weekends: snap.prefs.weekends !== true }))} /></ul>
        <button className="btn btn-go" onClick={() => setEdit(false)}>That’s my day</button><button className="btn-text self-center" onClick={() => { save([]); setEdit(false) }}>Take the shape away</button>
      </>}
    </Dialog>
  )
}
const LONG = [15, 30, 45, 60, 90, 120, 180, 240]
function One({ p, save, remove }: { p: Part; save: (x: Partial<DayBlock>) => void; remove: () => void }) {
  const [name, set] = useState(p.name)
  return (
    <div className="flex flex-col gap-2 rounded-[20px] p-3" style={{ background: `var(--${p.tint})` }}>
      <div className="flex gap-2"><input className="field" aria-label="Name of this part" maxLength={60} value={name} onChange={(e) => set(e.target.value)} onBlur={() => { if (name.trim() && name !== p.name) save({ name }); else set(p.name) }} /><button className="btn-text flex-none text-ink!" aria-label={`Take out ${p.name}`} onClick={remove}>Take out</button></div>
      <div className="flex gap-2"><input type="time" required className="field flex-1" aria-label={`${p.name} starts at`} value={p.start} onChange={(e) => { if (e.target.value) save({ start: e.target.value }) }} /><select className="field flex-1" aria-label={`${p.name} lasts`} value={p.min} onChange={(e) => save({ min: Number(e.target.value) })}>{[...new Set([...LONG, p.min])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{minutes(n)}</option>)}</select></div>
    </div>
  )
}
