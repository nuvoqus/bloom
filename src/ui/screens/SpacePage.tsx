'use client'
import { AcademicSpace } from './Academic.tsx'
import { Certificates, TowardsCareer } from './Learn.tsx'
import { setDevice } from '../../core/device.ts'
import { PeopleDays } from './People.tsx'
import { isPlan } from '../../core/plans.ts'
import { PlanCards } from './Plans.tsx'
import { looksLikeOne, onTrack } from '../../core/learn.ts'
import { byRank } from '../../core/order.ts'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { asleep } from '../../core/day.ts'
import { fromYmd } from '../../core/dates.ts'
import { dumped, isDo } from '../../core/guess.ts'
import { ThoughtRow } from './Tools.tsx'
import { kindById, kindsOn } from '../../core/kinds.ts'
import { pageOf } from '../../core/items.ts'
import { Icon, type IconName } from '../art.tsx'
import { run, useBloom, useDevice } from '../ctx.tsx'
import { Capture } from '../parts.tsx'
import { Chores, isChore, Shopping, Week } from './Meals.tsx'
import { linesOf, wishOf } from '../../core/become.ts'
import { TopBack } from '../Top.tsx'
import { CardsFold } from './Cards.tsx'
import { HealthSpace } from './Health.tsx'
import { TaskList } from './Life.tsx'
import { MoneySpace } from './Money.tsx'
import { ResearchTools } from './Research.tsx'
import { Shelf } from './Space.tsx'
import { YearCard } from './Year.tsx'
import { Vision } from './Vision.tsx'

/** Spaces that are one kind of thing. Tabs would only be in the way. */
const PLAIN = ['journal', 'people', 'papers', 'dreams']
const longDay = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
type Tab = { id: string; label: string; body: React.ReactNode }

const Door = ({ href, icon, name, about }: { href: string; icon: IconName; name: string; about: string }) => <a href={href} className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name={icon} size={24} /></span><span className="min-w-0 flex-1 font-extrabold">{name}<span className="block text-[15px] font-normal text-soft">{about}</span></span><Icon name="next" size={20} /></a>
/** Which part of the wheel this space feeds. */
function Feeds({ id }: { id: string }) {
  const a = useBloom().areas.find((x) => x.pages.includes(id))
  return a ? <a href={`#life/part-${a.id}`} className="-mt-3 flex min-h-11 items-center justify-center gap-1.5 text-[15px]"><span aria-hidden="true">{a.emoji}</span><span>Counts for <b className="font-extrabold underline underline-offset-4">{a.name}</b> on your wheel</span></a> : null
}

/** Each space opens on what its name promises. To-dos and notes are the same two tabs everywhere. */
export function SpacePage({ id }: { id: string }) {
  const { shape, snap, today } = useBloom(), m = [...shape.pages, ...shape.waiting].find((x) => x.id === id)!, [on, setOn] = useState(0)
  if (PLAIN.includes(id)) return <><TopBack title={m.name} to="life" label="My Life" /><Feeds id={id} />{id === 'dreams' ? <Dreams /> : <>{id === 'people' && <PeopleDays />}{kindsOn(id).filter((k) => !k.screen).map((k, n) => <Shelf key={k.id} k={k} page={id} open={n === 0} />)}</>}{((id !== 'journal' && id !== 'dreams') || snap.tasks.some((t) => t.areaId === id)) && <Tasks id={id} name={m.name} quiet />}<Thoughts id={id} /></>
  if (id === 'study') return <LearningPage name={m.name} />
  const waiting = snap.tasks.filter((t) => t.status === 'open' && t.areaId === id && !t.assessmentId && !asleep(t, today) && !(id === 'home' && isChore(t))).length, shelf = (k: string, open = false) => <Shelf key={k} k={kindById(k)!} page={id} open={open} />, all = (ids: string[]) => ids.map((k, n) => shelf(k, n === 0))
  const own: Record<string, [string, React.ReactNode]> = {
    body: ['Check in', <HealthSpace key="h" />], money: ['Money', <MoneySpace key="m" />], meals: ['Shopping', <Shopping key="s" />],
    me: ['Habits', <div key="me" className="flex flex-col gap-3"><Door href="#life/habits" icon="sprout" name="Habit garden" about="Tap what you did today" /><Door href="#life/joys" icon="star" name="Little joys" about="Small pleasures to pick from" /><Door href="#life/manual" icon="heart" name="How I work best" about="Notes from you, for a harder day" />{shelf('routine', true)}</div>],
    research: ['Research', <div key="r" className="flex flex-col gap-3"><Door href="#life/read-papers" icon="book" name="Read a paper" about="In three small passes" />{all(['question', 'chapter', 'meeting', 'experiment', 'ethics'])}</div>],
    garden: ['Knowledge', <div key="g" className="flex flex-col gap-3">{all(['note', 'reading', 'learning'])}<Door href="#life/reading" icon="book" name="Books" about="Log the chapter you stop at" /><Thoughts id={id} /></div>],
    work: [m.name, <div key="w" className="flex flex-col gap-3"><TowardsCareer />{all(['application', 'portfolio', 'venture'])}</div>],
    trips: ['Trips', shelf('trip', true)], goals: ['Goals', <div key="g" className="flex flex-col gap-3"><YearCard />{all(['goal', 'project'])}</div>], create: ['Making', shelf('spark', true)],
  }
  const todo: Tab = { id: 'todo', label: `To do${waiting ? ` ${waiting}` : ''}`, body: <>{id === 'home' && <Chores />}<Tasks id={id} name={m.name} />{(!['research', 'garden', 'goals'].includes(id) || (id !== 'goals' && snap.items.some((i) => i.kind === 'project' && pageOf(i) === id))) && shelf('project')}{id === 'meals' && <><Thoughts id={id} />{shelf('note')}</>}</> }
  const notes: Tab = { id: 'notes', label: id === 'research' ? 'Library' : 'Notes', body: <><Thoughts id={id} />{all(id === 'research' ? ['paper', 'note', 'claim', 'search', 'method', 'dataset', 'decision'] : ['note'])}{id === 'research' && <ResearchTools />}</> }
  const mine = own[id], tabs: Tab[] = [...(mine ? [{ id: 'own', label: mine[0], body: mine[1] }] : []), ...(id === 'meals' ? [{ id: 'meals', label: 'Meals', body: <><Week />{shelf('meal', true)}</> }] : []), todo, ...(id === 'meals' || id === 'garden' ? [] : [notes])], tab = tabs[Math.min(on, tabs.length - 1)]!
  return (
    <>
      <TopBack title={m.name} to="life" label="My Life" /><Feeds id={id} />
      <div role="group" aria-label={`Parts of ${m.name}`} className="flex rounded-full bg-rest p-1">{tabs.map((t, n) => <button key={t.id} aria-pressed={tab === t} className={`min-h-11 flex-1 rounded-full px-1 text-[15px] ${tab === t ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => setOn(n)}>{t.label}</button>)}</div>
      {tab.body}
    </>
  )
}
/** One board and one way to add. Anything the board leaves out is in the list under it. */
function Dreams() {
  const { snap } = useBloom(), used = new Set(linesOf(snap.items).on.flatMap((l) => wishOf(l, snap.items)?.id ?? [])), wishes = snap.items.filter((i) => i.kind === 'dream'), lines = snap.items.some((i) => i.kind === 'become')
  return <><section aria-labelledby="wishes"><h2 id="wishes" className="mb-2 text-xl">Pictures and wishes</h2><Vision /></section>{(wishes.length > 8 || wishes.some((i) => used.has(i.id))) && <Shelf k={kindById('dream')!} page="dreams" open={false} title="All of them as a list" add={false} />}<Shelf k={kindById('value')!} page="dreams" open={false} />{lines && <Shelf k={kindById('become')!} page="dreams" open={false} title="Who I’m becoming" add={false} />}</>
}

/** Learning has two sides that never mix: certificates for work, and a degree. Notes serve both. It opens where it was left. */
function LearningPage({ name }: { name: string }) {
  const { snap } = useBloom(), todos = snap.tasks.filter((t) => t.status === 'open' && t.areaId === 'study' && !t.assessmentId && !looksLikeOne(t)).length, side = useDevice().learnSide ?? (snap.courses.length && !onTrack(snap.courses, 'career').length ? 'degree' : 'career'), sides = [['career', 'Certificates'], ['degree', 'Academic'], ['notes', 'Notes']] as const
  return (
    <>
      <TopBack title={name} to="life" label="My Life" />
      <div role="group" aria-label={`Parts of ${name}`} className="flex rounded-full bg-rest p-1">{sides.map(([p, label]) => <button key={p} aria-pressed={side === p} className={`min-h-11 flex-1 rounded-full px-1 text-[15px] ${side === p ? 'bg-card font-extrabold shadow-sm' : ''}`} onClick={() => setDevice({ learnSide: p })}>{label}</button>)}</div>
      {side === 'career' ? <Certificates /> : side === 'degree' ? <AcademicSpace /> : <><Tasks id="study" name={name} /><Thoughts id="study" />{kindsOn('study').filter((k) => !k.screen && k.id !== 'degree').concat(kindById('note')!).map((k, n) => <Shelf key={k.id} k={k} page="study" open={n === 0} />)}<CardsFold /></>}
      {side !== 'notes' && todos > 0 && <button className="btn-text -ml-2.5 self-start text-left" onClick={() => setDevice({ learnSide: 'notes' })}>{todos === 1 ? '1 other to-do is' : `${todos} other to-dos are`} under Notes</button>}
    </>
  )
}
const Summary = ({ children }: { children: React.ReactNode }) => <summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">{children}</summary>
function Tasks({ id, name, quiet = false }: { id: string; name: string; quiet?: boolean }) {
  const { snap, shape, today, go } = useBloom(), all = snap.tasks.filter((t) => t.areaId === id && !t.assessmentId && !(id === 'home' && isChore(t))), plans = all.filter((t) => isPlan(t) && isDo(t)), rows = all.filter((t) => t.status === 'open' && !plans.includes(t) && (quiet || isDo(t))), later = rows.filter((t) => asleep(t, today))
  const here = byRank(rows.filter((t) => !later.includes(t)).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.minutes - b.minutes || a.createdAt - b.createdAt), (t) => t.rank, (t) => !!t.due), done = all.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 20), empty = !all.some((t) => t.status === 'open') && !shape.busy.includes(id)
  return (
    <section aria-label="To do" className="flex flex-col gap-2">
      {plans.length > 0 && <div className="mb-3"><h2 className="mb-2 text-xl">Looking forward to</h2><PlanCards list={plans} label={`Plans in ${name}`} /></div>}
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
