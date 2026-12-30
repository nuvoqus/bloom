'use client'
import { useState, type ReactNode } from 'react'
import type { Attention, BlockId, BlockVariant, Energy, Intent, Task } from '../../core/types.ts'
import { dueSoon, fits, INTENTS, toSort } from '../../core/compose.ts'
import { anchorsOn, budgetOf, capOf, deckOf, freeNow, splitAnchors } from '../../core/day.ts'
import * as act from '../../core/actions.ts'
import { fromYmd } from '../../core/dates.ts'
import { clock, minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Choice } from '../parts.tsx'
import { coming } from '../../core/study.ts'
import { ItemRow, when } from './Calendar.tsx'
import { StudyBlock } from './Study.tsx'
import { TaskRow } from './Vault.tsx'
import { MoneyToday } from './Money.tsx'
import { CheckInBlock, MedsToday } from './Health.tsx'
import { MorningCards, PlanAhead } from './Deck.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'

const weather: { value: Energy; label: string; sticker: StickerName }[] = [{ value: 'low', label: 'Misty', sticker: 'mist' }, { value: 'mid', label: 'Cloudy', sticker: 'cloud' }, { value: 'high', label: 'Sunny', sticker: 'sun' }]
const prizes: StickerName[] = ['heart', 'star', 'flower']
const bars = ['#ee9db7', '#f3cd79', '#a3c0ea']

export function Today() {
  const { snap, today, now, day, shape, awayDays, go, open } = useBloom(), date = fromYmd(today)
  const left = snap.tasks.some((t) => t.status === 'open' && t.anchorDate !== null && t.anchorDate < today)
  return (
    <>
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[34px]">{date.toLocaleDateString('en-GB', { weekday: 'long' })}</h1>
          <p className="text-soft">{date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p>
        </div>
        <button className="btn btn-soft" onClick={() => open({ kind: 'stuck' })}>I’m stuck</button>
      </header>

      <div className="columns"><div>
      {(awayDays >= 3 || left) && !day.survival && (
        <section className="card flex items-center gap-3">
          <Sticker name="flower" size={52} tilt={-6} className="decor" />
          <div><h2 className="text-xl">{awayDays >= 3 ? 'Good to see you' : 'A fresh page'}</h2><p>{left ? 'Some earlier plans are waiting in Reset. ' : 'What matters today? '}{left && <button className="min-h-11 font-extrabold underline underline-offset-4" onClick={() => go('reset')}>Sort them</button>}{awayDays >= 3 && !left && day.intent !== 'sort' && toSort(snap.tasks, today, now).length > 0 && <button className="min-h-11 font-extrabold underline underline-offset-4" onClick={() => run(act.setIntent('sort'))}>See what still matters</button>}</p></div>
        </section>
      )}

      <MorningCards />

      {day.survival ? (
        <section className="card flex flex-wrap items-center gap-x-3" aria-labelledby="survival">
          <Sticker name="mist" size={64} tilt={-4} /><div className="flex-1"><h2 id="survival" className="text-xl">Survival mode</h2><p className="text-soft">Only the essentials, until midnight.</p></div>
          <button className="btn-text" onClick={() => run(act.setSurvival(false))}>I have more in me today</button>
        </section>
      ) : (
        <section aria-labelledby="weather">
          <h2 id="weather" className="text-xl">What’s the weather in your head?</h2>
          <div className="mt-2.5 flex gap-2.5">
            {weather.map((w) => (
              <button key={w.value} aria-pressed={day.energy === w.value} onClick={() => run(act.setEnergy(w.value))}
                className={`flex flex-1 items-center justify-center rounded-[22px] border-3 bg-card p-1 font-extrabold ${day.energy ? 'min-h-13 gap-1' : 'min-h-24 flex-col'} ${day.energy === w.value ? 'border-accent' : 'border-transparent'}`}>
                <Sticker name={w.sticker} size={day.energy ? 28 : 54} />{w.label}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-3"><span className="flex-none">I want to</span>
            <select className="field font-extrabold" value={day.intent ?? 'plan'} onChange={(e) => run(act.setIntent(e.target.value as Intent))}>{INTENTS.map((i) => <option key={i.id} value={i.id}>{i.label.replace('Help me start', 'Get help starting')}</option>)}</select></label>
          <div className="flex flex-wrap items-start justify-between"><RightNow /><button className="btn-text -mx-2.5" onClick={() => run(act.setSurvival(true))}>Just surviving today</button></div>
        </section>
      )}

      </div><div>
      {shape.workspace.blocks.map((b) => { const View = views[b.id]; return <div key={b.id} data-block={b.id} data-variant={b.variant}><View variant={b.variant} /></div> })}

      {new Date(now).getHours() >= 16 && !day.survival && <PlanAhead />}

      {shape.offer && (
        <section className="card" aria-labelledby="offer">
          <h2 id="offer" className="text-xl">{shape.offer.title}</h2><p className="mt-1 text-soft">{shape.offer.reason}</p>
          <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => run(act.answerOffer(shape.offer!, true))}>{shape.offer.yes}</button><button className="btn btn-soft" onClick={() => run(act.answerOffer(shape.offer!, false))}>Leave it</button></div>
        </section>
      )}
      <p className="text-center text-[15px] text-soft">Showing {shape.workspace.why}. <button className="min-h-11 font-extrabold text-ink underline underline-offset-4" onClick={() => open({ kind: 'fits' })}>Change how it fits</button></p>
      </div></div>
    </>
  )
}

/** The approved components. compose() can only choose from these. */
const views: Record<BlockId, (p: { variant: BlockVariant }) => ReactNode> = { due: Due, money: MoneyToday, meds: MedsToday, checkin: CheckInBlock, study: StudyBlock, anchors: Anchors, basics: Basics, budget: Budget, capture: Dump, ideas: Ideas, small: Small, triage: Triage, lately: Lately }
const Title = ({ children }: { children: ReactNode }) => <h2 className="text-xl">{children}</h2>
const Rows = ({ list, side }: { list: Task[]; side?: (t: Task) => string }) => <ul className="card mt-2 divide-y divide-rest py-1">{list.map((t) => <TaskRow key={t.id} t={t} side={side?.(t)} />)}</ul>

function Due() { const { snap, today } = useBloom(); return <section aria-label="Coming up"><Title>Coming up</Title><ul className="card mt-2 divide-y divide-rest py-1">{coming(snap, today).map((i) => <ItemRow key={`${i.kind}${i.id}${i.date}`} i={i} side={when(i, today)} />)}</ul></section> }
function Dump() { return <section aria-label="Brain dump"><Title>Get it out of your head</Title><div className="mt-2"><Capture label="Brain dump" placeholder="Anything at all. One line each." button="Save" /></div></section> }
/** Due things already sit at the top, so they are not repeated lower down. */
const notDue = (tasks: Task[], today: string) => { const due = dueSoon(tasks, today); return tasks.filter((t) => !due.includes(t)) }
function Ideas() { const { snap, today } = useBloom(), list = notDue(snap.tasks, today).filter((t) => t.status === 'open' && !t.areaId).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5); return <section aria-label="Latest thoughts"><Title>Latest thoughts</Title>{list.length ? <Rows list={list} /> : <p className="mt-1 text-soft">Nothing in the Inbox yet.</p>}</section> }
function Small() {
  const { snap, today, day, now } = useBloom(), free = freeNow(day, now), list = fits(snap.tasks, today, free).slice(0, day.energy === 'low' || day.attention === 'scattered' ? 2 : 5)
  return <section aria-label="Small jobs"><Title>{free ? `Fits in ${free} minutes` : 'Small jobs'}</Title>{list.length ? <Rows list={list} side={(t) => minutes(t.minutes)} /> : <p className="mt-1 text-soft">{free ? `Nothing else saved fits in ${free} minutes. Resting is a fine use of it.` : 'Nothing of fifteen minutes or less.'}</p>}</section>
}
/** One undecided thing at a time. Every answer can be undone. */
function Triage() {
  const { snap, today, now } = useBloom(), list = toSort(snap.tasks, today, now), t = list[0]
  return (
    <section aria-label="Does this still matter?">
      <Title>Does this still matter?</Title>
      {t ? <div className="card mt-2"><p className="font-title text-[22px] leading-tight break-words">{t.title}</p><p className="text-[15px] text-soft">{list.length === 1 ? 'The last one' : `${list.length} to look at, and you can stop any time`}</p>
        <div className="mt-3 flex flex-wrap gap-2"><button className="btn btn-soft" onClick={() => run(act.setAnchor(t.id))}>Yes, today</button><button className="btn btn-soft" onClick={() => run(act.keepTask(t.id))}>Yes, later</button><button className="btn btn-soft" onClick={() => run(act.remove(t.id))}>Delete it</button></div></div>
        : <p className="mt-1 text-soft">Nothing left to sort.</p>}
    </section>
  )
}
/** Attention and free time: said by the person, folded away until wanted. */
function RightNow() {
  const { day, now } = useBloom(), free = freeNow(day, now)
  const said = [day.attention && `${day.attention} attention`, free && `free until ${clock(day.freeUntil!)}`].filter(Boolean).join(', ')
  return (
    <details className="open:w-full">
      <summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">{said ? `Right now: ${said}` : 'Attention and time'}</summary>
      <div className="mt-1 mb-2 flex flex-col gap-4">
        <Choice<Attention | ''> label="My attention is" value={day.attention ?? ''} options={[{ value: 'scattered', label: 'Scattered' }, { value: 'steady', label: 'Steady' }, { value: 'focused', label: 'Focused' }]} onPick={(v) => run(act.setAttention(v === day.attention ? null : v || null))} />
        <Choice label="I have" value={free ?? 0} options={[{ value: 0, label: 'No set time' }, ...[10, 20, 30, 60].map((n) => ({ value: n, label: `${n} minutes` }))]} onPick={(n) => run(act.setFree(n || null))} />
      </div>
    </details>
  )
}
function Lately() { const { snap, now } = useBloom(), list = snap.tasks.filter((t) => t.status === 'done' && now - (t.completedAt ?? 0) < 7 * 86_400_000).sort((a, b) => b.completedAt! - a.completedAt!).slice(0, 12); return <section aria-label="Finished lately"><Title>Finished lately</Title>{list.length ? <Rows list={list} side={(t) => new Date(t.completedAt!).toLocaleDateString('en-GB', { weekday: 'short' })} /> : <p className="mt-1 text-soft">Rest counts too. Finished things will gather here.</p>}</section> }

function Budget() {
  const { snap, today, day } = useBloom(), deck = deckOf(snap.tasks, day), active = splitAnchors(anchorsOn(snap.tasks, today).filter((t) => !deck.includes(t)), capOf(day)).active
  const planned = active.reduce((n, t) => n + t.minutes, 0), room = budgetOf(day)
  return (
    <section aria-label="Time today">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p>{minutes(planned)} planned</p>
        <div className="flex items-center">
          <button aria-label="15 minutes less room" disabled={room <= 15} className="btn-text min-w-11 text-xl no-underline" onClick={() => run(act.setBudget(room - 15))}>−</button>
          <p className="whitespace-nowrap text-soft">room for {minutes(room)}</p>
          <button aria-label="15 minutes more room" className="btn-text min-w-11 text-xl no-underline" onClick={() => run(act.setBudget(room + 15))}>+</button>
        </div>
      </div>
      <div aria-hidden="true" className="flex h-[18px] gap-[3px] overflow-hidden rounded-xl bg-card p-[3px]">
        {active.map((t, i) => <div key={t.id} className="rounded-[9px]" style={{ width: `${(t.minutes / Math.max(room, planned)) * 100}%`, background: bars[i % 3] }} />)}
      </div>
      {planned > room && <p className="mt-1 text-soft">That is {minutes(planned - room)} more than there is room for. Something can wait.</p>}
    </section>
  )
}

function Anchors({ variant }: { variant: BlockVariant }) {
  const { snap, today, now, day, live, open } = useBloom(), cap = capOf(day), all = anchorsOn(snap.tasks, today), deck = deckOf(snap.tasks, day), { active, waiting } = splitAnchors(all.filter((t) => !deck.includes(t)), cap)
  const todo = active.filter((t) => t.status === 'open'), single = variant === 'single' && todo.length > 0, first = todo[0]
  let at = live && live.taskId === first?.id && live.leftMs === null ? live.startedAt : now
  const times = new Map(todo.map((t) => { const from = at; at += t.minutes * 60_000; return [t.id, `${clock(from)} to ${clock(at)}`] }))
  return (
    <section aria-labelledby="anchors">
      <h2 id="anchors" className="text-xl">{day.survival ? 'One thing that can’t wait, if any' : single ? 'Just this one' : cap === 1 ? 'One anchor is plenty' : `Up to ${cap === 2 ? 'two' : 'three'} anchors`}</h2>
      {deck.length > 0 && <p className="text-[15px] text-soft">Still in your cards above: {deck.map((t) => t.title).join(', ')}</p>}
      {variant === 'clock' && todo.length > 0 && <p className="text-[15px] text-soft">If you begin now, one after the other:</p>}
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {(single ? [first!] : active).map((t) => <Anchor key={t.id} t={t} prize={prizes[active.indexOf(t) % 3]!} big={single} first={t === first} side={variant === 'clock' ? times.get(t.id) : undefined} />)}
        {!single && Array.from({ length: Math.max(0, cap - all.length) }, (_, i) => (
          <li key={`free-${i}`}><button onClick={() => open({ kind: 'pick', for: 'today' })} className="flex min-h-[74px] w-full items-center gap-3 rounded-[22px] border-2 border-dashed border-line px-3 text-left font-extrabold"><span aria-hidden="true" className="grid h-[54px] w-[54px] place-items-center text-3xl">+</span>Pick an anchor</button></li>
        ))}
      </ul>
      {single && active.length > 1 && <details className="mt-2"><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Also today: {active.filter((t) => t !== first).map((t) => t.title).join(', ')}</summary><Rows list={active.filter((t) => t !== first)} /></details>}
      {waiting.length > 0 && (
        <div className="mt-4">
          <p className="text-soft">Today holds {cap === 1 ? 'one' : cap === 2 ? 'two' : 'three'}. {waiting.length === 1 ? 'This one' : 'These'} can wait.</p>
          <ul className="mt-2 flex flex-col gap-2.5">
            {waiting.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[22px] bg-rest px-4 py-2.5"><span className="font-extrabold break-words">{t.title}</span>
                <span className="flex flex-wrap gap-2"><button className="btn btn-soft" onClick={() => run(act.letWait(t.id))}>Let it wait</button>{todo.length > 0 && <button className="btn-text" onClick={() => run(act.keepFirst(t.id))}>Do this instead</button>}</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function Anchor({ t, prize, big, side, first }: { t: Task; prize: StickerName; big?: boolean; side?: string; first?: boolean }) {
  const { open, go } = useBloom(), done = t.status === 'done'
  return (
    <li className="flex min-h-[74px] items-center gap-2 rounded-[22px] bg-card py-2 pr-2 pl-2.5">
      <button aria-label={done ? `${t.title} is done. Open it again` : `Finish ${t.title}`} aria-pressed={done} onClick={() => run(done ? act.reopen(t.id) : act.complete(t.id))}
        className={`grid h-[54px] w-[54px] flex-none place-items-center rounded-full ${done ? '' : 'border-2 border-dashed border-line'}`}>{done && <Sticker name={prize} size={54} tilt={-6} className="pop" />}</button>
      <button className="min-h-11 min-w-0 flex-1 rounded-xl px-1 text-left" onClick={() => open({ kind: 'task', id: t.id })}><span className={`block break-words ${big ? 'font-title text-[22px] leading-tight' : 'font-extrabold'}`}>{t.title}</span>{big && t.step && <span className="block">First: {t.step}</span>}<span className="block text-[15px] text-soft">{done ? 'Done' : side ?? minutes(t.minutes)}</span></button>
      {!done && <button className={`btn flex-none ${first ? 'btn-main' : 'btn-soft'}`} aria-label={`Start ${t.title}`} onClick={() => run(act.chooseNow(t.id)).then((ok) => ok && go('now'))}>Start</button>}
    </li>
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
