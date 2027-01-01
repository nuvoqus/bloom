'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords } from '../../core/dates.ts'
import { dueText } from '../../core/day.ts'
import { onTrack } from '../../core/learn.ts'
import { doneSteps, leftSteps, subsOf } from '../../core/steps.ts'
import type { FileRow, Task } from '../../core/types.ts'
import { isPlan } from '../../core/plans.ts'
import { NewPlan, PlanCards } from './Plans.tsx'
import { areaOf, fedOn, inPart, lineIn, scores, season, type Area, type Branch } from '../../core/wheel.ts'
import { bedsOf } from '../../core/year.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Capture, Dialog, Fold } from '../parts.tsx'
import { TopBack } from '../Top.tsx'
import { LineCard } from './Become.tsx'
import { TowardsCareer } from './Learn.tsx'
import { isPicture, nameOf, Picture } from './Space.tsx'
import { tick } from './Steps.tsx'
import { AddDream } from './Vision.tsx'

// ---- which part a task feeds, small enough to sit beside its name everywhere
const Face = ({ a }: { a: Area }) => <span aria-hidden="true" className="flex-none text-lg leading-none">{a.emoji}</span>
export const PartMark = ({ t }: { t: Task }) => { const a = useBloom().partOf(t); return a ? <Face a={a} /> : null }
/** The same in words, for someone who listens to the screen. */
export const PartName = ({ t }: { t: Task }) => { const a = useBloom().partOf(t); return a ? <span className="sr-only">, {a.name}</span> : null }
const CHIP = 'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-left'
export function PartChip({ t }: { t: Task }) {
  const { partOf, open } = useBloom(), a = partOf(t)
  return <button className={`${CHIP} my-1 min-h-11 text-[15px] ${a ? '' : 'border border-dashed border-line'}`} style={a === null ? undefined : { background: `var(--${a.tint})` }} aria-label={a ? `Part of ${a.name}. Change it` : 'Choose a part of life'} onClick={() => open({ kind: 'part', id: t.id })}>{a ? <><Face a={a} />{a.name}</> : 'Which part of life?'}</button>
}
/** Every part as one tap. */
export function Parts({ on, pick, none, label = 'Parts of life' }: { on?: string | null; pick: (id: string) => void; none?: string; label?: string }) {
  const { areas } = useBloom()
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{areas.map((a) => <button key={a.id} type="button" aria-pressed={on === undefined ? undefined : on === a.id} className={`${CHIP} ${on === a.id ? 'font-extrabold ring-3 ring-accent ring-inset' : ''}`} style={{ background: `var(--${a.tint})` }} onClick={() => pick(a.id)}><Face a={a} />{a.name}</button>)}{none && <button type="button" aria-pressed={on === undefined ? undefined : on === 'none'} className={`${CHIP} border border-hair bg-card ${on === 'none' ? 'font-extrabold ring-3 ring-accent ring-inset' : ''}`} onClick={() => pick('none')}>{none}</button>}</div>
}
export function PartSheet({ id }: { id: string }) {
  const { snap, partOf, open } = useBloom(), t = snap.tasks.find((x) => x.id === id); if (!t) return null
  return <Dialog title="Which part of life?" onClose={() => open(null)}><p className="-mt-2 break-words text-soft">{t.title}</p><Parts on={partOf(t)?.id ?? t.part ?? null} none="None of these" pick={(p) => void run(act.setPart(id, p)).then((ok) => { if (ok) open(null) })} /></Dialog>
}
/** In a task: the part it feeds, and every other part one tap away. */
export function PartChoice({ t }: { t: Task }) {
  const { partOf } = useBloom(), a = partOf(t), [change, set] = useState(false)
  return (
    <section aria-labelledby="part"><h3 id="part" className="mb-1.5 text-lg">Part of my life</h3>
      {a && !change ? <div className="flex flex-wrap items-center gap-x-3"><span className={CHIP} style={{ background: `var(--${a.tint})` }}><Face a={a} />{a.name}</span><button className="btn-text px-1" aria-label="Change the part of life" onClick={() => set(true)}>Change</button>{!t.part && <span className="text-[15px] text-soft">Bloom’s guess</span>}</div>
        : <Parts on={a?.id ?? t.part ?? null} none="None of these" pick={(p) => void run(act.setPart(t.id, p)).then((ok) => { if (ok) set(false) })} />}
    </section>
  )
}
/** What today counted for, and exactly which finished thing did it, so a plan can never look done. */
export function Fed() {
  const { snap, today, areas, open } = useBloom(), list = fedOn(snap, areas, today); if (!list.length) return null
  return (
    <section aria-label="What today counted for" className="mt-4"><h3 className="text-lg">What today counted for</h3><p className="text-[15px] text-soft">Only what you finished or spent time on. Plans never count.</p>
      <ul className="card mt-2 divide-y divide-hair py-1">{list.map(({ a, why }) => <li key={a.id} className="flex items-start gap-3 py-1.5"><a href={`#life/part-${a.id}`} className={`${CHIP} pop-in flex-none`} style={{ background: `var(--${a.tint})` }}><Face a={a} />{a.name}</a><ul className="min-w-0 flex-1">{why.slice(0, 4).map((w, n) => <li key={n}>{w.task ? <button className="min-h-11 w-full py-1 text-left break-words" aria-label={`${w.text}. Change its part of life`} onClick={() => open({ kind: 'part', id: w.task! })}>{w.text} <span className="text-[15px] whitespace-nowrap text-accent">Change</span></button> : <span className="flex min-h-11 items-center break-words">{w.text}</span>}</li>)}{why.length > 4 && <li className="text-[15px] text-soft">and {why.length - 4} more</li>}</ul></li>)}</ul></section>
  )
}

// ---- one part of life, with everything that belongs to it
/** A task with its subtasks folded inside it. */
function Twig({ t }: { t: Task }) {
  const { today, open } = useBloom(), left = leftSteps(t), done = doneSteps(t).length, of = left.length + done, [on, look] = useState(false)
  return (
    <li><div className="flex items-center gap-1">{tick(t.title, false, () => void run(act.complete(t.id)))}<button className="min-h-12 min-w-0 flex-1 py-1 text-left break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}{(t.anchorDate === today || t.due) && <span className="block text-[15px] text-soft">{[t.anchorDate === today && 'On today', t.due && dueText(t.due, today)].filter(Boolean).join(' · ')}</span>}</button>
      {of > 0 && <button className="btn-text -mr-2.5 flex min-w-11 flex-none items-center gap-0.5 px-2!" aria-expanded={on} aria-label={`Subtasks of ${t.title}: ${done} of ${of} done`} onClick={() => look(!on)}>{done}/{of}<span aria-hidden="true" className={`transition-transform ${on ? 'rotate-90' : ''}`}><Icon name="next" size={16} /></span></button>}</div>
      {on && <div role="group" aria-label={`Inside ${t.title}`} className="mb-2 ml-3 border-l-2 border-line/50 pl-3">{left.length > 0 && <ul>{left.map((x, n) => { const s = subsOf(t, x); return <li key={`${n}${x}`} className="flex items-center gap-1">{tick(x, false, () => void run(act.tickStep(t.id, n, x)))}<span className="min-w-0 flex-1 break-words">{x}</span>{s.length > 0 && <span className="flex-none text-[15px] text-soft">{s.filter((y) => y.on).length} of {s.length}</span>}</li> })}</ul>}{done > 0 && <p className="py-1 text-[15px] text-soft">{done === 1 ? '1 is done.' : `${done} are done.`}</p>}<button className="btn-text -ml-2.5" onClick={() => open({ kind: 'task', id: t.id })}>Add or change subtasks</button></div>}</li>
  )
}
const Twigs = ({ list, name }: { list: Task[]; name: string }) => { const [all, show] = useState(false), some = all ? list : list.slice(0, 6); return <><ul aria-label={name} className="divide-y divide-hair">{some.map((t) => <Twig key={t.id} t={t} />)}</ul>{list.length > some.length && <button className="btn-text -ml-2.5" onClick={() => show(true)}>Show {list.length - some.length} more</button>}</> }
function Bough({ b }: { b: Branch }) {
  const { snap, open } = useBloom(), goal = b.item?.kind === 'goal', title = b.item ? nameOf(b.item) : b.title, done = goal ? snap.tasks.filter((t) => t.itemId === b.key && t.status === 'done').length : 0
  return (
    <li className="card py-1.5"><button className="flex min-h-12 w-full items-center gap-3 text-left" onClick={() => open(b.work ? { kind: 'assessment', id: b.key } : goal ? { kind: 'goal', id: b.key } : { kind: 'item', id: b.key })}><span className="min-w-0 flex-1 font-extrabold break-words">{title}</span>{done > 0 && <span className="flex-none text-[15px] text-soft">{done} done</span>}<Icon name="next" size={18} /></button>
      {b.tasks.length > 0 ? <Twigs list={b.tasks} name={`Tasks for ${title}`} /> : goal && <Capture label={`First small step for ${title}`} placeholder="One small step" button="Add" more={{ areaId: 'goals', itemId: b.key }} />}</li>
  )
}
const Way = ({ href, name, about }: { href: string; name: string; about?: string }) => <li><a href={href} className="flex min-h-13 items-center gap-3 py-2"><span className="min-w-0 flex-1 break-words">{name}{about && <span className="block text-[15px] text-soft">{about}</span>}</span><Icon name="next" size={18} /></a></li>

export function PartPage({ id }: { id: string }) {
  const { snap, shape, today, now, areas, open } = useBloom(), a = areas.find((x) => x.id === id), [adding, add] = useState(false)
  if (!a) return <><TopBack title="Part of my life" to="life" label="My Life" /><p className="text-center text-soft">This part is not on your wheel now.</p></>
  const q = season(now), s = scores(snap, areas, q.from, q.to).by.get(a.id)!, { branches, single } = inPart(snap, a, areas, today), plans = single.filter(isPlan), work = single.filter((t) => !isPlan(t)), goals = branches.filter((b) => b.item?.kind === 'goal'), more = branches.filter((b) => b.item?.kind !== 'goal'), line = lineIn(a, snap, areas), pages = shape.pages.filter((m) => a.pages.includes(m.id) && m.id !== 'journal'), habits = snap.items.filter((i) => i.kind === 'habit' && i.state === 'on' && areaOf(i, areas, snap.items)?.id === a.id)
  const slot = a.id === 'career' ? 'path' : a.id === 'growth' ? 'skill' : null, free = slot && !goals.length && bedsOf(snap.items).beds.some((b) => b.slot === slot && !b.goal), degree = a.id === 'growth' ? onTrack(snap.courses, 'degree').filter((c) => !c.finished).length : 0
  const pictures = snap.items.filter((i) => i.kind === 'dream' && areaOf(i, areas)?.id === a.id).map((i) => ({ i, f: (snap.files.find((x) => x.itemId === i.id && isPicture(x.mime)) ?? null) as FileRow | null })).sort((x, y) => Number(!!y.f) - Number(!!x.f) || y.i.createdAt - x.i.createdAt)
  return (
    <section aria-label={a.name} className="flex flex-col gap-5">
      <TopBack title={a.name} to="life" label="My Life" />
      <div className="columns"><div>
        <section aria-label="How it is growing" className="tile flex flex-col gap-2.5 rounded-[24px] p-4" style={{ '--tint': `var(--${a.tint})` } as React.CSSProperties}>
          <div className="flex items-center gap-3"><span aria-hidden="true" className="text-4xl leading-none">{a.emoji}</span><p className="min-w-0 flex-1"><b className="block font-title text-xl">{s.score} of 10</b><span className="block text-[15px]">{s.next ? `${s.next} more small ${s.next === 1 ? 'thing' : 'things'} and this is a ${s.score + 1}.` : 'This slice is full. It can look after itself for a while.'}</span></p></div>
          <span aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-card"><i className="grow-in block h-full rounded-full bg-accent" style={{ width: `${s.score * 10}%` }} /></span>
          {line ? <LineCard i={line} /> : <button className="btn btn-main self-start" onClick={() => open({ kind: 'becoming', area: a.id })}>Who am I becoming here?</button>}
        </section>
        {(goals.length > 0 || free) && <section aria-label="Goals"><h2 className="text-xl">Goals</h2>{goals.length > 0 ? <ul className="mt-2 flex flex-col gap-2.5">{goals.map((b) => <Bough key={b.key} b={b} />)}</ul> : <button className="btn btn-soft mt-2" onClick={() => open({ kind: 'plant', slot: slot! })}>Plant a goal here</button>}</section>}
        {more.length > 0 && <section aria-label="Bigger things"><h2 className="text-xl">Bigger things</h2><ul className="mt-2 flex flex-col gap-2.5">{more.map((b) => <Bough key={b.key} b={b} />)}</ul></section>}
        {plans.length > 0 && <section aria-label="Looking forward to"><h2 className="mb-2 text-xl">Looking forward to</h2><PlanCards list={plans} label="Plans" /></section>}
        <section aria-label="Things to do"><h2 className="text-xl">Things to do</h2>{work.length > 0 && <div className="card my-2 py-1"><Twigs list={work} name="Tasks" /></div>}
          {!adding && <div className="mt-2"><Capture label={`One small thing for ${a.name}`} placeholder="One small thing to do" button="Add" more={{ areaId: pages[0]?.id ?? a.pages[0] ?? null, part: a.id, sorted: true }} /></div>}</section>
        <NewPlan part={a.id} areaId={pages[0]?.id ?? a.pages[0] ?? null} />
      </div><div>
        {a.id === 'career' && <TowardsCareer />}
        {(pages.length > 0 || habits.length > 0 || degree > 0) && <section aria-label={`Pages for ${a.name}`}><h2 className="text-xl">Pages for {a.name}</h2><ul className="card mt-2 divide-y divide-hair py-1">{pages.map((m) => <Way key={m.id} href={`#life/${m.id}`} name={m.name} about={m.id === 'study' && degree ? (degree === 1 ? '1 course' : `${degree} courses`) : m.about} />)}{habits.length > 0 && <Way href="#life/habits" name="Habits" about={habits.map((h) => h.title).slice(0, 2).join(', ')} />}</ul></section>}
        {pictures.length > 0 && <section aria-label="Pictures and wishes here"><h2 className="text-xl">Pictures and wishes</h2><ul className="shelf -mx-5 mt-1 px-5 lg:mx-0 lg:px-0">{pictures.slice(0, 12).map(({ i, f }) => <li key={i.id} className="w-28 flex-none"><button className="w-full rounded-[18px] bg-card p-1.5 text-left" onClick={() => open({ kind: 'item', id: i.id })}>{f && <Picture id={f.id} name="" mime={f.mime} className="h-20 w-full rounded-[13px] object-cover" />}<span className="mt-1 line-clamp-2 px-1 text-[15px] leading-tight break-words">{i.title}</span></button></li>)}</ul></section>}
        {adding ? <AddDream area={a.id} onDone={() => add(false)} /> : <button className="btn-text -ml-2.5 self-start" onClick={() => add(true)}>Add a picture or wish here</button>}
        {s.filled.length > 0 && <Fold title="What filled this slice"><ul className="divide-y divide-hair">{s.filled.slice(0, 20).map((x) => <li key={x.key} className="flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 break-words">{x.text}</span><span className="flex-none text-[15px]">{x.date ? <span className="inline-block first-letter:uppercase">{dayWords(x.date, today).replace(/^on /, '')}</span> : ''}{x.points > 1 ? ` +${x.points}` : ''}</span></li>)}</ul></Fold>}
      </div></div>
    </section>
  )
}
