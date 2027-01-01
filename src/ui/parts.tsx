'use client'
import { slice, type Grew } from '../core/wheel.ts'
import { flushSync } from 'react-dom'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { clearNotice, getNotice, onNotice } from '../core/change.ts'
import { capture, type NewTask } from '../core/actions.ts'
import { NOTE_MAX } from '../core/day.ts'
import { addDays, fromYmd } from '../core/dates.ts'
import { run, useBloom } from './ctx.tsx'
import { Endings, useEndings } from './Typing.tsx'
import { VoiceButton } from './Voice.tsx'

export function Dialog({ title, onClose, children, lead }: { title: string; onClose: () => void; children: ReactNode; lead?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); (d?.querySelector<HTMLElement>('[data-first]') ?? document.getElementById(id))?.focus({ preventScroll: true }); return () => d?.close() }, [id])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="m-auto mb-0 max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-bg text-ink open:flex sm:mb-auto sm:rounded-[28px]">
      <div className="flex flex-none items-center justify-between gap-3 px-5 pt-4 pb-2.5">
        <div className="flex min-w-0 items-center gap-3">{lead}<h2 id={id} tabIndex={-1} className="text-2xl outline-none">{title}</h2></div>
        <button className="btn-text -mr-2.5 flex-none" onClick={onClose}>Close</button>
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-1.5 pb-[calc(20px+env(safe-area-inset-bottom))]">{children}</div>
      <Toast inside />
    </dialog>
  )
}

/** A small wheel whose one slice grows: the part of life that just got something. */
function Growing({ g }: { g: Grew }) {
  return <span aria-hidden="true" className="relative -ml-1.5 size-11 flex-none"><svg viewBox="0 0 360 360" className="size-full">{Array.from({ length: g.of }, (_, n) => <path key={n} d={slice(n, g.of, 172)} fill="#fff" fillOpacity={n === g.at ? .32 : .16} stroke="var(--deep)" strokeWidth="8" />)}<path d={slice(g.at, g.of, 60 + g.to * 11.2)} fill="var(--accent)" className="swell" /></svg><span className="absolute inset-0 grid place-items-center text-lg leading-none">{g.emoji}</span></span>
}
/** Says what happened and offers Undo. An open sheet covers the page, so it carries its own. */
export function Toast({ inside = false }: { inside?: boolean }) {
  const n = useSyncExternalStore(onNotice, getNotice, () => null), [held, hold] = useState(false)
  useEffect(() => { if (!n || held) return; const t = setTimeout(() => clearNotice(n.id), 12_000); return () => clearTimeout(t) }, [n, held])
  return (
    <div role="status" className={`pointer-events-none z-40 flex justify-center px-5 ${inside ? `flex-none ${n ? 'pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]' : ''}` : 'fixed inset-x-0 bottom-[calc(var(--bar)+10px)] lg:bottom-6'}`}>
      {n && (
        <div className="pointer-events-auto flex min-h-[52px] w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-deep shadow-lg py-1 pr-1.5 pl-4 text-on-deep" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
          {n.grew && <Growing key={n.id} g={n.grew} />}<span className="min-w-0 flex-1 py-1">{n.text}{n.grew && <span className="block text-[15px]">{n.grew.name} {n.grew.to > n.grew.from ? `is now ${n.grew.to} of 10` : 'grew a little'}</span>}</span>
          {n.undo ? <button className="btn flex-none bg-sun py-1 text-[#40304f]" onClick={() => { hold(false); void run(n.undo!()) }}>Undo</button>
            : <button className="btn-text flex-none text-on-deep" onClick={() => { hold(false); clearNotice() }}>OK</button>}
        </div>
      )}
    </div>
  )
}

/** One box, one tap. Works offline. Enter saves; a pasted list becomes several tasks. It can finish words and take speech. */
export function Capture({ label, placeholder, button, more, onSaved, start = '', big = false }: { label: string; placeholder: string; button: string; more?: Omit<NewTask, 'title'>; onSaved?: (id: string) => void; start?: string; big?: boolean }) {
  const { shape } = useBloom(), [text, set] = useState(start), [atEnd, setAtEnd] = useState(true), busy = useRef(false), id = useId(), box = useRef<HTMLTextAreaElement>(null)
  const save = async () => {
    if (!text.trim() || busy.current) return
    busy.current = true
    try { await run(capture(text, more).then((t) => { set(''); if (t[0]) onSaved?.(t[0].id) })) } finally { busy.current = false }
  }
  const { offers, clear } = useEndings(text, atEnd && shape.typing)
  const take = (e: string) => { flushSync(() => { set(text + e); clear() }); const b = box.current; b?.focus(); b?.setSelectionRange(b.value.length, b.value.length) }
  return (
    <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void save() }}>
      <div className={big ? 'flex flex-col gap-3' : 'flex items-end gap-2'}>
        <label htmlFor={id} className="sr-only">{label}</label>
        <textarea ref={box} id={id} rows={big ? 4 : 1} value={text} placeholder={placeholder} maxLength={NOTE_MAX} enterKeyHint="done" autoComplete="off" className={`field resize-none [field-sizing:content] ${big ? 'max-h-[40dvh] min-h-32 rounded-[20px] py-3 text-lg' : 'max-h-40'}`} data-first={big || undefined}
          onChange={(e) => { set(e.target.value); setAtEnd(e.target.selectionEnd === e.target.value.length) }} onSelect={(e) => setAtEnd(e.currentTarget.selectionEnd === e.currentTarget.value.length)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && !e.shiftKey && !big) { e.preventDefault(); void save() }
            else if (e.key === 'ArrowRight' && offers[0] && e.currentTarget.selectionStart === text.length) { e.preventDefault(); take(offers[0]) }
            else if (e.key === 'Escape' && offers.length) { e.preventDefault(); e.stopPropagation(); clear() }
          }} />
        {shape.voice && <VoiceButton onText={(t) => { set((had) => (had.trim() ? `${had.trimEnd()} ${t}` : t).slice(0, NOTE_MAX)); box.current?.focus() }} />}
        <button className={big ? 'btn btn-go min-h-14 text-lg' : 'btn btn-main flex-none'}>{button}</button>
      </div>
      <Endings text={text} offers={offers} take={take} />
    </form>
  )
}

export function Choice<T extends string | number>({ label, about, value, options, onPick }: { label: string; about?: string; value: T; options: { value: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-title text-lg">{label}{about && <span className="block font-body text-[15px] font-normal text-soft">{about}</span>}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`btn ${o.value === value ? 'btn-on' : 'btn-soft'}`}>{o.label}</button>)}
      </div>
    </fieldset>
  )
}
/** Today, yesterday, or any day before. */
export function DayBack({ label, value, onPick, from = 0 }: { label: string; value: string | null; onPick: (date: string) => void; /** 1 leaves out today. */ from?: 0 | 1 }) {
  const { today } = useBloom(), near = [today, addDays(today, -1)].slice(from), far = value !== null && !near.includes(value), [other, setOther] = useState(false), last = addDays(today, -from)
  // An iPhone changes the date while its wheel still turns, so nothing happens until the button is pressed.
  const [day, setDay] = useState(far ? value : addDays(today, -2)), ok = /^[12]\d{3}-/.test(day) && day <= last
  return (
    <fieldset className="min-w-0"><legend className="mb-1.5 font-title text-lg">{label}</legend><div className="flex flex-wrap gap-2">{near.map((d) => <button key={d} type="button" aria-pressed={d === value} className={`btn ${d === value ? 'btn-on' : 'btn-soft'}`} onClick={() => { setOther(false); onPick(d) }}>{d === today ? 'Today' : 'Yesterday'}</button>)}<button type="button" aria-pressed={far} aria-expanded={other} className={`btn ${far ? 'btn-on' : 'btn-soft'}`} onClick={() => setOther(!other)}>{far ? shortDate(value) : 'Another day'}</button></div>
      {other && <div className="mt-2 flex items-center gap-2"><input type="date" aria-label="Another day" className="field" max={last} value={day} onChange={(e) => setDay(e.target.value)} /><button type="button" className="btn btn-main flex-none" disabled={!ok} onClick={() => { setOther(false); onPick(day) }}>Use it</button></div>}</fieldset>
  )
}
const shortDate = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
export const Fold = ({ title, children, open, plain }: { title: string; children: ReactNode; open?: boolean; plain?: boolean }) => (
  <details className={`group/f ${plain ? 'mt-3' : 'card'}`} open={open}><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-title text-lg [&::-webkit-details-marker]:hidden">{title}<span aria-hidden="true" className="text-2xl leading-none text-soft transition-transform group-open/f:rotate-90">›</span></summary><div className="mt-1.5 flex flex-col gap-3 pb-1">{children}</div></details>
)
/** Hours and minutes, any length up to `max`. Minutes over 59 are fine: 90 means an hour and a half. */
export function Length({ title, from, min = 1, max, button = 'Set the time', left, save, onClose }: { title: string; from: number; min?: number; max: number; button?: string; /** The boxes say what is left. */ left?: boolean; save: (n: number) => Promise<unknown>; onClose: () => void }) {
  const [h, setH] = useState(String(Math.floor(from / 60))), [m, setM] = useState(String(from % 60)), box = useRef<HTMLInputElement>(null), id = useId(), whole = (x: string) => x === '' || /^\d+$/.test(x)
  const n = Number(h) * 60 + Number(m), ok = whole(h) && whole(m) && n >= min && n <= max
  useEffect(() => { box.current?.focus(); box.current?.select() }, [])
  const by = (d: number) => { const x = Math.min(max, Math.max(min, (ok ? n : from) + d)); setH(String(Math.floor(x / 60))); setM(String(x % 60)) }
  const cell = (name: string, v: string, set: (x: string) => void, ref?: typeof box) => <label className="min-w-0 flex-1 text-center"><input ref={ref} className="field px-1 text-center font-title text-2xl" aria-label={left ? `${name} left` : name} inputMode="numeric" autoComplete="off" maxLength={4} value={v} aria-invalid={!ok} aria-describedby={id} onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value.trim())} /><span aria-hidden="true" className="text-[15px] text-soft">{name.toLowerCase()}</span></label>
  return (
    <form className="card" aria-label={title} onSubmit={(e) => { e.preventDefault(); if (ok) void run(save(n)).then((saved) => { if (saved) onClose() }) }}>
      <p className="font-title text-lg">{title}</p>
      <div className="mt-1.5 flex items-start gap-2"><button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One less" onClick={() => by(-1)}>−</button>{cell('Hours', h, setH)}{cell('Minutes', m, setM, box)}<button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One more" onClick={() => by(1)}>+</button></div>
      <p id={id} className="mt-1 text-[15px] text-soft">{ok ? 'Any length is fine.' : `Whole numbers, up to ${Math.floor(max / 60)} hours.`}</p>
      <div className="mt-2 flex gap-2.5"><button className="btn btn-main" disabled={!ok}>{button}</button><button type="button" className="btn btn-soft" onClick={onClose}>Never mind</button></div>
    </form>
  )
}
/** An ordinary on and off switch, with its name and what it does. */
export function Switch({ name, about, on, disabled, onClick }: { name: string; about?: string; on: boolean; disabled?: boolean; onClick: () => void }) {
  return <li className="flex min-h-14 items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block font-extrabold">{name}</span>{about && <span className="block text-[15px] text-soft">{about}</span>}</span><button role="switch" aria-checked={on} aria-label={name} disabled={disabled} className="grid h-11 w-14 flex-none place-items-center" onClick={onClick}><span className={`flex h-8 w-13 items-center rounded-full p-1 transition-colors ${on ? 'justify-end bg-accent' : 'justify-start bg-line'}`}><span className="size-6 rounded-full bg-card" /></span></button></li>
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="flex flex-col gap-1.5"><span className="font-title text-lg">{label}</span>{children}</label>
