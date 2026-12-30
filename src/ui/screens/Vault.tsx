'use client'
import { useState } from 'react'
import { remove, setModule } from '../../core/actions.ts'
import { dueText } from '../../core/day.ts'
import type { ModuleDef } from '../../core/modules.ts'
import type { Task } from '../../core/types.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { VoiceNotes } from '../Voice.tsx'
import { Capture } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'

export function TaskRow({ t, side }: { t: Task; side?: string }) {
  const { open } = useBloom()
  return <li><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'task', id: t.id })}><span className="min-w-0 break-words">{t.title}</span><span className="flex-none text-[15px] text-soft">{side ?? minutes(t.minutes)}</span></button></li>
}
/** A list of tasks. Edit puts a Delete beside each one. */
export function TaskList({ list, side, name }: { list: Task[]; side?: (t: Task) => string; name: string }) {
  const { open } = useBloom(), [edit, setEdit] = useState(false)
  if (!list.length) return null
  return (
    <div className="mt-2">
      <ul className="card divide-y divide-rest py-1">{list.map((t) => edit ? <li key={t.id} className="flex items-center justify-between gap-3 py-1"><button className="min-h-12 min-w-0 flex-1 text-left break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button><button className="btn btn-soft flex-none" aria-label={`Delete ${t.title}`} onClick={() => run(remove(t.id))}>Delete</button></li> : <TaskRow key={t.id} t={t} side={side?.(t)} />)}</ul>
      <button className="btn-text -ml-2.5" aria-label={edit ? `Finish editing ${name}` : `Edit ${name}`} onClick={() => setEdit(!edit)}>{edit ? 'Finish editing' : 'Edit'}</button>
    </div>
  )
}
export function PageTile({ m, onClick }: { m: ModuleDef; onClick: () => void }) {
  return <button onClick={onClick} className="flex min-h-[84px] items-center gap-2 rounded-[8px_22px_22px_8px] px-3 text-left font-title text-[19px]" style={{ background: `var(--${m.tint})` }}><Sticker name={m.sticker} size={58} tilt={-4} />{m.name}</button>
}
export function Vault() {
  const { snap, shape, today, open } = useBloom(), inbox = snap.tasks.filter((t) => t.status === 'open' && !t.areaId).sort((a, b) => b.createdAt - a.createdAt)
  return (
    <>
      <header className="flex items-center justify-between gap-2"><h1 className="text-[34px]">Vault</h1><button className="btn btn-soft" onClick={() => open({ kind: 'stuck' })}>I’m stuck</button></header>
      <div className="columns"><div>
      <button className="btn btn-soft self-start" onClick={() => open({ kind: 'search' })}>Search everything</button>
      <Capture label="Add a thought" placeholder="What’s on your mind?" button="Save" />
      <section aria-labelledby="inbox"><h2 id="inbox" className="text-xl">Inbox</h2>
        {inbox.length ? <TaskList name="Inbox" list={inbox} side={(t) => (t.due ? dueText(t.due, today) : t.anchorDate === today ? 'Today' : '')} /> : <p className="mt-1 text-soft">Empty. Anything you save lands here first.</p>}
      </section>
      <VoiceNotes />
      </div><div>
      <section aria-labelledby="pages"><h2 id="pages" className="text-xl">Life pages</h2><div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">{shape.pages.map((m) => <PageTile key={m.id} m={m} onClick={() => open({ kind: 'page', id: m.id })} />)}</div></section>
      {shape.waiting.length > 0 && !shape.quiet && (
        <details className="group"><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">More pages, when you need them</summary>
          <ul className="card mt-2 divide-y divide-rest py-1">{shape.waiting.map((m) => <li key={m.id} className="flex items-center gap-3 py-2"><Sticker name={m.sticker} size={44} /><span className="flex-1"><span className="block font-extrabold">{m.name}</span><span className="block text-[15px] text-soft">{m.about}</span></span><button className="btn btn-soft" aria-label={`Open ${m.name}`} onClick={() => run(setModule(m.id, true))}>Open</button></li>)}</ul>
        </details>
      )}
      <button className="btn-text -ml-2.5 self-start" onClick={() => open({ kind: 'fits' })}>How Bloom fits you</button>
      </div></div>
    </>
  )
}
