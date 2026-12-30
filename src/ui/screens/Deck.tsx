'use client'
import { useRef, useState } from 'react'
import { say } from '../../core/change.ts'
import * as act from '../../core/actions.ts'
import { addDays, fromYmd } from '../../core/dates.ts'
import { anchorsOn, blankDay, capOf, DECK, deckOf, dueText, suggest } from '../../core/day.ts'
import { moduleById } from '../../core/modules.ts'
import { shrink } from '../../steps/shrink.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Dialog } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'
import { useSwipe } from '../swipe.ts'

/** The day the evening plan is for. Until four in the morning, the night still belongs to the day before. */
const ahead = (today: string, now: number) => (new Date(now).getHours() < 4 ? today : addDays(today, 1))

/** The plan from the evening before, one card at a time. Nothing leaves the planner: left goes to the Vault. */
export function MorningCards() {
  const { snap, day, today, open } = useBloom(), deck = deckOf(snap.tasks, day), t = deck[0], busy = useRef(false)
  const move = async (fn: () => Promise<unknown>) => { if (busy.current) return; busy.current = true; try { await run(fn()) } finally { busy.current = false } }
  const kept = anchorsOn(snap.tasks, today).filter((x) => !deck.includes(x)).length, full = kept >= capOf(day)
  const { way, bind, style } = useSwipe((s) => t && void move(() => (s === 'right' ? act.keepCard(t.id) : act.passCards([t.id]))))
  if (!t) return null
  if (full) return (
    <section className="card" aria-labelledby="deck"><h2 id="deck" className="text-xl">That’s enough for today</h2>
      <p className="mt-1">{deck.length === 1 ? 'One card is left' : `${deck.length} cards are left`}: {deck.map((x) => x.title).join(', ')}.</p>
      <button className="btn btn-main mt-3" onClick={() => move(() => act.passCards(deck.map((x) => x.id)))}>{deck.length === 1 ? 'Let it wait' : 'Let them wait'}</button></section>
  )
  const page = moduleById(t.areaId)
  const smaller = () => { const r = shrink(t.title, t.step ? 'smaller' : 'normal', t.step ?? undefined); if (r.result === 'step' && r.step !== t.step) void move(() => act.editTask(t.id, { step: r.step })); else if (r.result === 'step') say('That is as small as it gets.'); else if (r.result === 'medical') say('Changes to medicine are best made with a doctor or pharmacist, so there’s no step here.'); else open({ kind: 'task', id: t.id }) }
  return (
    <section aria-labelledby="deck">
      <div className="flex items-baseline justify-between gap-3"><h2 id="deck" className="text-xl">Your plan for today</h2><span className="flex-none text-[15px] text-soft">{deck.length === 1 ? 'Last card' : `${deck.length} cards`}</span></div>
      <div className="relative mx-2 mt-3 mb-4">
        {deck.length > 2 && <div aria-hidden="true" className="absolute inset-0 rotate-3 rounded-[28px]" style={{ background: 'var(--sky)' }} />}{deck.length > 1 && <div aria-hidden="true" className="absolute inset-0 -rotate-2 rounded-[28px]" style={{ background: 'var(--pink)' }} />}
        <div key={t.id} data-testid="plan-card" {...bind} style={style} className="relative flex min-h-[210px] cursor-grab touch-pan-y flex-col items-center justify-center gap-2 rounded-[28px] border-2 border-rest bg-card p-5 text-center select-none">
          <Sticker name={page?.sticker ?? 'sun'} size={76} tilt={-3} className="decor" /><h3 className="max-w-full text-2xl break-words">{t.title}</h3>
          {t.step && <p className="break-words">First: {t.step}</p>}
          <p className="text-[15px] text-soft">{[page?.name, minutes(t.minutes), t.due && dueText(t.due, today)].filter(Boolean).join(' · ')}</p>
          {way && <p aria-hidden="true" className="absolute top-3 rounded-full bg-deep px-4 py-1 text-on-deep">{way === 'right' ? 'Today' : 'Not today'}</p>}
        </div>
      </div>
      <div className="flex gap-2.5"><button className="btn btn-soft flex-1" onClick={() => move(() => act.passCards([t.id]))}>Not today</button><button className="btn btn-main flex-1" onClick={() => move(() => act.keepCard(t.id))}>Yes, today</button></div>
      <div className="mt-1 flex flex-wrap items-center justify-between"><button className="btn-text -ml-2.5" onClick={smaller}>Make it smaller</button><span className="text-[15px] text-soft">Or swipe left or right</span></div>
    </section>
  )
}

/** The way in to planning, with what is picked so far. */
export function PlanAhead() {
  const { snap, today, now, open } = useBloom(), date = ahead(today, now), n = deckOf(snap.tasks, { ...(snap.days.find((d) => d.id === date) ?? blankDay(date)), survival: false }).length
  return <button className="btn btn-soft self-center" onClick={() => open({ kind: 'plan' })}>{date === today ? 'Plan the day ahead' : 'Plan tomorrow'}{n ? ` (${n} picked)` : ''}</button>
}

/** Up to five cards for the day ahead. Choosing between them waits for the morning. */
export function PlanSheet() {
  const { snap, today, now, open } = useBloom(), [all, setAll] = useState(false), [date] = useState(() => ahead(today, now)), d = snap.days.find((x) => x.id === date) ?? blankDay(date)
  const deck = deckOf(snap.tasks, { ...d, survival: false }), full = deck.length >= DECK, rest = suggest(snap.tasks.filter((t) => !deck.includes(t)), addDays(date, 1), now).filter((x) => x.task.anchorDate !== today), shown = all ? rest : rest.slice(0, 5)
  return (
    <Dialog title={date === today ? 'Plan the day ahead' : 'Plan tomorrow'} onClose={() => open(null)}>
      <p>Pick up to five for {fromYmd(date).toLocaleDateString('en-GB', { weekday: 'long' })}. In the morning they are cards: swipe right for today, left for not today.</p>
      {deck.length > 0 && <section aria-label="Picked"><h3 className="text-xl">Picked</h3><ul className="card mt-2 divide-y divide-rest py-1">{deck.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-1"><span className="min-w-0 break-words font-extrabold">{t.title}</span><button className="btn-text flex-none" aria-label={`Take out ${t.title}`} onClick={() => run(act.unplanTask(t.id, date))}>Take out</button></li>)}</ul></section>}
      {full ? <p role="status">Five is plenty. Take one out to pick another.</p> : <>
        <Capture label="Something new" placeholder="Something new" button="Add" onSaved={(id) => void run(act.planTask(id, date))} />
        {shown.length > 0 && <section aria-label="From your lists"><h3 className="text-xl">From your lists</h3><ul className="card mt-2 divide-y divide-rest py-1">{shown.map(({ task: t, reason }) => <li key={t.id} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0"><span className="block break-words">{t.title}</span><span className="block text-[15px] text-soft">{reason}</span></span><button className="btn btn-soft flex-none" aria-label={`Pick ${t.title}`} onClick={() => run(act.planTask(t.id, date))}>Pick</button></li>)}</ul></section>}
        {!all && rest.length > 5 && <button className="btn-text self-start" onClick={() => setAll(true)}>Show everything</button>}
      </>}
      <button className="btn btn-main self-start" onClick={() => open(null)}>{deck.length ? 'That’s my plan' : 'Not tonight'}</button>
    </Dialog>
  )
}
