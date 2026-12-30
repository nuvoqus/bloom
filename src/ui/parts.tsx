'use client'
import { flushSync } from 'react-dom'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { clearNotice, getNotice, onNotice } from '../core/change.ts'
import { capture, type NewTask } from '../core/actions.ts'
import { NOTE_MAX } from '../core/day.ts'
import { run, useBloom } from './ctx.tsx'
import { Endings, useEndings } from './Typing.tsx'
import { VoiceButton } from './Voice.tsx'

export function Dialog({ title, onClose, children, lead }: { title: string; onClose: () => void; children: ReactNode; lead?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); document.getElementById(id)?.focus({ preventScroll: true }); return () => d?.close() }, [id])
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

/** Says what happened and offers Undo. An open sheet covers the page, so it carries its own. */
export function Toast({ inside = false }: { inside?: boolean }) {
  const n = useSyncExternalStore(onNotice, getNotice, () => null), [held, hold] = useState(false)
  useEffect(() => { if (!n || held) return; const t = setTimeout(() => clearNotice(n.id), 12_000); return () => clearTimeout(t) }, [n, held])
  return (
    <div role="status" className={`pointer-events-none z-40 flex justify-center px-5 ${inside ? `flex-none ${n ? 'pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]' : ''}` : 'fixed inset-x-0 bottom-[calc(var(--bar)+10px)] lg:bottom-6'}`}>
      {n && (
        <div className="pointer-events-auto flex min-h-[52px] w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-deep shadow-lg py-1 pr-1.5 pl-4 text-on-deep" onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
          <span className="py-1">{n.text}</span>
          {n.undo ? <button className="btn flex-none bg-sun py-1 text-[#40304f]" onClick={() => { hold(false); void run(n.undo!()) }}>Undo</button>
            : <button className="btn-text flex-none" onClick={() => { hold(false); clearNotice() }}>OK</button>}
        </div>
      )}
    </div>
  )
}

/** One box, one tap. Works offline. Enter saves; a pasted list becomes several tasks. It can finish words and take speech. */
export function Capture({ label, placeholder, button, more, onSaved, start = '' }: { label: string; placeholder: string; button: string; more?: Omit<NewTask, 'title'>; onSaved?: (id: string) => void; start?: string }) {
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
      <div className="flex items-end gap-2">
        <label htmlFor={id} className="sr-only">{label}</label>
        <textarea ref={box} id={id} rows={1} value={text} placeholder={placeholder} maxLength={NOTE_MAX} enterKeyHint="done" autoComplete="off" className="field max-h-40 resize-none [field-sizing:content]"
          onChange={(e) => { set(e.target.value); setAtEnd(e.target.selectionEnd === e.target.value.length) }} onSelect={(e) => setAtEnd(e.currentTarget.selectionEnd === e.currentTarget.value.length)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void save() }
            else if (e.key === 'ArrowRight' && offers[0] && e.currentTarget.selectionStart === text.length) { e.preventDefault(); take(offers[0]) }
            else if (e.key === 'Escape' && offers.length) { e.preventDefault(); e.stopPropagation(); clear() }
          }} />
        {shape.voice && <VoiceButton onText={(t) => { set((had) => (had.trim() ? `${had.trimEnd()} ${t}` : t).slice(0, NOTE_MAX)); box.current?.focus() }} />}
        <button className="btn btn-main flex-none">{button}</button>
      </div>
      <Endings text={text} offers={offers} take={take} />
    </form>
  )
}

export function Choice<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { value: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-title text-lg">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)} className={`btn ${o.value === value ? 'btn-on' : 'btn-soft'}`}>{o.label}</button>)}
      </div>
    </fieldset>
  )
}
export const Fold = ({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) => <details className="card" open={open}><summary className="min-h-11 cursor-pointer content-center font-title text-xl">{title}</summary><div className="mt-2 flex flex-col gap-3 pb-1">{children}</div></details>
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="flex flex-col gap-1.5"><span className="font-title text-lg">{label}</span>{children}</label>
