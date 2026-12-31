'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { addDays, fromYmd } from '../../core/dates.ts'
import { blankDay, DECK, deckOf, suggest } from '../../core/day.ts'
import { run, useBloom } from '../ctx.tsx'
import { Capture, Dialog } from '../parts.tsx'

/** The day the evening plan is for. Until four in the morning, the night still belongs to the day before. */
const ahead = (today: string, now: number) => (new Date(now).getHours() < 4 ? today : addDays(today, 1))

/** The way in to planning, with what is picked so far. */
export function PlanAhead() {
  const { snap, today, now, open } = useBloom(), date = ahead(today, now), n = deckOf(snap.tasks, { ...(snap.days.find((d) => d.id === date) ?? blankDay(date)), survival: false }).length
  return <button className="btn btn-soft w-full" onClick={() => open({ kind: 'plan' })}>{date === today ? 'Plan the day ahead' : 'Plan tomorrow'}{n ? ` (${n} picked)` : ''}</button>
}

/** Up to five cards for the day ahead. Choosing between them waits for the morning. */
export function PlanSheet() {
  const { snap, today, now, open } = useBloom(), [all, setAll] = useState(false), [date] = useState(() => ahead(today, now)), d = snap.days.find((x) => x.id === date) ?? blankDay(date)
  const deck = deckOf(snap.tasks, { ...d, survival: false }), full = deck.length >= DECK, rest = suggest(snap.tasks.filter((t) => !deck.includes(t)), addDays(date, 1), now).filter((x) => x.task.anchorDate !== today), shown = all ? rest : rest.slice(0, 5)
  return (
    <Dialog title={date === today ? 'Plan the day ahead' : 'Plan tomorrow'} onClose={() => open(null)}>
      <p>Pick up to five for {fromYmd(date).toLocaleDateString('en-GB', { weekday: 'long' })}. In the morning, Today shows them one at a time.</p>
      {deck.length > 0 && <section aria-label="Picked"><h3 className="text-xl">Picked</h3><ul className="card mt-2 divide-y divide-hair py-1">{deck.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-1"><span className="min-w-0 break-words font-extrabold">{t.title}</span><button className="btn-text flex-none" aria-label={`Take out ${t.title}`} onClick={() => run(act.unplanTask(t.id, date))}>Take out</button></li>)}</ul></section>}
      {full ? <p role="status">Five is plenty. Take one out to pick another.</p> : <>
        <Capture label="Something new" placeholder="Something new" button="Add" onSaved={(id) => void run(act.planTask(id, date))} />
        {shown.length > 0 && <section aria-label="From your lists"><h3 className="text-xl">From your lists</h3><ul className="card mt-2 divide-y divide-hair py-1">{shown.map(({ task: t, reason }) => <li key={t.id} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0"><span className="block break-words">{t.title}</span><span className="block text-[15px] text-soft">{reason}</span></span><button className="btn btn-soft flex-none" aria-label={`Pick ${t.title}`} onClick={() => run(act.planTask(t.id, date))}>Pick</button></li>)}</ul></section>}
        {!all && rest.length > 5 && <button className="btn-text self-start" onClick={() => setAll(true)}>Show everything</button>}
      </>}
      <button className="btn btn-main self-start" onClick={() => open(null)}>{deck.length ? 'That’s my plan' : 'Not tonight'}</button>
    </Dialog>
  )
}
