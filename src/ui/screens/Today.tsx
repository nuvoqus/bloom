'use client'
import { sayParts } from '../../core/under.ts'
import { readOn, sayRead } from '../../core/books.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Attention, Block, BlockId, BlockVariant, Energy, Intent, Task } from '../../core/types.ts'
import { dueSoon, fits, INTENTS, toSort } from '../../core/compose.ts'
import { say } from '../../core/change.ts'
import { asksFirst, budgetOf, capOf, dueText, freeNow, lightAt, ROOM_MAX, suggest } from '../../core/day.ts'
import { progress, smaller, tinyStep } from '../../steps/tiny.ts'
import { Icon, Weather } from '../art.tsx'
import { useSwipe } from '../swipe.ts'
import { Top } from '../Top.tsx'
import * as act from '../../core/actions.ts'
import { fromYmd } from '../../core/dates.ts'
import { clock, minutes, run, useBloom } from '../ctx.tsx'
import { learntOn } from '../../core/learn.ts'
import { sayLearnt } from './Learn.tsx'
import { useArrange } from '../arrange.ts'
import { Arranger } from '../Arranger.tsx'
import { HabitTaps } from './Habits.tsx'
import { FirstToday, JarAlone, JarChip, LidOn } from './Jar.tsx'
import { Glance, Hero, Note, Spike, Targets } from './Dash.tsx'
import { CloudPet } from '../Sky.tsx'
import { Capture, Choice, Dialog, Fold, Switch } from '../parts.tsx'
import { smallest, steppedOn } from '../../core/steps.ts'
import { CardSteps } from './Steps.tsx'
import { showedUp } from '../../core/honest.ts'
import { dosesOn } from '../../core/health.ts'
import { coming, type Item } from '../../core/study.ts'
import { ItemRow, target, when } from './Calendar.tsx'
import { StudyBlock } from './Study.tsx'
import { TaskRow } from './Life.tsx'
import { Fed, PartChip, PartMark, PartName } from './Part.tsx'
import { hellos } from '../../core/items.ts'
import { ThoughtRow, WaitingCard } from './Tools.tsx'
import { dumped } from '../../core/guess.ts'
import { MoneyToday } from './Money.tsx'
import { CheckInBlock, MedsToday } from './Health.tsx'
import { pauseOrGo, reading } from './Clock.tsx'
import { PlanAhead } from './Deck.tsx'
import { MonthShelf } from './Reading.tsx'
import { DayShape } from './Blocks.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'

const weathers: { value: Energy; label: string }[] = [{ value: 'low', label: 'Misty' }, { value: 'mid', label: 'Cloudy' }, { value: 'high', label: 'Sunny' }]
const prizes: StickerName[] = ['heart', 'star', 'flower', 'sun']
const bars = ['#ee9db7', '#f3cd79', '#a3c0ea']
const longDay = (today: string) => fromYmd(today).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const hello = (now: number) => { const h = new Date(now).getHours(); return h < 4 ? 'Still up?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }
export function Today() {
  const { snap, today, now, day, shape, live, list, awayDays, go } = useBloom(), w = shape.workspace
  if (snap.prefs.askFirst !== false && asksFirst(day, !!live || list.done.length > 0)) return <FirstOpen />
  const left = snap.tasks.filter((t) => t.status === 'open' && t.anchorDate !== null && t.anchorDate < today && t.id !== snap.prefs.nowTaskId).length
  // The next thing leads, unless the person asked for something else today or only wants the essentials.
  const shown = w.blocks.filter((b) => b.id !== 'due' || coming(snap, today).some((i) => i.date > today))
  const lead = !day.survival && (!day.intent || ['plan', 'start', 'focus'].includes(day.intent)), blocks = lead ? [...shown.filter((b) => b.id === 'anchors'), ...shown.filter((b) => b.id !== 'anchors')] : shown
  return (
    <>
      <Top title="Today" sub={longDay(today)} />
      <Hero hello={hello(now)} />
      <Mood />
      {snap.prefs.glance !== false && !day.survival && <Glance />}
      {!day.survival && <DayShape />}
      <WaitingCard />
      {!day.survival && <LidOn />}
      {(awayDays >= 3 || left > 0) && !day.survival && (
        <section className="flex items-center justify-between gap-3 rounded-[18px] bg-rest py-2 pr-2 pl-4" aria-label="Welcome back">
          <p>{awayDays >= 3 && <b>Good to see you. </b>}{left > 0 ? `${left === 1 ? 'One thing is' : `${left} things are`} left from before.` : 'Start anywhere.'}</p>
          {left > 0 ? <button className="btn btn-soft flex-none bg-card" onClick={() => go('reset', 'sort')}>Sort</button> : day.intent !== 'sort' && toSort(snap.tasks, today, now).length > 0 && <button className="btn btn-soft flex-none bg-card" onClick={() => run(act.setIntent('sort'))}>Look through</button>}
        </section>
      )}
      <div className={blocks.length > 1 ? 'columns' : 'flex flex-col gap-5 lg:max-w-xl [&>div]:flex [&>div]:flex-col [&>div]:gap-5'}><div>{blocks.slice(0, 1).map(show)}</div><div>{blocks.slice(1).map(show)}
        {!day.survival && snap.prefs.shelf !== false && <MonthShelf />}
        {new Date(now).getHours() >= 16 && !day.survival && <PlanAhead />}
        {shape.offer && (
          <section className="card" aria-labelledby="offer">
            <h2 id="offer" className="text-xl">{shape.offer.title}</h2><p className="mt-1 text-soft">{shape.offer.reason}</p>
            <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => run(act.answerOffer(shape.offer!, true))}>{shape.offer.yes}</button><button className="btn btn-soft" onClick={() => run(act.answerOffer(shape.offer!, false))}>No thanks</button></div>
          </section>
        )}
        <button className="btn-text self-center" onClick={() => go('settings', 'today')}>Edit Today</button>
      </div></div>
    </>
  )
}
const show = (b: Block) => { const View = views[b.id]; return <div key={b.id} data-block={b.id} data-variant={b.variant}><View variant={b.variant} /></div> }

/** The first look of the day: how the person is, and what cannot be missed. No list to choose from yet. */
function FirstOpen() {
  const { snap, today, now, awayDays, open } = useBloom(), all = coming(snap, today), must = all.filter((i) => i.date <= today && i.kind !== 'aim'), soon = all.filter((i) => i.date > today).length
  return (
    <>
      <Top title={awayDays >= 3 ? 'Good to see you' : hello(now)} sub={longDay(today)} />
      <div className="decor mx-auto -my-2 w-[min(62%,250px)] short:w-[40%]"><CloudPet asleep={lightAt(now) === 'night'} /></div>
      <section aria-labelledby="weather"><h2 id="weather" className="text-xl">How’s your inner weather?</h2><p className="mb-2.5 text-[15px] text-soft">Optional. It sets how much today asks of you.</p>
        <WeatherRow />
        <div className="mt-1 flex justify-between"><button className="btn-text -ml-2.5" onClick={() => open({ kind: 'adjust' })}>Add body and attention</button><button className="btn-text -mr-2.5" onClick={() => run(act.skipCheckIn())}>Skip</button></div></section>
      {dosesOn(snap, today).some((d) => !d.taken) && <MedsToday />}
      <section aria-labelledby="must"><h2 id="must" className="text-xl">Can’t be missed today</h2>
        {must.length ? <ul className="card mt-2 divide-y divide-hair py-1">{must.map((i) => <MustRow key={`${i.kind}${i.id}${i.date}`} i={i} />)}</ul> : <p className="mt-1 text-soft">Nothing booked or due today.</p>}
        {soon > 0 && <p className="mt-2 text-[15px] text-soft">{soon === 1 ? 'One thing is' : `${soon} things are`} coming up in the next days.</p>}</section>
      <p className="text-[15px] text-soft">Your task list waits until you’ve checked in or skipped.</p>
    </>
  )
}
/** Something booked or due, with its time or what it is. */
function MustRow({ i }: { i: Item }) {
  const { today, open } = useBloom()
  return <li><button className="flex min-h-13 w-full items-center gap-3 py-1.5 text-left" onClick={() => open(target(i))}><span className="text-accent"><Icon name={i.kind === 'bill' ? 'coin' : i.kind === 'work' ? 'book' : i.kind === 'aim' ? 'star' : 'clock'} size={24} /></span><span className="min-w-0 flex-1 break-words">{i.title}</span><span className="max-w-[48%] flex-none text-right text-[15px] text-soft">{when(i, today).replace(/^Today, /, '')}</span></button></li>
}
function WeatherRow() {
  const { day } = useBloom()
  return <div role="group" aria-label="Inner weather" className="flex gap-2.5">{weathers.map((w) => { const on = day.energy === w.value; return <button key={w.value} aria-pressed={on} onClick={() => run(act.setEnergy(w.value))} className={`flex min-h-22 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] border-2 ${on ? 'border-accent bg-rest font-extrabold' : 'border-hair bg-card'}`}><Weather of={w.value} />{w.label}</button> })}</div>
}
/** One line that says what kind of day it is, and how much it holds. Everything that changes the day is behind it. */
function Mood() {
  const { day, shape, open } = useBloom(), w = weathers.find((x) => x.value === day.energy), special = day.survival || day.intent || day.attention || day.freeMin || shape.workspace.why.startsWith('the layout'), room = capOf(day)
  return (
    <button className="flex min-h-14 w-full items-center gap-3 rounded-[18px] bg-lav px-4 py-2 text-left" onClick={() => open({ kind: 'adjust' })}>
      <Weather of={day.survival ? 'low' : day.energy ?? 'mid'} size={36} />
      <span className="min-w-0 flex-1"><span className="block">{day.survival ? <b className="font-extrabold">Survival mode</b> : w ? <><b className="font-extrabold">{w.label}</b> · room for {room}</> : <b className="font-extrabold">Room for {room}</b>}</span>{special && <span className="block text-[15px] text-soft">Showing {shape.workspace.why}</span>}</span>
      <span className="flex-none font-extrabold text-accent">Change</span>
    </button>
  )
}
/** Mind, body and attention are three different things, so each is asked on its own and none is needed. The number is a suggestion the person can overrule. */
export function AdjustSheet() {
  const { day, now, open } = useBloom(), free = freeNow(day, now), room = capOf(day)
  return (
    <Dialog title="How are you today?" onClose={() => open(null)}>
      <section aria-labelledby="mind"><h3 id="mind" className="text-lg">Mind</h3><p className="mb-2 text-[15px] text-soft">How clear your thinking feels</p><WeatherRow /></section>
      <Choice<Energy> label="Body" about="Physical energy" value={day.body as Energy} options={[{ value: 'low', label: 'Low' }, { value: 'mid', label: 'Okay' }, { value: 'high', label: 'Good' }]} onPick={(v) => run(act.setBody(v === day.body ? null : v))} />
      <Choice<Attention> label="Attention" about="Where your focus is" value={day.attention as Attention} options={[{ value: 'scattered', label: 'Scattered' }, { value: 'steady', label: 'Steady' }, { value: 'focused', label: 'Locked in' }]} onPick={(v) => run(act.setAttention(v === day.attention ? null : v))} />
      <div className="card flex items-center gap-2"><p className="min-w-0 flex-1" role="status"><b className="block font-extrabold">Room for {room} today</b><span className="block text-[15px] text-soft">{day.survival ? 'Survival mode holds one.' : day.room ? 'Your own number.' : 'Suggested from your answers. You decide.'}</span></p>
        <button className="btn btn-soft w-11 flex-none px-0 text-2xl" aria-label="Room for one less" disabled={day.survival || room <= 1} onClick={() => run(act.setRoom(room - 1))}>−</button><button className="btn btn-soft w-11 flex-none px-0 text-2xl" aria-label="Room for one more" disabled={day.survival || room >= ROOM_MAX} onClick={() => run(act.setRoom(room + 1))}>+</button></div>
      <Fold title="What today is for">
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Today I want to</span>
          <select className="field" value={day.intent ?? 'plan'} onChange={(e) => run(act.setIntent(e.target.value as Intent))}>{INTENTS.map((i) => <option key={i.id} value={i.id}>{i.label.replace('Help me start', 'Get help starting')}</option>)}</select></label>
        <Choice label="Free time" value={free ?? 0} options={[{ value: 0, label: 'Not set' }, ...[10, 20, 30, 60].map((n) => ({ value: n, label: `${n} min` }))]} onPick={(n) => run(act.setFree(n || null))} />
        <ul><Switch name="Survival mode" about="Only the essentials, until midnight" on={day.survival} onClick={() => run(act.setSurvival(!day.survival))} /></ul>
      </Fold>
      <button className="btn btn-go" onClick={() => void run(day.energy || day.body || day.attention || day.room ? Promise.resolve() : act.skipCheckIn()).then(() => open(null))}>That’s me today</button>
    </Dialog>
  )
}

/** The approved components. compose() can only choose from these. */
const views: Record<BlockId, (p: { variant: BlockVariant }) => ReactNode> = { due: Due, money: MoneyToday, meds: MedsToday, checkin: CheckInBlock, study: StudyBlock, anchors: NextUp, basics: Basics, budget: Budget, capture: Dump, ideas: Ideas, small: Small, triage: Triage, lately: Lately, garden: Garden }
const Title = ({ children }: { children: ReactNode }) => <h2 className="text-xl">{children}</h2>
const Rows = ({ list, side }: { list: Task[]; side?: (t: Task) => string }) => <ul className="card mt-2 divide-y divide-hair py-1">{list.map((t) => <TaskRow key={t.id} t={t} side={side?.(t)} />)}</ul>

/** What is due or booked after today. Today's own are on the list itself, so nothing shows twice. */
function Due() { const { snap, today } = useBloom(), soon = coming(snap, today).filter((i) => i.date > today); return soon.length ? <section aria-label="Coming up"><Title>Coming up</Title><ul className="card mt-2 divide-y divide-hair py-1">{soon.map((i) => <ItemRow key={`${i.kind}${i.id}${i.date}`} i={i} side={when(i, today)} />)}</ul></section> : null }
/** What goes in here is a thought, never a task. */
function Dump() { return <section aria-label="Brain dump"><Title>Get it out of your head</Title><div className="mt-2"><Capture label="Brain dump" placeholder="Anything at all" button="Save" more={{ kind: 'thought', sorted: true }} /></div></section> }
/** Due things already sit at the top, so they are not repeated lower down. */
const notDue = (tasks: Task[], today: string) => { const due = dueSoon(tasks, today); return tasks.filter((t) => !due.includes(t)) }
function Ideas() { const { snap } = useBloom(), list = dumped(snap.thoughts ?? []).slice(0, 5), [on, set] = useState<string | null>(null); return <section aria-label="Latest thoughts"><Title>Latest thoughts</Title>{list.length ? <ul className="mt-2 flex flex-col gap-2.5">{list.map((t) => <ThoughtRow key={t.id} t={t} on={on === t.id} toggle={() => set(on === t.id ? null : t.id)} />)}</ul> : <p className="mt-1 text-soft">Nothing in your brain dump yet.</p>}</section> }
function Small() {
  const { snap, today, day, now } = useBloom(), free = freeNow(day, now), list = fits(snap.tasks, today, free).slice(0, day.energy === 'low' || day.attention === 'scattered' ? 2 : 5)
  return <section aria-label="Small jobs"><Title>{free ? `Fits in ${free} minutes` : 'Small jobs'}</Title>{list.length ? <Rows list={list} side={(t) => minutes(t.minutes)} /> : <p className="mt-1 text-soft">{free ? `Nothing else saved fits in ${free} minutes. Resting is a fine use of it.` : 'Nothing of fifteen minutes or less.'}</p>}</section>
}
/** One undecided thing at a time. Every answer can be undone. */
function Triage() {
  const { snap, today, now } = useBloom(), list = toSort(snap.tasks, today, now), t = list[0], id = t?.id, busy = useRef(false)
  // A second quick tap would still land on the thing just answered, so taps wait until the next one is there.
  useEffect(() => { busy.current = false }, [id])
  const answer = (fn: (id: string) => Promise<unknown>) => { if (!id || busy.current) return; busy.current = true; void run(fn(id)).then((ok) => { if (!ok) busy.current = false }) }
  return (
    <section aria-label="Does this still matter?">
      <Title>Does this still matter?</Title>
      {t ? <div className="card mt-2"><p className="font-title text-[22px] leading-tight break-words">{t.title}</p><p className="text-[15px] text-soft">{list.length === 1 ? 'The last one' : `${list.length} to look at, and you can stop any time`}</p>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-soft" onClick={() => answer(act.addToday)}>Yes, today</button><button className="btn btn-soft" onClick={() => answer(act.keepTask)}>Yes, later</button><button className="btn btn-soft" onClick={() => answer(act.remove)}>Delete it</button></div></div>
        : <p className="mt-1 text-soft">Nothing left to sort.</p>}
    </section>
  )
}
function Lately() { const { snap, now } = useBloom(), list = snap.tasks.filter((t) => t.status === 'done' && now - (t.completedAt ?? 0) < 7 * 86_400_000).sort((a, b) => b.completedAt! - a.completedAt!).slice(0, 12); return <section aria-label="Finished lately"><Title>Finished lately</Title>{list.length ? <Rows list={list} side={(t) => new Date(t.completedAt!).toLocaleDateString('en-GB', { weekday: 'short' })} /> : <p className="mt-1 text-soft">Rest counts too. Finished things will gather here.</p>}</section> }

/** Habits grow when tapped and never wilt. People appear only when the person asked to be nudged. */
function Garden() {
  const { snap, today } = useBloom(), people = hellos(snap, today).slice(0, 2)
  return <section aria-label="Habit garden"><Title>Habit garden</Title><HabitTaps />{people.length > 0 && <p className="mt-2 text-soft">You wanted a nudge to say hello to {people.map((p) => p.title).join(' and ')}.</p>}</section>
}

function Budget() {
  const { today, day, list: l } = useBloom(), active = [...(l.next ? [l.next] : []), ...l.rest, ...l.later], planned = active.reduce((n, t) => n + t.minutes, 0), room = budgetOf(day)
  return (
    <section aria-label="Time today" data-day={today}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p>{minutes(planned)} planned</p>
        <div className="flex items-center">
          <button aria-label="15 minutes less room" disabled={room <= 15} className="btn-text min-w-11 text-xl" onClick={() => run(act.setBudget(room - 15))}>−</button>
          <p className="whitespace-nowrap text-soft">room for {minutes(room)}</p>
          <button aria-label="15 minutes more room" className="btn-text min-w-11 text-xl" onClick={() => run(act.setBudget(room + 15))}>+</button>
        </div>
      </div>
      <div aria-hidden="true" className="flex h-[18px] gap-[3px] overflow-hidden rounded-xl bg-card p-[3px]">
        {active.map((t, i) => <div key={t.id} className="rounded-[9px]" style={{ width: `${(t.minutes / Math.max(room, planned)) * 100}%`, background: bars[i % 3] }} />)}
      </div>
      {planned > room && <p className="mt-1 text-soft">That is {minutes(planned - room)} more than there is room for. Something can wait.</p>}
    </section>
  )
}

/** The heart of Today: one next thing with one big button, then what else today holds. Swiping does what the buttons do: right begins, left is not today. */
function NextUp({ variant }: { variant: BlockVariant }) {
  const { snap, today, now, day, live, list: l, open, go } = useBloom(), t = l.next, busy = useRef(false)
  const once = async (fn: () => Promise<unknown>) => { if (busy.current) return; busy.current = true; try { await fn() } finally { busy.current = false } }
  const begin = (id: string) => go('step', id)
  const { way, bind, style } = useSwipe((s) => { if (t) { if (s === 'right') begin(t.id); else void once(() => run(act.letWait(t.id))) } })
  const idea = t ? [] : suggest(snap.tasks, today, now).slice(0, 3), running = !!live && live.taskId === t?.id
  let at = now + (t?.minutes ?? 0) * 60_000
  const times = new Map(l.rest.map((x) => { const from = at; at += x.minutes * 60_000; return [x.id, `about ${clock(from)}`] }))
  const tiny = t && tinyStep(t), did = t?.did?.length ?? 0, at2 = t && progress(t), part = steppedOn(snap.tasks, today), read = readOn(snap, today), learnt = learntOn(snap.courses, today), came = showedUp(snap.tasks, snap.sessions, today).filter((c) => !part.some((m) => m.task === c.task))
  const less = () => { if (!t) return; const s = smaller(t, tiny!.step); if (s) void run(act.editTask(t.id, { step: s })); else if (tiny!.why) begin(t.id); else say('That is as small as it gets.') }
  const listed = new Set([t, ...l.rest].map((x) => x?.id)), must = coming(snap, today).filter((i) => i.date <= today && !listed.has(i.id)), mustIds = new Set(must.map((i) => i.id))
  const rest = variant === 'single' ? [] : l.rest, later = [...(variant === 'single' ? l.rest : []), ...l.later].filter((x) => !mustIds.has(x.id)), notes = [...rest, ...must.flatMap((i) => (i.kind === 'due' ? [i.task] : []))], fixed = must.filter((i) => i.kind !== 'due'), spot = l.done.length + 1, spots = Math.min(capOf(day), l.done.length + l.all.length)
  const a = useArrange(rest.map((x) => x.id), (ids) => run(act.orderToday([...(t ? [t.id] : []), ...ids, ...l.later.map((x) => x.id)]))), [moving, setMoving] = useState(false), inLine = [...(t && !running ? [t] : []), ...l.rest, ...l.later], own = new Map(rest.map((x) => [x.id, x])), sorted = [...a.ids.flatMap((id) => own.get(id) ?? []), ...notes.filter((x) => !own.has(x.id))]
  return (
    <section aria-labelledby="next">
      {!t ? (
        <div className="card flex flex-col gap-3 rounded-[24px] p-5"><h2 id="next" className="text-center text-[22px]">{l.done.length ? 'What’s next, if anything?' : day.survival ? 'Is there one thing that can’t wait?' : 'What’s one thing for today?'}</h2>
          <Capture label="Add something for today" placeholder="Anything, big or small" button="Add" onSaved={(id) => void run(act.addToday(id))} />
          {idea.length > 0 && <><p className="mt-1 text-[15px] text-soft">Or one of these</p><ul className="divide-y divide-hair">{idea.map(({ task: x, reason }) => <li key={x.id} className="flex items-center justify-between gap-3 py-1.5"><button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => open({ kind: 'task', id: x.id })}><span className="block break-words">{x.title}</span><span className="block text-[15px] text-soft">{reason}</span></button><button className="btn btn-soft flex-none" aria-label={`Begin ${x.title}`} onClick={() => begin(x.id)}>Begin</button></li>)}</ul></>}
        </div>
      ) : (
        <div className="relative">
          {l.all.length > 1 && !running && <div aria-hidden="true" className="decor absolute inset-x-2 -bottom-1.5 top-4 rotate-[1.2deg] rounded-[24px]" style={{ background: 'var(--pink)' }} />}
          <div key={t.id} data-testid="next-card" {...(running ? {} : bind)} style={style} className={`card relative rounded-[24px] px-[18px] pt-4 pb-1.5 ${running ? 'pb-4' : 'cursor-grab touch-pan-y select-none'}`}>
            <p className="flex items-baseline justify-between gap-2 text-[15px]"><b className="font-extrabold text-accent">{running ? (live.leftMs === null ? 'Happening now' : 'Paused') : spot <= spots ? `Anchor ${spot} of ${spots}` : 'If there’s time'}</b><span className="text-soft">{running ? (live.leftMs === null ? (live.open ? reading(live, now) : `until ${clock(live.endsAt)}`) : reading(live, now)) : `about ${minutes(t.minutes)}`}</span></p>
            <h2 id="next" className="mt-0.5"><button className="min-h-11 max-w-full rounded-lg text-left text-[23px] leading-tight break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button></h2>
            <PartChip t={t} />
            {t.due && <p className="text-[15px] text-soft">{dueText(t.due, today)}</p>}
            {!running && (tiny!.step ? <p className="mt-1 break-words">{at2!.listed && did ? `Step ${did + 1} of ${at2!.of}` : did ? 'Next tiny step' : 'First tiny step'}: {tiny!.step}{smallest(t, t.step) && <span className="block text-[15px] text-soft">Start with: {smallest(t, t.step)}</span>}</p> : did > 0 && <p className="mt-1 text-soft">{did === 1 ? 'One tiny step done.' : `${did} tiny steps done.`}</p>)}
            {!running && <CardSteps t={t} />}
            {running ? <div className="mt-3 flex gap-2.5"><button className="btn btn-go min-h-[52px] min-w-0 flex-1 px-2" onClick={() => go('now')}>Open the timer</button><button className="btn btn-soft min-h-[52px] min-w-0 flex-1 px-2" onClick={() => pauseOrGo(live)}>{live.leftMs !== null ? 'Carry on' : 'Pause'}</button></div> : <button className="btn btn-go mt-3 min-h-[52px] w-full" onClick={() => begin(t.id)}>{did ? 'Carry on' : 'Begin with the tiny step'}</button>}
            {!running && <div className="mt-0.5 flex flex-wrap items-center justify-between"><button className="btn-text px-1" onClick={() => void once(() => run(act.letWait(t.id)))}>Not today</button><button className="btn-text px-1" onClick={less}>Make it smaller</button></div>}
            {way && <p aria-hidden="true" className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-deep px-4 py-1 text-on-deep">{way === 'right' ? 'Begin' : 'Not today'}</p>}
          </div>
        </div>
      )}
      {t && variant !== 'single' && !day.survival && snap.prefs.targets !== false && <Targets />}
      {t && moving && inLine.length > 1 && <section aria-label="Order of today"><h3 className="mt-5 text-lg">Today, in your order</h3><Arranger what="task" list={inLine.map((x) => ({ id: x.id, name: x.title }))} save={(ids) => act.orderToday([...(running ? [t.id] : []), ...ids])} done={() => setMoving(false)} /></section>}
      {!(moving && inLine.length > 1) && <>{rest.length + must.length > 0 && <><h3 className="mt-5 text-lg">{t ? 'Also today' : must.every((i) => i.kind === 'aim') ? 'Planned for today' : 'Can’t be missed today'}</h3>
        {notes.length > 0 && <ul {...a.bind} className="movable mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">{sorted.map((x, n) => <Note key={x.id} move={own.has(x.id) ? x.id : undefined} t={x} n={n} side={variant === 'clock' && times.has(x.id) ? times.get(x.id)! : x.due && x.due <= today ? dueText(x.due, today) : minutes(x.minutes)} />)}</ul>}
        {fixed.length > 0 && <ul className="card mt-2.5 divide-y divide-hair py-1">{fixed.map((i) => <MustRow key={`${i.kind}${i.id}`} i={i} />)}</ul>}</>}
      {later.length > 0 && <Fold plain title={`If there’s time (${later.length})`}><ul className="card divide-y divide-hair py-1">{later.map((x) => <Row key={x.id} t={x} side={minutes(x.minutes)} />)}</ul></Fold>}</>}
      {t && !moving && !day.survival && inLine.length > 1 && <button className="btn-text -ml-2.5" onClick={() => setMoving(true)}>Change the order</button>}
      {t && !day.survival && <button className="btn btn-soft mt-3 w-full" onClick={() => open({ kind: 'pick', for: 'today' })}>Add to today</button>}
      {l.done.length + came.length + part.length + read.length + learnt.length === 0 ? <JarAlone /> : <div className="mt-4"><div className="flex items-center justify-between gap-3"><h3 className="text-lg">Done today</h3><JarChip /></div><div className="mt-1.5 flex items-end gap-3">{l.done.length > 0 && <Spike done={l.done} />}<ul className="flex min-w-0 flex-1 flex-wrap gap-2">{l.done.map((x, i) => <li key={x.id}><button className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest py-1 pr-3.5 pl-2 text-left" aria-label={`${x.title} is done`} onClick={() => open({ kind: 'task', id: x.id })}><Sticker name={prizes[i % 4]!} size={30} tilt={-6} className="pop" /><span className="min-w-0 break-words">{x.title}</span></button></li>)}
        {part.map(({ task: x, steps }) => <li key={x.id}><button className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest py-1 pr-3.5 pl-2 text-left" aria-label={`${sayParts(steps)}, done, part of ${x.title}`} onClick={() => open({ kind: 'task', id: x.id })}><Sticker name="flower" size={30} tilt={-6} className="pop" /><span className="min-w-0 break-words">{sayParts(steps)}<span className="block text-[15px] text-soft">{x.title}</span></span></button></li>)}
        {read.map((r) => <li key={r.book.id}><button className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest py-1 pr-3.5 pl-2 text-left" aria-label={`${sayRead(r)}, done`} onClick={() => open({ kind: 'item', id: r.book.id })}><span aria-hidden="true" className="grid size-[30px] place-items-center text-[22px] leading-none">{r.book.kind === 'paper' ? '📄' : '📖'}</span><span className="min-w-0 break-words">{sayRead(r)}</span></button></li>)}
        {learnt.map((x) => <li key={x.key}><button className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest py-1 pr-3.5 pl-2 text-left" aria-label={`${sayLearnt(x)}, done`} onClick={() => open({ kind: 'course', id: x.course.id })}><span aria-hidden="true" className="grid size-[30px] place-items-center text-[22px] leading-none">{x.whole ? '🎓' : '🧩'}</span><span className="min-w-0 break-words">{x.text}{!x.whole && <span className="block text-[15px] text-soft">{x.course.name}</span>}</span></button></li>)}
        {came.map(({ task: x, how }) => <li key={x.id}><button className="flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-rest py-1 pr-3.5 pl-2 text-left" onClick={() => open({ kind: 'task', id: x.id })}><Sticker name="cloud" size={30} tilt={-6} /><span className="min-w-0 break-words">{how === 'part' ? 'Part of' : 'Showed up for'} {x.title}</span></button></li>)}</ul></div><Fed /><FirstToday /></div>}
    </section>
  )
}
/** A task on today's short list: tick it, or open it. */
function Row({ t, side }: { t: Task; side: string }) {
  const { open } = useBloom()
  return (
    <li className="flex items-center gap-1 py-1"><button className="-ml-2.5 grid size-11 flex-none place-items-center rounded-full" aria-label={`Finish ${t.title}`} onClick={() => run(act.complete(t.id))}><span className="size-[26px] rounded-[9px] border-2 border-line" /></button>
      <button className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left" onClick={() => open({ kind: 'task', id: t.id })}><PartMark t={t} /><span className="min-w-0 flex-1 break-words">{t.title}<PartName t={t} /></span><span className="flex-none text-[15px] text-soft">{side}</span></button></li>
  )
}

function Basics() {
  const { snap, day } = useBloom(), [edit, setEdit] = useState(false), [text, setText] = useState('')
  return (
    <section className="card" aria-label="Essentials">
      <Title>Essentials</Title>
      <ul className="mt-3 flex flex-col gap-1">
        {snap.basics.map((b) => { const on = day.basicsDone.includes(b.id); return (
          <li key={b.id} className="flex items-center gap-2">
            <button aria-pressed={on} onClick={() => run(act.tickBasic(b.id))} className="flex min-h-13 flex-1 items-center gap-3 rounded-2xl text-left font-extrabold"><span className={`grid h-10 w-10 flex-none place-items-center rounded-full ${on ? '' : 'border-2 border-dashed border-line'}`}>{on && <Sticker name="heart" size={40} className="pop" />}</span>{b.text}</button>
            {edit && <button className="btn-text" aria-label={`Remove ${b.text}`} onClick={() => run(act.removeBasic(b.id))}>Remove</button>}
          </li>) })}
        {snap.basics.length === 0 && <li className="text-soft">Your list is empty. Resting counts too.</li>}
      </ul>
      {edit && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(act.addBasic(text).then(() => setText(''))) }}><input aria-label="Add an essential" placeholder="Add an essential" maxLength={80} className="field" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn btn-soft">Add</button></form>}
      <div className="mt-2 flex flex-wrap justify-between"><button className="btn-text -ml-2.5" onClick={() => setEdit(!edit)}>{edit ? 'Finish editing' : 'Edit this list'}</button></div>
    </section>
  )
}
