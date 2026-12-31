'use client'
import { useState } from 'react'
import { remove, unarchive } from '../../core/actions.ts'
import { dueText } from '../../core/day.ts'
import type { ModuleDef } from '../../core/modules.ts'
import type { Task } from '../../core/types.ts'
import { setDevice } from '../../core/device.ts'
import { minutes, run, useBloom, useDevice } from '../ctx.tsx'
import { Icon, type IconName } from '../art.tsx'
import { Top, TopBack } from '../Top.tsx'
import { VoiceNotes } from '../Voice.tsx'
import { Capture } from '../parts.tsx'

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
      <ul className="card divide-y divide-hair py-1">{list.map((t) => edit ? <li key={t.id} className="flex items-center justify-between gap-3 py-1"><button className="min-h-12 min-w-0 flex-1 text-left break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button><button className="btn btn-soft flex-none" aria-label={`Delete ${t.title}`} onClick={() => run(remove(t.id))}>Delete</button></li> : <TaskRow key={t.id} t={t} side={side?.(t)} />)}</ul>
      <button className="btn-text -ml-2.5" aria-label={edit ? `Finish editing ${name}` : `Edit ${name}`} onClick={() => setEdit(!edit)}>{edit ? 'Finish editing' : 'Edit'}</button>
    </div>
  )
}
const icons: Record<string, IconName> = { home: 'home', me: 'heart', body: 'leaf', money: 'coin', meals: 'sprout', study: 'book', work: 'work', trips: 'palette', goals: 'star' }
export function PageTile({ m, about, onClick }: { m: ModuleDef; about?: string; onClick: () => void }) {
  return <button onClick={onClick} className="flex min-h-[92px] flex-col items-start justify-center gap-0.5 rounded-[18px] px-3.5 py-2.5 text-left" style={{ background: `var(--${m.tint})` }}><Icon name={icons[m.id] ?? 'star'} size={24} /><span className="font-title text-[17px]">{m.name}</span>{about && <span className="text-[15px]">{about}</span>}</button>
}
/** Every part of life in one place: what is not sorted yet, then a space for each part. */
export function Life() {
  const { snap, shape, today, part, open, go } = useBloom(), d = useDevice(), waiting = snap.tasks.filter((t) => t.status === 'open' && !t.areaId).length
  if (part === 'inbox') return <Inbox />
  if (part === 'archive') return <Archive />
  const about = (m: ModuleDef) => {
    const here = snap.tasks.filter((t) => t.status === 'open' && t.areaId === m.id && !t.assessmentId), due = m.id === 'study' ? snap.assessments.filter((a) => a.status === 'open' && a.due).sort((a, b) => a.due!.localeCompare(b.due!))[0] : undefined
    return due ? dueText(due.due!, today) : here.length ? (here.length === 1 ? '1 task' : `${here.length} tasks`) : m.about
  }
  return (
    <>
      <Top title="My Life" gear />
      {!d.knowsSettings && snap.tasks.some((t) => t.createdAt < MOVED) && <p className="flex items-center justify-between gap-2 rounded-[18px] bg-rest py-2 pr-2 pl-4"><span>“How Bloom fits you” is now Settings, the wheel at the top. Spaces and your Inbox live here.</span><button className="btn-text flex-none" onClick={() => setDevice({ knowsSettings: true })}>Got it</button></p>}
      <a href="#life/inbox" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="box" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">Inbox</span><span className="text-[15px] text-soft">{waiting ? `${waiting} to sort, no rush` : 'Empty'}</span><Icon name="next" size={20} /></a>
      <section aria-labelledby="pages"><h2 id="pages" className="sr-only">Your spaces</h2><div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{shape.pages.map((m) => <PageTile key={m.id} m={m} about={about(m)} onClick={() => open({ kind: 'page', id: m.id })} />)}</div></section>
      <button className="btn btn-soft" onClick={() => go('settings', 'spaces')}>Add or hide a space</button>
      <VoiceNotes />
      {snap.tasks.some(shelved) && <a href="#life/archive" className="btn-text flex items-center self-center">Archive ({snap.tasks.filter(shelved).length})</a>}
    </>
  )
}
const kinds = { task: 'Task', thought: 'Thought', idea: 'Idea', worry: 'Worry', note: 'Note' }
function Inbox() {
  const { snap, today, list } = useBloom(), [all, setAll] = useState(false), inbox = snap.tasks.filter((t) => t.status === 'open' && !t.areaId).sort((a, b) => b.createdAt - a.createdAt), some = all || inbox.length <= 12 ? inbox : inbox.slice(0, 10)
  const side = (t: Task) => (list.all.includes(t) ? 'Today' : t.withWho ? `With ${t.withWho}` : t.due ? dueText(t.due, today) : t.kind ? kinds[t.kind] : '')
  return (
    <>
      <TopBack title="Inbox" to="life" label="My Life" />
      <p className="text-center text-[15px] text-soft">Nothing here is urgent. Sort one, some or none.</p>
      <Capture label="Add a thought" placeholder="What’s on your mind?" button="Save" />
      {inbox.length ? <TaskList name="Inbox" list={some} side={side} /> : <p className="text-center">Empty. What you save with + lands here.</p>}
      {some.length < inbox.length && <button className="btn-text -ml-2.5 self-start" onClick={() => setAll(true)}>Show all {inbox.length}</button>}
    </>
  )
}
/** Steps of a dropped assignment stay with that assignment. */
const shelved = (t: Task) => t.status === 'dropped' && !t.assessmentId
function Archive() {
  const { snap, open } = useBloom(), list = snap.tasks.filter(shelved).sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <>
      <TopBack title="Archive" to="life" label="My Life" />
      <p className="text-center text-[15px] text-soft">Out of the way, not gone. Search finds these too.</p>
      {list.length ? <ul className="card divide-y divide-hair py-1">{list.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-1"><button className="min-h-12 min-w-0 flex-1 text-left break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button><button className="btn btn-soft flex-none" aria-label={`Bring back ${t.title}`} onClick={() => run(unarchive(t.id))}>Bring back</button></li>)}</ul> : <p className="text-center">Nothing here.</p>}
    </>
  )
}
/** Planners from before 0.6 knew Settings by another name. */
const MOVED = Date.UTC(2026, 11, 31, 3)
