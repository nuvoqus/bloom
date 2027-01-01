'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords, ymd } from '../../core/dates.ts'
import type { Task } from '../../core/types.ts'
import { canGoUnder, canHold } from '../../core/under.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Dialog } from '../parts.tsx'

const lately = (t: Task) => t.completedAt ?? t.createdAt, has = (t: Task, q: string) => q.toLowerCase().split(/\s+/).every((w) => t.title.toLowerCase().includes(w))
const Find = ({ value, set }: { value: string; set: (v: string) => void }) => <input type="search" className="field" aria-label="Find a task" placeholder="Find, for example one word they share" value={value} onChange={(e) => set(e.target.value)} />
/** Pick any number of tasks, finished ones too, and put them under one task. */
export function BringSheet({ id }: { id: string }) {
  const { snap, live, today, open } = useBloom(), to = snap.tasks.find((t) => t.id === id), [q, find] = useState(''), [most, more] = useState(20), [on, pick] = useState<Set<string>>(new Set()), busy = useRef(false); if (!to) return null
  const all = snap.tasks.filter((t) => canGoUnder(t, to, live?.taskId ?? null)).sort((a, b) => lately(b) - lately(a) || b.createdAt - a.createdAt), hits = all.filter((t) => has(t, q)), shown = hits.slice(0, most), every = hits.length > 0 && hits.every((t) => on.has(t.id)), put = (ids: string[], yes: boolean) => pick((s) => { const n = new Set(s); for (const x of ids) if (yes) n.add(x); else n.delete(x); return n }), back = () => open({ kind: 'task', id })
  const go = async () => { if (busy.current || !on.size) return; busy.current = true; try { if (await run(act.bringUnder(id, all.filter((t) => on.has(t.id)).sort((a, b) => lately(a) - lately(b) || a.createdAt - b.createdAt).map((t) => t.id)))) back() } finally { busy.current = false } }
  const submit = <button type="button" className="btn btn-main" disabled={!on.size} onClick={() => void go()}>{on.size ? `Put ${on.size === 1 ? '1 task' : `${on.size} tasks`} under it` : 'Pick the ones that belong'}</button>
  return (
    <Dialog title={`Put under “${to.title}”`} onClose={back}>
      {all.length ? <><Find value={q} set={(v) => { find(v); more(20) }} />
        <div className="flex flex-wrap gap-2">{hits.length > 1 && <button type="button" className="btn btn-soft" aria-pressed={every} onClick={() => put(hits.map((t) => t.id), !every)}>{every ? 'Pick none of these' : `Pick all ${hits.length}`}</button>}{on.size > 0 && submit}</div>
        {shown.length > 0 ? <ul className="card divide-y divide-hair py-1">{shown.map((t) => <li key={t.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 py-1.5"><input type="checkbox" className="size-6 flex-none accent-[var(--accent)]" checked={on.has(t.id)} onChange={(e) => put([t.id], e.target.checked)} /><span className="min-w-0 flex-1 break-words">{t.title}<span className="block text-[15px] text-soft">{t.status === 'done' ? `Done ${t.completedAt ? dayWords(ymd(t.completedAt), today) : ''}` : 'Still to do'}</span></span></label></li>)}</ul> : <p className="text-soft">No task with those words.</p>}
        {hits.length > most && <button type="button" className="btn-text self-start" onClick={() => more(most + 40)}>Show more</button>}
        <p className="text-[15px] text-soft">Finished ones keep the day you did them. A task with a due day, a repeat or its own project isn’t listed, so it can’t get lost in here.</p>
        {(shown.length > 6 || !on.size) && submit}</>
        : <p className="text-soft">There are no other tasks to bring in.</p>}
    </Dialog>
  )
}
/** The other way round: one task, and where it belongs. */
export function UnderSheet({ id }: { id: string }) {
  const { snap, live, open } = useBloom(), t = snap.tasks.find((x) => x.id === id), [q, find] = useState(''), busy = useRef(false); if (!t) return null
  const list = snap.tasks.filter((x) => canHold(x) && canGoUnder(t, x, live?.taskId ?? null)).sort((a, b) => b.updatedAt - a.updatedAt), hits = list.filter((x) => has(x, q))
  const go = async (to: string) => { if (busy.current) return; busy.current = true; try { if (await run(act.bringUnder(to, [id]))) open({ kind: 'task', id: to }) } finally { busy.current = false } }
  return (
    <Dialog title="Put it under which task?" onClose={() => open({ kind: 'task', id })}><p className="break-words text-soft">{t.title}</p>{list.length > 8 && <Find value={q} set={find} />}
      <ul className="card divide-y divide-hair py-1">{hits.slice(0, 40).map((x) => <li key={x.id}><button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 py-1.5 text-left" onClick={() => void go(x.id)}><span className="min-w-0 break-words">{x.title}</span><Icon name="next" size={18} /></button></li>)}</ul>{!hits.length && <p className="text-soft">No task with those words.</p>}</Dialog>
  )
}
