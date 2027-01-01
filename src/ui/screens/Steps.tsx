'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords } from '../../core/dates.ts'
import { doneSteps, leftSteps, STEPS_MAX } from '../../core/steps.ts'
import type { Task } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { DayBack } from '../parts.tsx'

const Box = ({ on }: { on: boolean }) => (on ? <span className="pop grid size-7 place-items-center rounded-[9px] bg-accent text-bg"><Icon name="check" size={18} bold /></span> : <span className="size-[26px] rounded-[9px] border-2 border-line" />)
const tick = (name: string, on: boolean, tap: () => void) => <button type="button" className="-ml-2.5 grid size-12 flex-none place-items-center rounded-full" aria-pressed={on} aria-label={on ? `${name} is done` : `Done: ${name}`} onClick={tap}><Box on={on} /></button>

/** Small parts of a task, added one at a time and ticked one at a time. A ticked one is logged on its day, whatever happens to the task. */
export function Subtasks({ t, finish }: { t: Task; finish: () => void }) {
  const { today } = useBloom(), left = leftSteps(t), done = doneSteps(t), [text, set] = useState(''), [at, edit] = useState<string | null>(null), busy = useRef(false), box = useRef<HTMLTextAreaElement>(null)
  const add = async () => { if (!text.trim() || busy.current) return; busy.current = true; try { if (await run(act.plusSteps(t.id, text))) { set(''); box.current?.focus() } } finally { busy.current = false } }
  return (
    <section aria-labelledby="subtasks"><div className="flex items-baseline justify-between gap-3"><h3 id="subtasks" className="text-lg">Subtasks</h3>{done.length > 0 && <p role="status" className="text-[15px] text-soft">{done.length} of {done.length + left.length} done</p>}</div>
      {left.length + done.length > 0 && <ul className="card mt-1.5 divide-y divide-hair py-1">
        {left.map((x, n) => <li key={`l${n}${x}`}><div className="flex items-center gap-1">{tick(x, false, () => void run(act.tickStep(t.id, n, x)))}<button type="button" className="min-h-12 min-w-0 flex-1 py-1 text-left break-words" aria-label={`Change ${x}`} aria-expanded={at === `l${n}`} onClick={() => edit(at === `l${n}` ? null : `l${n}`)}>{x}</button></div>
          {at === `l${n}` && <One text={x} save={(v) => act.writeStep(t.id, false, n, x, v)} shut={() => edit(null)}>{n > 0 && <button type="button" className="btn btn-soft" onClick={() => void run(act.stepFirst(t.id, n, x)).then(() => edit(null))}>Do this first</button>}<DayBack label="Already done?" from={1} value={null} onPick={(d) => void run(act.tickStep(t.id, n, x, d)).then(() => edit(null))} /></One>}</li>)}
        {done.map((x, n) => <li key={`d${n}${x.text}`}><div className="flex items-center gap-1">{tick(x.text, true, () => void run(act.untickStep(t.id, n, x.text)))}<button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left" aria-label={`Change ${x.text}`} aria-expanded={at === `d${n}`} onClick={() => edit(at === `d${n}` ? null : `d${n}`)}><span className="min-w-0 break-words text-soft line-through">{x.text}</span>{x.on && <span className="flex-none text-[15px] text-soft">{dayWords(x.on, today).replace(/^on /, '')}</span>}</button></div>
          {at === `d${n}` && <One text={x.text} save={(v) => act.writeStep(t.id, true, n, x.text, v)} shut={() => edit(null)}><DayBack label="When did you do it?" value={x.on || null} onPick={(d) => run(act.dateStep(t.id, n, x.text, d))} /></One>}</li>)}</ul>}
      {left.length < STEPS_MAX && <form className="mt-2 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void add() }}><textarea ref={box} rows={1} aria-label="Add a subtask" placeholder="Add a subtask" enterKeyHint="done" autoComplete="off" maxLength={8000} className="field max-h-40 min-w-0 flex-1 resize-none [field-sizing:content]" value={text} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void add() } }} /><button className="btn btn-main flex-none" aria-label="Add the subtask">Add</button></form>}
      {t.status === 'open' && done.length > 0 && !left.length ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><span>Every subtask is done.</span><button type="button" className="btn btn-soft" onClick={finish}>Finish the task</button></div> : <p className="mt-1.5 text-[15px] text-soft">{left.length + done.length ? 'Each one you tick is logged that day.' : 'Tiny steps are best. Each one you tick is logged that day.'}</p>}
    </section>
  )
}
function One({ text, save, shut, children }: { text: string; save: (v: string) => Promise<unknown>; shut: () => void; children: React.ReactNode }) {
  const [v, set] = useState(text), put = (x: string) => void run(save(x)).then((ok) => { if (ok) shut() })
  return <div className="flex flex-col gap-3 pb-3"><input className="field" aria-label="Words of this subtask" maxLength={200} value={v} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (v.trim()) put(v) } }} /><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={!v.trim()} onClick={() => put(v)}>Save</button><button type="button" className="btn btn-soft" onClick={() => put('')}>Delete</button></div>{children}</div>
}
/** The same list on the card for what comes next: tick without opening anything. */
export function CardSteps({ t }: { t: Task }) {
  const left = leftSteps(t), done = doneSteps(t).length
  if (left.length < 1 || left.length + done < 2) return null
  return (
    <details className="mt-1"><summary className="flex min-h-11 cursor-pointer items-center font-extrabold text-accent">Subtasks: {done} of {left.length + done} done</summary>
      <ul>{left.map((x, n) => <li key={`${n}${x}`} className="flex items-center gap-1">{tick(x, false, () => void run(act.tickStep(t.id, n, x)))}<span className="min-w-0 flex-1 break-words">{x}</span></li>)}</ul></details>
  )
}
