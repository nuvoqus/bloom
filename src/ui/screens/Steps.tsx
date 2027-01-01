'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords } from '../../core/dates.ts'
import { doneSteps, leftSteps, LEVELS, STEPS_MAX, SUBS_MAX, subsOf } from '../../core/steps.ts'
import type { Sub, Task } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { useArrange } from '../arrange.ts'
import { DayBack } from '../parts.tsx'

const Box = ({ on }: { on: boolean }) => (on ? <span className="pop grid size-7 place-items-center rounded-[9px] bg-accent text-bg"><Icon name="check" size={18} bold /></span> : <span className="size-[26px] rounded-[9px] border-2 border-line" />)
export const tick = (name: string, on: boolean, tap: () => void) => <button type="button" className="-ml-2.5 grid size-12 flex-none place-items-center rounded-full" aria-pressed={on} aria-label={on ? `${name} is done` : `Done: ${name}`} onClick={tap}><Box on={on} /></button>

/** Small parts of a task, added one at a time and ticked one at a time. A ticked one is logged on its day, whatever happens to the task. */
export function Subtasks({ t, finish, bring }: { t: Task; finish: () => void; /** Opens the list of tasks that could go under this one. */ bring?: () => void }) {
  const { today } = useBloom(), left = leftSteps(t), done = doneSteps(t), [text, set] = useState(''), [at, edit] = useState<string | null>(null), [most, all] = useState(8), busy = useRef(false), box = useRef<HTMLTextAreaElement>(null), [seen, see] = useState<Set<string>>(new Set()), look = (x: string) => see((s) => { const n = new Set(s); if (!n.delete(x)) n.add(x); return n })
  const a = useArrange(left.map((x, n) => `${n}|${x}`), (ids, id) => { const n = Number(id.split('|')[0]); edit(null); return run(act.moveStep(t.id, n, left[n]!, ids.indexOf(id))) })
  const add = async () => { if (!text.trim() || busy.current) return; busy.current = true; try { if (await run(act.plusSteps(t.id, text))) { set(''); box.current?.focus() } } finally { busy.current = false } }
  return (
    <section aria-labelledby="subtasks"><div className="flex items-baseline justify-between gap-3"><h3 id="subtasks" className="text-lg">Subtasks</h3>{done.length > 0 && <p role="status" className="text-[15px] text-soft">{done.length} of {done.length + left.length} done</p>}</div>
      {left.length + done.length > 0 && <ul {...a.bind} className="movable card mt-1.5 divide-y divide-hair py-1">
        {a.ids.map((key) => { const n = Number(key.split('|')[0]), x = left[n]; return x === undefined ? null : <li key={`l${key}`} data-move={key}><div className="flex items-center gap-1">{tick(x, false, () => void run(act.tickStep(t.id, n, x)))}<button type="button" className="min-h-12 min-w-0 flex-1 py-1 text-left break-words" aria-label={`Change ${x}`} aria-expanded={at === `l${n}`} onClick={() => edit(at === `l${n}` ? null : `l${n}`)}>{x}</button><Peek name={x} list={subsOf(t, x)} on={seen.has(x)} tap={() => look(x)} /></div>
          {seen.has(x) && left.indexOf(x) === n && <div data-still><Under t={t} step={x} path={[]} name={x} list={subsOf(t, x)} finish={() => void run(act.tickStep(t.id, n, x))} /></div>}
          {at === `l${n}` && <One text={x} save={(v) => act.writeStep(t.id, false, n, x, v).then(() => { if (seen.has(x) && v.trim()) { look(x); look(v.trim()) } })} shut={() => edit(null)}>{left.length > 1 && <div className="flex flex-wrap gap-2">{n > 0 && <button type="button" className="btn btn-soft" onClick={() => void run(act.stepFirst(t.id, n, x)).then(() => edit(null))}>Do this first</button>}{n > 1 && <button type="button" className="btn btn-soft" onClick={() => void run(act.moveStep(t.id, n, x, n - 1)).then((ok) => { if (ok) edit(`l${n - 1}`) })}>Move up</button>}{n < left.length - 1 && <button type="button" className="btn btn-soft" onClick={() => void run(act.moveStep(t.id, n, x, n + 1)).then((ok) => { if (ok) edit(`l${n + 1}`) })}>Move down</button>}</div>}<DayBack label="Already done?" from={1} value={null} onPick={(d) => void run(act.tickStep(t.id, n, x, d)).then(() => edit(null))} /></One>}</li> })}
        {done.map((x, n) => n < done.length - most ? null : <li key={`d${n}${x.text}`}><div className="flex items-center gap-1">{tick(x.text, true, () => void run(act.untickStep(t.id, n, x.text)))}<button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left" aria-label={`Change ${x.text}`} aria-expanded={at === `d${n}`} onClick={() => edit(at === `d${n}` ? null : `d${n}`)}><span className="min-w-0 break-words text-soft line-through">{x.text}</span>{x.on && <span className="flex-none text-[15px] text-soft">{dayWords(x.on, today).replace(/^on /, '')}</span>}</button>{subsOf(t, x.text).length > 0 && !left.includes(x.text) && <Peek name={x.text} list={subsOf(t, x.text)} on={seen.has(x.text)} tap={() => look(x.text)} />}</div>
          {seen.has(x.text) && !left.includes(x.text) && subsOf(t, x.text).length > 0 && <Under t={t} step={x.text} path={[]} name={x.text} list={subsOf(t, x.text)} />}
          {at === `d${n}` && <One text={x.text} save={(v) => act.writeStep(t.id, true, n, x.text, v)} shut={() => edit(null)}><DayBack label="When did you do it?" value={x.on || null} onPick={(d) => run(act.dateStep(t.id, n, x.text, d))} /></One>}</li>)}</ul>}
      {done.length > most && <button type="button" className="btn-text -ml-2.5 self-start" onClick={() => all(Infinity)}>Show {done.length - most} more done</button>}
      {left.length < STEPS_MAX && <form className="mt-2 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void add() }}><textarea ref={box} rows={1} aria-label="Add a subtask" placeholder="Add a subtask" enterKeyHint="done" autoComplete="off" maxLength={8000} className="field max-h-40 min-w-0 flex-1 resize-none [field-sizing:content]" value={text} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void add() } }} /><button className="btn btn-main flex-none" aria-label="Add the subtask">Add</button></form>}
      {t.status === 'open' && done.length > 0 && !left.length ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><span>Every subtask is done.</span><button type="button" className="btn btn-soft" onClick={finish}>Finish the task</button></div> : <p className="mt-1.5 text-[15px] text-soft">{left.length + done.length ? `Each one you tick is logged that day.${left.length > 1 ? ' Hold one to drag it.' : ''}` : 'Tiny steps are best. Each one you tick is logged that day.'}</p>}
      {bring && <button type="button" className="btn-text -ml-2.5 self-start text-left" onClick={bring}>Bring in tasks I already have</button>}
    </section>
  )
}
/** What is under one: how far it is, or a way to break it down. Folded until asked for. */
function Peek({ name, list, on, tap }: { name: string; list: Sub[]; on: boolean; tap: () => void }) {
  const done = list.filter((x) => x.on).length
  return <button type="button" className="btn-text -mr-2.5 flex min-w-11 flex-none items-center justify-center gap-0.5 px-2!" aria-expanded={on} aria-label={list.length ? `Inside ${name}: ${done} of ${list.length} done` : `Break down ${name}`} onClick={tap}>{list.length ? <>{done}/{list.length}<span aria-hidden="true" className={`transition-transform ${on ? 'rotate-90' : ''}`}><Icon name="next" size={16} /></span></> : <Icon name={on ? 'next' : 'plus'} size={18} />}</button>
}
/** To-dos under a subtask, and under each of those. They are ticked and logged like a subtask. */
function Under({ t, step, path, name, list, finish }: { t: Task; step: string; path: number[]; name: string; list: Sub[]; /** Missing when it is done already. */ finish?: () => void }) {
  const { today } = useBloom(), [text, set] = useState(''), [at, edit] = useState<number | null>(null), [seen, look] = useState<number | null>(null), busy = useRef(false), box = useRef<HTMLInputElement>(null), deeper = path.length + 1 < LEVELS
  const add = async () => { if (!text.trim() || busy.current) return; busy.current = true; try { if (await run(act.addSub(t.id, step, path, text))) { set(''); box.current?.focus() } } finally { busy.current = false } }
  return (
    <div role="group" aria-label={`Inside ${name}`} className="mb-2 ml-1 border-l-2 border-line/50 pl-3">
      {list.length > 0 && <ul>{list.map((x, n) => <li key={`${n}${x.text}`}>
        <div className="flex items-center gap-1">{tick(x.text, !!x.on, () => void run(act.tickSub(t.id, step, path, n, x.text, x.on ? null : undefined)))}<button type="button" className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 py-1 text-left" aria-label={`Change ${x.text}`} aria-expanded={at === n} onClick={() => edit(at === n ? null : n)}><span className={`min-w-0 break-words ${x.on ? 'text-soft line-through' : ''}`}>{x.text}</span>{x.on && <span className="flex-none text-[15px] text-soft">{dayWords(x.on, today).replace(/^on /, '')}</span>}</button>{deeper && (!x.on || x.subs) && <Peek name={x.text} list={x.subs ?? []} on={seen === n} tap={() => look(seen === n ? null : n)} />}</div>
        {deeper && seen === n && <Under t={t} step={step} path={[...path, n]} name={x.text} list={x.subs ?? []} finish={x.on ? undefined : () => void run(act.tickSub(t.id, step, path, n, x.text))} />}
        {at === n && <One text={x.text} save={(v) => act.writeSub(t.id, step, path, n, x.text, v)} shut={() => edit(null)}><DayBack label={x.on ? 'When did you do it?' : 'Already done?'} from={x.on ? 0 : 1} value={x.on ?? null} onPick={(d) => void run(act.tickSub(t.id, step, path, n, x.text, d)).then(() => { if (!x.on) edit(null) })} /></One>}</li>)}</ul>}
      {finish && list.length > 0 && list.every((x) => x.on) && <button type="button" className="btn btn-soft my-1.5 max-w-full text-left" onClick={finish}>Tick off “{name}” too</button>}
      {finish && list.length < SUBS_MAX && <form className="flex items-center gap-2 py-1" onSubmit={(e) => { e.preventDefault(); void add() }}><input ref={box} autoFocus={!list.length} aria-label={`Add inside ${name}`} placeholder="A smaller to-do" enterKeyHint="done" autoComplete="off" maxLength={200} className="field min-w-0 flex-1" value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-soft flex-none px-3.5" aria-label={`Add it inside ${name}`}>Add</button></form>}
    </div>
  )
}
function One({ text, save, shut, children }: { text: string; save: (v: string) => Promise<unknown>; shut: () => void; children: React.ReactNode }) {
  const [v, set] = useState(text), put = (x: string) => void run(save(x)).then((ok) => { if (ok) shut() })
  return <div data-still className="flex flex-col gap-3 pb-3"><input className="field" aria-label="Words of this subtask" maxLength={200} value={v} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (v.trim()) put(v) } }} /><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={!v.trim()} onClick={() => put(v)}>Save</button><button type="button" className="btn btn-soft" onClick={() => put('')}>Delete</button></div>{children}</div>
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
