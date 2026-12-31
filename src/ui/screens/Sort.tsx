'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { guess, kept, oldOnes, unsorted } from '../../core/guess.ts'
import type { Task, TaskKind } from '../../core/types.ts'
import { dueText } from '../../core/day.ts'
import { run, useBloom } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'
import { TaskList } from './Life.tsx'

export const KIND_NAMES: Record<TaskKind, string> = { task: 'Task', thought: 'Thought', idea: 'Idea', worry: 'Worry', note: 'Note' }
const a = (k: TaskKind) => (k === 'idea' ? 'an idea' : `a ${k}`)

/** The Inbox, one thing at a time. Bloom offers a guess and says why; the person decides. */
export function Sort() {
  const { snap, now, go } = useBloom(), [left, leave] = useState<string[]>([]), all = unsorted(snap.tasks), list = all.filter((t) => !left.includes(t.id)), t = list[0], old = oldOnes(snap.tasks, now)
  return (
    <>
      <TopBack title="Sort your Inbox" to="life/inbox" label="Inbox" />
      {t ? <><p className="text-center text-[15px] text-soft">{list.length === 1 ? 'Last one' : `${list.length} left`}. Stop whenever you like.</p><One key={t.id} t={t} onLeave={() => leave([...left, t.id])} /></>
        : <div className="card py-6 text-center"><h2 className="text-xl">That’s all for now</h2><p className="mt-1 text-soft">{all.length ? `${all.length} still in your Inbox. They can wait.` : 'Your Inbox is empty.'}</p><button className="btn btn-main mt-4" onClick={() => go('life')}>Back to My Life</button></div>}
      {old.length >= 3 && <section className="card" aria-label="Old things"><p>{old.length} things have waited here for two months or more. Archiving keeps them, out of the way.</p><button className="btn btn-soft mt-2.5" onClick={() => run(act.archiveOld(old.map((x) => x.id)))}>Archive those {old.length}</button></section>}
    </>
  )
}
function One({ t, onLeave }: { t: Task; onLeave: () => void }) {
  const { snap, shape, today } = useBloom(), [g] = useState(() => guess(t, snap)), spaces = [...shape.pages, ...shape.waiting], nameOf = (id: string | null) => spaces.find((m) => m.id === id)?.name, sure = g.areaId !== null || g.kind !== 'task', [choose, setChoose] = useState(!sure), [kind, setKind] = useState<TaskKind>(g.kind), [more, setMore] = useState(false)
  const shown = more ? spaces : [...shape.pages, ...spaces.filter((m) => m.id === g.areaId && !shape.pages.includes(m))]
  const into = (area: string | null, k = kind) => run(act.sortInto(t.id, k, area))
  return (
    <section className="card flex flex-col gap-3 p-5" aria-label="To sort">
      <h2 className="text-[22px] leading-snug break-words">{t.title}</h2>
      {(t.due || t.note) && <p className="-mt-1 line-clamp-4 break-words text-soft">{[t.due && dueText(t.due, today), t.note].filter(Boolean).join('. ')}</p>}
      {!choose ? <>
        <p>Looks like {a(g.kind)}{g.areaId ? ` for ${nameOf(g.areaId)}` : ' to keep'}.{g.why && <span className="block text-[15px] text-soft">A guess, {g.why}.</span>}</p>
        <div className="flex gap-2.5"><button className="btn btn-main flex-1" onClick={() => void into(g.areaId, g.kind)}>Yes</button><button className="btn btn-soft flex-1" onClick={() => setChoose(true)}>Choose</button></div>
      </> : <>
        <div role="group" aria-label="What is it?" className="flex flex-wrap gap-2">{(Object.keys(KIND_NAMES) as TaskKind[]).map((k) => <button key={k} aria-pressed={kind === k} className={`btn min-h-11 px-3.5 ${kind === k ? 'btn-on' : 'border border-hair bg-card'}`} onClick={() => setKind(k)}>{KIND_NAMES[k]}</button>)}</div>
        <div role="group" aria-label="Where does it go?"><p className="mb-1.5 font-title text-lg">Where does it go?</p><div className="flex flex-wrap gap-2">{shown.map((m) => <button key={m.id} className="btn min-h-11 px-3.5" style={{ background: `var(--${m.tint})` }} onClick={() => void into(m.id)}>{m.name}</button>)}<button className="btn min-h-11 border border-hair bg-card px-3.5" onClick={() => void into(null)}>No space</button></div>
          {!more && shape.waiting.length > 0 && <button className="btn-text -ml-2.5" onClick={() => setMore(true)}>More spaces</button>}</div>
      </>}
      <div className="flex flex-wrap justify-between gap-x-3 border-t border-hair pt-1.5"><button className="btn-text px-0" onClick={onLeave}>Leave it</button><button className="btn-text px-0" onClick={() => run(act.addToday(t.id)).then((ok) => ok && onLeave())}>Do it today</button><button className="btn-text px-0" onClick={() => run(act.archive(t.id))}>Archive</button></div>
    </section>
  )
}
/** Sorted, and kept without a space. */
export function Kept() {
  const { snap } = useBloom(), list = kept(snap.tasks)
  return <><TopBack title="Thoughts and ideas" to="life" label="My Life" />{list.length ? <TaskList name="thoughts" list={list} side={(t) => KIND_NAMES[t.kind ?? 'task']} /> : <p className="text-center text-soft">Nothing here yet. Thoughts you keep without a space land here.</p>}</>
}
