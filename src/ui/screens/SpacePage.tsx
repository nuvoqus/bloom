'use client'
import { AcademicSpace } from './Academic.tsx'
import { Certificates, TowardsCareer } from './Learn.tsx'
import { setDevice } from '../../core/device.ts'
import { PeopleDays } from './People.tsx'
import { looksLikeOne, onTrack } from '../../core/learn.ts'
import { byRank } from '../../core/order.ts'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { asleep } from '../../core/day.ts'
import { fromYmd } from '../../core/dates.ts'
import { dumped, isDo } from '../../core/guess.ts'
import { ThoughtRow } from './Tools.tsx'
import { calls, pageOf } from '../../core/items.ts'
import { kindById, kindsOn, type KindDef } from '../../core/kinds.ts'
import { Icon } from '../art.tsx'
import { run, useBloom, useDevice } from '../ctx.tsx'
import { Capture } from '../parts.tsx'
import { TopBack } from '../Top.tsx'
import { CardsFold } from './Cards.tsx'
import { HealthSpace } from './Health.tsx'
import { TaskList } from './Life.tsx'
import { MoneySpace } from './Money.tsx'
import { ResearchTools } from './Research.tsx'
import { Shelf, SpaceRow } from './Space.tsx'
import { YearCard } from './Year.tsx'
import { Vision } from './Vision.tsx'

/** Kinds that move along are projects. These have a state too, but people look them up more than they work on them. */
const LOOKED_UP = ['paper', 'claim', 'reading', 'portfolio']
/** Spaces that are one kind of thing. Tabs would only be in the way. */
const PLAIN = ['journal', 'people', 'papers', 'dreams']
const longDay = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
type Part = 'own' | 'next' | 'projects' | 'notes'

function shelvesOf(page: string): { projects: KindDef[]; notes: KindDef[] } {
  const own = kindsOn(page).filter((k) => !k.screen), work = own.filter((k) => k.states && !LOOKED_UP.includes(k.id)), look = own.filter((k) => !work.includes(k)), add = (l: KindDef[], id: string) => (l.some((k) => k.id === id) ? l : [...l, kindById(id)!])
  return { projects: page === 'study' || page === 'research' || page === 'garden' ? work : add(work, 'project'), notes: add(look, 'note') }
}

export function SpacePage({ id }: { id: string }) {
  const { shape } = useBloom(), m = [...shape.pages, ...shape.waiting].find((x) => x.id === id)!, first: Part = id === 'body' || id === 'money' ? 'own' : 'next', [part, setPart] = useState<Part>(first)
  if (PLAIN.includes(id)) return <><TopBack title={m.name} to="life" label="My Life" />{id === 'dreams' && <><section aria-labelledby="wishes"><h2 id="wishes" className="mb-2 text-xl">Pictures and wishes</h2><Vision /></section></>}{id === 'people' && <PeopleDays />}{kindsOn(id).filter((k) => k.screen !== 'people').map((k, n) => <Shelf key={k.id} k={k} page={id} open={n === 0} />)}{(id !== 'journal' || shape.busy.includes(id)) && <Tasks id={id} name={m.name} quiet />}</>
  if (id === 'study') return <LearningPage name={m.name} />
  const { projects, notes } = shelvesOf(id), tabs: [Part, string][] = [...(first === 'own' ? [['own', id === 'money' ? 'Money' : 'Check in'] as [Part, string]] : []), ['next', 'Next'], ...(first === 'own' ? [] : [['projects', 'Projects'] as [Part, string]]), ['notes', first === 'own' ? 'More' : 'Notes']]
  return (
    <>
      <TopBack title={m.name} to="life" label="My Life" />
      <div role="group" aria-label={`Parts of ${m.name}`} className="flex rounded-full bg-rest p-1">{tabs.map(([p, label]) => <button key={p} aria-pressed={part === p} className={`min-h-11 flex-1 rounded-full px-1 text-[15px] ${part === p ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => setPart(p)}>{label}</button>)}</div>
      {part === 'own' && (id === 'money' ? <MoneySpace /> : <HealthSpace />)}
      {id === 'goals' && part === 'next' && <YearCard />}
      {part === 'next' && id === 'research' && <a href="#life/papers" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="book" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">Read a paper<span className="block text-[15px] font-normal text-soft">In three small passes</span></span><Icon name="next" size={20} /></a>}
      {part === 'next' && <Next id={id} name={m.name} />}
      {part === 'projects' && <>{projects.map((k, n) => <Shelf key={k.id} k={k} page={id} open={n === 0} />)}</>}
      {part === 'notes' && <>{id === 'garden' && <a href="#life/reading" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="book" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">Books<span className="block text-[15px] font-normal text-soft">Log the chapter you stop at</span></span><Icon name="next" size={20} /></a>}<Thoughts id={id} />{first === 'own' && projects.map((k) => <Shelf key={k.id} k={k} page={id} open={false} />)}{notes.map((k, n) => <Shelf key={k.id} k={k} page={id} open={n === 0} />)}{id === 'research' && <ResearchTools />}</>}
    </>
  )
}

/** Learning has two sides that never mix: certificates for work, and a degree. Notes serve both. It opens where it was left. */
function LearningPage({ name }: { name: string }) {
  const { snap } = useBloom(), todos = snap.tasks.filter((t) => t.status === 'open' && t.areaId === 'study' && !t.assessmentId && !looksLikeOne(t)).length, side = useDevice().learnSide ?? (snap.courses.length && !onTrack(snap.courses, 'career').length ? 'degree' : 'career'), sides = [['career', 'Certificates'], ['degree', 'Academic'], ['notes', 'Notes']] as const
  return (
    <>
      <TopBack title={name} to="life" label="My Life" />
      <div role="group" aria-label={`Parts of ${name}`} className="flex rounded-full bg-rest p-1">{sides.map(([p, label]) => <button key={p} aria-pressed={side === p} className={`min-h-11 flex-1 rounded-full px-1 text-[15px] ${side === p ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => setDevice({ learnSide: p })}>{label}</button>)}</div>
      {side === 'career' ? <Certificates /> : side === 'degree' ? <AcademicSpace /> : <><Tasks id="study" name={name} /><Thoughts id="study" />{kindsOn('study').filter((k) => !k.screen && k.id !== 'degree').concat(kindById('note')!).map((k, n) => <Shelf key={k.id} k={k} page="study" open={n === 0} />)}<CardsFold /><Next id="study" name={name} tasks={false} /></>}
      {side !== 'notes' && todos > 0 && <button className="btn-text -ml-2.5 self-start text-left" onClick={() => setDevice({ learnSide: 'notes' })}>{todos === 1 ? '1 other to-do is' : `${todos} other to-dos are`} under Notes</button>}
    </>
  )
}
/** What to do here, soonest first, and what was touched last. */
function Next({ id, name, tasks = true }: { id: string; name: string; tasks?: boolean }) {
  const { snap, today } = useBloom(), mine = snap.items.filter((i) => pageOf(i) === id && !kindById(i.kind)?.screen)
  const dated = mine.map((i) => ({ i, d: calls(i, today) })).filter((x) => x.d).sort((a, b) => a.d!.localeCompare(b.d!)).slice(0, 4).map((x) => x.i), last = mine.filter((i) => !dated.includes(i)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3)
  return (
    <>
      {id === 'work' && <TowardsCareer />}
      {dated.length > 0 && <section aria-label="Dates"><h2 className="text-xl">Dates ahead</h2><ul className="card mt-2 divide-y divide-hair py-1">{dated.map((i) => <SpaceRow key={i.id} i={i} />)}</ul></section>}
      {tasks && <Tasks id={id} name={name} />}
      {last.length > 0 && <section aria-label="Lately"><h2 className="text-xl">Lately</h2><ul className="card mt-2 divide-y divide-hair py-1">{last.map((i) => <SpaceRow key={i.id} i={i} />)}</ul></section>}
    </>
  )
}

const Summary = ({ children }: { children: React.ReactNode }) => <summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">{children}</summary>
function Tasks({ id, name, quiet = false }: { id: string; name: string; quiet?: boolean }) {
  const { snap, shape, today, go } = useBloom(), all = snap.tasks.filter((t) => t.areaId === id && !t.assessmentId), rows = all.filter((t) => t.status === 'open' && (quiet || isDo(t))), later = rows.filter((t) => asleep(t, today))
  const here = byRank(rows.filter((t) => !later.includes(t)).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.minutes - b.minutes || a.createdAt - b.createdAt), (t) => t.rank, (t) => !!t.due), done = all.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 20), empty = !all.some((t) => t.status === 'open') && !shape.busy.includes(id)
  return (
    <section aria-label="To do" className="flex flex-col gap-2">
      {(here.length > 0 || !quiet) && <h2 className="text-xl">{id === 'study' ? 'To-dos for learning' : 'To do'}</h2>}
      {here.length > 0 ? <TaskList name={`${name} tasks`} list={here} order /> : !quiet && <p className="text-soft">Nothing waiting here.</p>}
      <Capture label={`Add to ${name}`} placeholder={quiet || id === 'study' ? 'Add something to do' : `Add to ${name}`} button="Add" more={{ areaId: id }} />
      {later.length > 0 && <details><Summary>Resting until later ({later.length})</Summary><TaskList name="resting tasks" list={later} side={(t) => longDay(t.wakes!)} /></details>}
      {done.length > 0 && <details><Summary>Finished lately</Summary><TaskList name="finished tasks" list={done} /></details>}
      {empty && id !== 'journal' && <button className="btn-text -ml-2.5 self-start" onClick={() => run(act.setModule(id, false)).then((ok) => { if (ok) go('life') })}>Hide this space</button>}
    </section>
  )
}
/** Thoughts, ideas and worries sorted into this space from the Inbox. */
function Thoughts({ id }: { id: string }) {
  const { snap } = useBloom(), [on, set] = useState<string | null>(null), list = dumped(snap.thoughts ?? []).filter((t) => t.areaId === id).sort((a, b) => b.updatedAt - a.updatedAt)
  return list.length ? <section aria-label="Thoughts and ideas"><h2 className="text-xl">Thoughts and ideas</h2><ul className="mt-2 flex flex-col gap-2.5">{list.map((t) => <ThoughtRow key={t.id} t={t} on={on === t.id} toggle={() => set(on === t.id ? null : t.id)} />)}</ul></section> : null
}
