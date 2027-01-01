'use client'
import { progress } from '../../steps/tiny.ts'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { remove, unarchive } from '../../core/actions.ts'
import { inOrder } from '../../core/order.ts'
import { useArrange } from '../arrange.ts'
import { Arranger } from '../Arranger.tsx'
import { dueText } from '../../core/day.ts'
import type { ModuleDef } from '../../core/modules.ts'
import type { Task } from '../../core/types.ts'
import { setDevice } from '../../core/device.ts'
import { minutes, run, useBloom, useDevice } from '../ctx.tsx'
import { Icon, type IconName } from '../art.tsx'
import { Top, TopBack } from '../Top.tsx'
import { VoiceNotes } from '../Voice.tsx'
import { Capture } from '../parts.tsx'
import { isPage } from '../../core/modules.ts'
import { dumped, inboxOf, isDo, isTask, kept } from '../../core/guess.ts'
import { isPlan, planDay } from '../../core/plans.ts'
import { toBuy } from '../../core/meals.ts'
import { over, pageOf } from '../../core/items.ts'
import { Kept, KIND_NAMES, Sort } from './Sort.tsx'
import { HabitGarden } from './Habits.tsx'
import { Papers } from './Papers.tsx'
import { Jar, JarCard } from './Jar.tsx'
import { Reading } from './Reading.tsx'
import { BrainDump, Joys, Manual } from './Tools.tsx'
import { Year, YearCard } from './Year.tsx'
import { SpacePage } from './SpacePage.tsx'
import { PartMark, PartName, PartPage } from './Part.tsx'
import { Board } from './Wheel.tsx'

export function TaskRow({ t, side, move }: { t: Task; side?: string; move?: string }) {
  const { open, today } = useBloom(), { done, of } = progress(t)
  return <li data-move={move}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'task', id: t.id })}><PartMark t={t} /><span className="min-w-0 flex-1 break-words">{t.title}<PartName t={t} />{of > 0 && <span className="block text-[15px] text-soft">{done} of {of} subtasks done</span>}</span><span className="flex-none text-[15px] text-soft">{side ?? (isPlan(t) ? planDay(t, today) : minutes(t.minutes))}</span></button></li>
}
/** A list of tasks. Edit puts a Delete beside each one. With `order` they can be dragged into the person's own order. */
export function TaskList({ list, side, name, order }: { list: Task[]; side?: (t: Task) => string; name: string; order?: boolean }) {
  const { open } = useBloom(), [edit, setEdit] = useState(false), [moving, setMoving] = useState(false), a = useArrange(list.map((t) => t.id), (ids) => run(act.orderTasks(ids))), by = new Map(list.map((t) => [t.id, t])), can = order && list.length > 1
  if (!list.length) return null
  if (can && moving) return <Arranger what="task" list={list.map((t) => ({ id: t.id, name: t.title }))} save={act.orderTasks} usual={list.some((t) => t.rank !== undefined) ? () => act.orderTasks(list.map((t) => t.id), true) : undefined} done={() => setMoving(false)} />
  return (
    <div className="mt-2">
      <ul {...(can && !edit ? a.bind : {})} className={`card divide-y divide-hair py-1 ${can && !edit ? 'movable' : ''}`}>{(can ? a.ids.flatMap((id) => by.get(id) ?? []) : list).map((t) => edit ? <li key={t.id} className="flex items-center justify-between gap-3 py-1"><button className="min-h-12 min-w-0 flex-1 text-left break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button><button className="btn btn-soft flex-none" aria-label={`Delete ${t.title}`} onClick={() => run(remove(t.id))}>Delete</button></li> : <TaskRow key={t.id} t={t} side={side?.(t)} move={can ? t.id : undefined} />)}</ul>
      <div className="flex flex-wrap justify-between gap-x-3"><button className="btn-text -ml-2.5" aria-label={edit ? `Finish editing ${name}` : `Edit ${name}`} onClick={() => setEdit(!edit)}>{edit ? 'Finish editing' : 'Edit'}</button>{can && !edit && <button className="btn-text -mr-2.5" onClick={() => setMoving(true)}>Change the order</button>}</div>
    </div>
  )
}
const icons: Record<string, IconName> = { home: 'home', me: 'heart', body: 'leaf', money: 'coin', meals: 'sprout', study: 'book', work: 'work', trips: 'palette', goals: 'star', research: 'search', garden: 'bulb', people: 'people', create: 'palette', dreams: 'moon', papers: 'box' }
const TILE = 'flex min-h-[92px] w-full flex-col items-start justify-center gap-0.5 rounded-[18px] px-3.5 py-2.5 text-left'
export function PageTile({ m, about, onClick }: { m: ModuleDef; about?: string; onClick: () => void }) {
  return <button onClick={onClick} className={TILE} style={{ background: `var(--${m.tint})` }}><Icon name={icons[m.id] ?? 'star'} size={24} /><span className="font-title text-[17px]">{m.name}</span>{about && <span className="text-[15px]">{about}</span>}</button>
}
interface Tile { id: string; name: string; about: string; tint: string; icon: IconName; go: () => void }
/** The boxes, in the person's own order: hold one and drag it, or change the order with taps. */
function Tiles({ list }: { list: Tile[] }) {
  const { snap } = useBloom(), [edit, setEdit] = useState(false), usual = list.map((t) => t.id), a = useArrange(inOrder(usual, (x) => x, snap.prefs.tiles), (ids) => run(act.orderTiles(ids))), by = new Map(list.map((t) => [t.id, t])), held = a.picked ? by.get(a.picked) : undefined
  return (
    <section aria-labelledby="pages" className="flex flex-col gap-2.5"><h2 id="pages" className="text-xl">Spaces</h2>
      {edit && <p role="status" className="rounded-[18px] bg-rest px-4 py-2.5">{held ? `Now tap the box whose place ${held.name} should take.` : 'Tap a box, then tap where it should go.'}</p>}
      <div {...a.bind} className="movable grid auto-rows-fr grid-cols-2 gap-2.5 sm:grid-cols-3">{a.ids.flatMap((id) => { const t = by.get(id); return t ? [<button key={id} data-move={id} aria-pressed={edit ? a.picked === id : undefined} aria-label={!edit ? undefined : !held ? `Move ${t.name}` : a.picked === id ? `${t.name}, leave it here` : `Put ${held.name} where ${t.name} is`} onClick={() => (edit ? a.tap(id) : t.go())} className={`${TILE} ${edit ? (a.picked === id ? 'outline-3 outline-accent' : 'outline-2 outline-line outline-dashed') : ''}`} style={{ background: `var(--${t.tint})` }}><Icon name={t.icon} size={24} /><span className="font-title text-[17px]">{t.name}</span><span className="line-clamp-2 text-[15px]">{t.about}</span></button>] : [] })}</div>
      <div className="-my-1.5 flex flex-wrap items-center justify-between gap-x-3">{edit ? <><button className="btn-text -ml-2.5" onClick={() => { setEdit(false); a.drop() }}>Done moving</button>{snap.prefs.tiles && <button className="btn-text -mr-2.5" onClick={() => { a.drop(); void run(act.orderTiles(null)) }}>Usual order</button>}</> : <><button className="btn-text -ml-2.5" onClick={() => setEdit(true)}>Change the order</button>{!snap.prefs.tiles && <span className="text-[15px] text-soft">or hold a box and drag</span>}</>}</div>
    </section>
  )
}
/** Every part of life in one place: what is not sorted yet, then a space for each part. */
export function Life() {
  const { snap, shape, today, part, open, go } = useBloom(), d = useDevice(), waiting = inboxOf(snap).length, loose = kept(snap.tasks).length, habits = snap.items.filter((i) => i.kind === 'habit' && i.state === 'on').length, ideas = dumped(snap.thoughts ?? []).length, shelf = [...snap.tasks, ...(snap.thoughts ?? [])].filter(shelved).length, books = snap.items.filter((i) => i.kind === 'book'), now = books.filter((i) => i.state === 'now').length
  if (part === 'inbox') return <Inbox />
  if (part?.startsWith('part-')) return <PartPage key={part} id={part.slice(5)} />
  if (part === 'archive') return <Archive />
  if (part === 'sort') return <Sort />
  if (part === 'kept') return <Kept />
  if (part === 'habits') return <HabitGarden />
  if (part === 'reading' || part === 'new-book') return <Reading />
  if (part === 'read-papers') return <Papers />
  if (part === 'jar' || part?.startsWith('jar-')) return <Jar part={part} />
  if (part === 'joys') return <Joys />
  if (part === 'year') return <Year />
  if (part === 'ideas') return <BrainDump key="ideas" first="idea" />
  if (part === 'thoughts') return <BrainDump />
  if (part === 'manual') return <Manual />
  if (isPage(part)) return <SpacePage key={part} id={part} />
  const about = (m: ModuleDef) => {
    const shop = m.id === 'meals' ? toBuy(snap.items).length : 0, here = snap.tasks.filter((t) => t.status === 'open' && t.areaId === m.id && !t.assessmentId && isDo(t)), going = snap.items.filter((i) => i.kind === 'project' && pageOf(i) === m.id && !over(i)).length, due = m.id === 'study' ? snap.assessments.filter((a) => a.status === 'open' && a.due).sort((a, b) => a.due!.localeCompare(b.due!))[0] : undefined
    return due ? dueText(due.due!, today) : shop ? `${shop} to buy` : here.length ? (here.length === 1 ? '1 task' : `${here.length} tasks`) : going ? (going === 1 ? '1 project' : `${going} projects`) : m.about
  }
  const tiles: Tile[] = [...shape.pages.filter((m) => m.id !== 'journal').map((m): Tile => ({ id: m.id, name: m.name, about: about(m), tint: m.tint, icon: icons[m.id] ?? 'star', go: () => open({ kind: 'page', id: m.id }) })), ...(habits ? [{ id: 'habits', name: 'Habits', about: habits === 1 ? '1 plant' : `${habits} plants`, tint: 'mint', icon: 'sprout' as const, go: () => go('life', 'habits') }] : []), ...(books.length ? [{ id: 'reading', name: 'Books', about: now ? `${now} on the go` : `${books.length} on your shelf`, tint: 'butter', icon: 'book' as const, go: () => go('life', 'reading') }] : [])]
  return (
    <>
      <Top title="My Life" gear />
      {!d.knowsSettings && snap.tasks.some((t) => t.createdAt < MOVED) && <p className="flex items-center justify-between gap-2 rounded-[18px] bg-rest py-2 pr-2 pl-4"><span>“How Bloom fits you” is now Settings, the wheel at the top. Spaces and your Inbox live here.</span><button className="btn-text flex-none" onClick={() => setDevice({ knowsSettings: true })}>Got it</button></p>}
      <Board />
      <a href="#life/inbox" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="box" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">Inbox</span><span className="text-[15px] text-soft">{waiting ? `${waiting} to sort, no rush` : 'Empty'}</span><Icon name="next" size={20} /></a>
      <Tiles list={tiles} />
      <YearCard />
      <JarCard />
      <section aria-labelledby="more"><h2 id="more" className="text-xl">More for you</h2><ul className="card mt-2 divide-y divide-hair py-1">
        <More icon="pencil" name="Journal" href="#life/journal" />{!books.length && <More icon="book" name="Books" side="Log chapters" href="#life/reading" />}<More icon="search" name="Research papers" href="#life/read-papers" />{!habits && <More icon="sprout" name="Habit garden" href="#life/habits" />}<More icon="wind" name="Brain dump" side={ideas ? String(ideas) : undefined} href="#life/thoughts" /><More icon="star" name="Little joys" href="#life/joys" /><More icon="heart" name="How I work best" href="#life/manual" />{loose > 0 && <More icon="box" name="Kept tasks" side={String(loose)} href="#life/kept" />}{shelf > 0 && <More icon="box" name="Archive" side={String(shelf)} href="#life/archive" />}</ul></section>
      <button className="btn btn-soft" onClick={() => go('settings', 'spaces')}>Add a space</button>
      <VoiceNotes />
    </>
  )
}
const More = ({ icon, name, side, href }: { icon: IconName; name: string; side?: string; href: string }) => <li><a href={href} className="flex min-h-13 items-center gap-3 py-2"><span className="text-accent"><Icon name={icon} size={22} /></span><span className="min-w-0 flex-1">{name}</span>{side && <span className="text-[15px] text-soft">{side}</span>}<Icon name="next" size={18} /></a></li>
function Inbox() {
  const { snap, today, list } = useBloom(), [all, setAll] = useState(false), inbox = inboxOf(snap), some = all || inbox.length <= 12 ? inbox : inbox.slice(0, 10)
  const side = (t: Task) => (list.all.includes(t) ? 'Today' : t.withWho ? `With ${t.withWho}` : t.due ? dueText(t.due, today) : t.kind ? KIND_NAMES[t.kind] : isTask(t) ? '' : 'Maybe a thought')
  return (
    <>
      <TopBack title="Inbox" to="life" label="My Life" />
      <p className="text-center text-[15px] text-soft">Nothing here is urgent. Sort one, some or none.</p>
      {inbox.length > 0 && <a href="#life/sort" className="btn btn-main flex items-center justify-center">Sort one at a time</a>}
      <Capture label="Add to your Inbox" placeholder="What’s on your mind?" button="Save" />
      {inbox.length ? <TaskList name="Inbox" list={some} side={side} /> : <p className="text-center">Empty. What you save with + lands here.</p>}
      {some.length < inbox.length && <button className="btn-text -ml-2.5 self-start" onClick={() => setAll(true)}>Show all {inbox.length}</button>}
    </>
  )
}
/** Steps of a dropped assignment stay with that assignment. */
const shelved = (t: Task) => t.status === 'dropped' && !t.assessmentId && !t.turned
function Archive() {
  const { snap, open } = useBloom(), list = [...snap.tasks, ...(snap.thoughts ?? [])].filter(shelved).sort((a, b) => b.updatedAt - a.updatedAt)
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
