'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { guess, inboxOf, kept, oldOnes } from '../../core/guess.ts'
import type { Task, TaskKind } from '../../core/types.ts'
import { dayWords, ymd } from '../../core/dates.ts'
import { dueText } from '../../core/day.ts'
import { homeless, likeOnes } from '../../core/wheel.ts'
import { run, useBloom } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'
import { TaskList } from './Life.tsx'
import { Parts } from './Part.tsx'
import { nameOf } from './Space.tsx'

export const KIND_NAMES: Record<TaskKind, string> = { task: 'Task', thought: 'Thought', idea: 'Idea', worry: 'Worry', note: 'Note' }
const a = (k: TaskKind) => (k === 'idea' ? 'an idea' : `a ${k}`)

/** One thing at a time: first the Inbox, then whatever has no part of life yet. Bloom offers a guess and says why; the person decides. */
export function Sort() {
  const { snap, now, today, areas, go } = useBloom(), [left, leave] = useState<string[]>([]), all = inboxOf(snap), none = homeless(snap, areas, now, today), here = (x: { id: string }) => !left.includes(x.id), list = all.filter(here), goals = none.goals.filter(here), tasks = none.tasks.filter((t) => here(t) && !all.includes(t)), t = list[0], g = goals[0], x = tasks[0], n = list.length + goals.length + tasks.length, old = oldOnes(snap.tasks, now), skip = (id: string) => () => leave([...left, id])
  return (
    <>
      <TopBack title="Where does it belong?" to="life" label="My Life" />
      {n > 0 && <p className="text-center text-[15px] text-soft">{n === 1 ? 'Last one' : `${n} left`}. Stop whenever you like.</p>}
      {t ? <One key={t.id} t={t} onLeave={skip(t.id)} /> : g ? <Place key={g.id} title={nameOf(g)} about="A goal" pick={(p) => p === 'none' ? skip(g.id)() : void run(act.setItemPart(g.id, p))} onLeave={skip(g.id)} /> : x ? <Place key={x.id} title={x.title} about={x.status === 'done' ? `Finished ${dayWords(ymd(x.completedAt ?? now), today)}` : x.status === 'open' ? 'To do' : undefined} guess pick={(p) => void run(act.setPart(x.id, p))} onLeave={skip(x.id)} />
        : <div className="card py-6 text-center"><h2 className="text-xl">That’s all for now</h2><p className="mt-1 text-soft">{all.length ? `${all.length} still in your Inbox. They can wait.` : left.length ? 'What you left can wait.' : 'Everything has its place.'}</p><button className="btn btn-main mt-4" onClick={() => go('life')}>Back to My Life</button></div>}
      {old.length >= 3 && <section className="card" aria-label="Old things"><p>{old.length} things have waited here for two months or more. Archiving keeps them, out of the way.</p><button className="btn btn-soft mt-2.5" onClick={() => run(act.archiveOld(old.map((x) => x.id)))}>Archive those {old.length}</button></section>}
    </>
  )
}
/** Something that only needs its part: one tap and the next one is there. */
function Place({ title, about, guess: may, pick, onLeave }: { title: string; about?: string; guess?: boolean; pick: (part: string) => void; onLeave: () => void }) {
  const { snap, areas } = useBloom(), like = may ? likeOnes(title, snap, areas) : null
  return (
    <section className="card flex flex-col gap-3 p-5" aria-label="To place"><div><h2 className="text-[22px] leading-snug break-words">{title}</h2>{about && <p className="text-[15px] text-soft">{about}</p>}</div>
      {like && <div><button className="btn btn-main" onClick={() => pick(like.area.id)}><span aria-hidden="true" className="mr-1.5">{like.area.emoji}</span>{like.area.name}, like before</button><p className="mt-1 text-[15px] break-words text-soft">You put “{like.why}” there.</p></div>}
      <p className="font-title text-lg">Which part of life does it feed?</p><Parts pick={pick} none="None of these" />
      <div className="border-t border-hair pt-1.5"><button className="btn-text px-0" onClick={onLeave}>Leave it</button></div></section>
  )
}
function One({ t, onLeave }: { t: Task; onLeave: () => void }) {
  const { snap, today, areas } = useBloom(), [g] = useState(() => guess(t, snap)), to = (g.areaId && areas.find((x) => x.pages.includes(g.areaId!))) || likeOnes(t.title, snap, areas)?.area, sure = !!to || g.kind !== 'task', [choose, setChoose] = useState(!sure), [kind, setKind] = useState<TaskKind>(g.kind)
  const thinks = (k: TaskKind) => k !== 'task'
  const into = (part: string | null, k = kind) => run(act.sortInto(t.id, k, part, part && part === to?.id ? g.areaId : null))
  return (
    <section className="card flex flex-col gap-3 p-5" aria-label="To sort">
      <h2 className="text-[22px] leading-snug break-words">{t.title}</h2>
      {(t.due || t.note) && <p className="-mt-1 line-clamp-4 break-words text-soft">{[t.due && dueText(t.due, today), t.note].filter(Boolean).join('. ')}</p>}
      {!choose ? <>
        <p>Looks like {a(g.kind)}{thinks(g.kind) ? '. It can go in your brain dump' : to ? <> for {to.name} <span aria-hidden="true">{to.emoji}</span></> : ' to keep'}.{g.why && !thinks(g.kind) && <span className="block text-[15px] text-soft">A guess, {g.why}.</span>}</p>
        <div className="flex gap-2.5"><button className="btn btn-main flex-1" onClick={() => void into(to?.id ?? null, g.kind)}>Yes</button><button className="btn btn-soft flex-1" onClick={() => { setChoose(true); if (thinks(g.kind)) setKind('task') }}>{thinks(g.kind) ? 'No, a task' : 'Choose'}</button></div>
      </> : <>
        <div role="group" aria-label="What is it?" className="flex flex-wrap gap-2">{(Object.keys(KIND_NAMES) as TaskKind[]).map((k) => <button key={k} aria-pressed={kind === k} className={`btn min-h-11 px-3.5 ${kind === k ? 'btn-on' : 'border border-hair bg-card'}`} onClick={() => setKind(k)}>{KIND_NAMES[k]}</button>)}</div>
        {thinks(kind) ? <div><button className="btn btn-main" onClick={() => void into(null)}>Put it in my brain dump</button></div> : <div><p className="mb-1.5 font-title text-lg">Which part of life is it for?</p><Parts pick={(p) => void into(p === 'none' ? null : p)} none="None of these" /></div>}
      </>}
      <div className="flex flex-wrap justify-between gap-x-3 border-t border-hair pt-1.5"><button className="btn-text px-0" onClick={onLeave}>Leave it</button><button className="btn-text px-0" onClick={() => run(act.addToday(t.id)).then((ok) => ok && onLeave())}>Do it today</button><button className="btn-text px-0" onClick={() => run(act.archive(t.id))}>Archive</button></div>
    </section>
  )
}
/** Sorted, and kept without a space. */
export function Kept() {
  const { snap } = useBloom(), list = kept(snap.tasks)
  return <><TopBack title="Kept tasks" to="life" label="My Life" />{list.length ? <TaskList name="kept tasks" list={list} side={(t) => KIND_NAMES[t.kind ?? 'task']} /> : <p className="text-center text-soft">Nothing here. Tasks that feed no part of life land here.</p>}</>
}
