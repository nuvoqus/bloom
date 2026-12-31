'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { deleteAll, exportAll } from '../../core/backup.ts'
import { addDays, fromYmd, isYmd, ymd } from '../../core/dates.ts'
import { moduleById } from '../../core/modules.ts'
import { blankDay, deckOf, dueText, roomLeft } from '../../core/day.ts'
import type { Task } from '../../core/types.ts'
import { smaller, tinyStep } from '../../steps/tiny.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { handOver, shareWords } from '../files.ts'
import { CloudBunny, Icon, type IconName } from '../art.tsx'
import { TopBack } from '../Top.tsx'
import { when } from './Calendar.tsx'
import { coming } from '../../core/study.ts'
import { useSwipe } from '../swipe.ts'
import { PlanAhead } from './Deck.tsx'

/** A clean start, whenever. Swipes on a card mean what they mean in its list of days: right is tomorrow, left is no day yet. */
export function Reset() {
  const { snap, today, day, part, go, from } = useBloom(), [kept, setKept] = useState<string[]>([]), [total, setTotal] = useState(0)
  // What waits under "If there's time" is on today too.
  const waiting = deckOf(snap.tasks, { ...day, survival: false }), cards = snap.tasks.filter((t) => t.status === 'open' && ((t.anchorDate !== null && t.anchorDate <= today) || waiting.includes(t))).sort((a, b) => (a.anchorDate ?? today).localeCompare(b.anchorDate ?? today) || a.anchoredAt - b.anchoredAt)
  const left = cards.filter((t) => !kept.includes(t.id)), fixed = coming(snap, today), t = left[0], sorting = part === 'sort', all = Math.max(total, left.length)
  const leave = () => { setKept([]); setTotal(0) }
  return (
    <>
      <TopBack title="Bloom Reset" to={sorting ? 'reset' : from} label={sorting ? 'Bloom Reset' : { now: 'Now', plan: 'Plan', life: 'My Life' }[from as string] ?? 'Today'} />
      {sorting && t ? <OneCard key={t.id} t={t} at={all - left.length + 1} of={all} onKeep={() => setKept([...kept, t.id])} onStart={() => { if (all > total) setTotal(all) }} />
      : sorting ? <div className="flex flex-col gap-4 text-center"><CloudBunny className="h-[clamp(90px,18dvh,140px)]" /><h2 className="text-[24px]">{all ? 'That’s all of them.' : 'Nothing to go through.'}</h2><p className="text-soft">{all ? 'Everything is where you put it.' : 'Today has nothing on it.'}</p><a className="btn btn-go" href="#today" onClick={leave}>Back to Today</a></div> : <>
        <div className="text-center"><CloudBunny className="h-[clamp(90px,18dvh,140px)]" /><h2 className="text-[24px]">You can begin again.</h2><p className="text-soft">No guilt, no catching up.</p></div>
        {fixed.length > 0 && <section aria-label="These stay put"><ul className="card divide-y divide-hair py-1">{fixed.slice(0, 5).map((i) => <li key={`${i.kind}${i.id}${i.date}`} className="flex min-h-12 items-center gap-3 py-1.5"><span className="text-accent"><Icon name="lock" /></span><span className="min-w-0 flex-1 break-words">{i.title}</span><span className="flex-none text-[15px] text-soft">{when(i, today)}</span></li>)}</ul><p className="mt-2 text-[15px] text-soft">{fixed.length > 5 ? `These and ${fixed.length - 5} more stay put.` : 'These stay put.'} Bloom never clears deadlines, bills, medicines or bookings.</p></section>}
        <button className="btn btn-go min-h-14" onClick={() => void run(act.clearToday()).then((ok) => { if (ok) go('today') })}>{cards.length ? `Clear ${cards.length === 1 ? 'one task' : `${cards.length} tasks`} from today` : 'Start today again'}</button>
        {cards.length > 0 && <button className="btn btn-soft" onClick={() => { leave(); go('reset', 'sort') }}>Go through them one by one</button>}
        <p className="text-center text-[15px] text-soft">Tasks go back to My Life. Nothing is deleted, and you can undo it.</p>
        <section className="card p-5" aria-labelledby="ahead"><h2 id="ahead" className="text-xl">Get ready for tomorrow</h2><p className="mt-1 mb-3">Pick up to five. In the morning, Today shows them one at a time.</p><PlanAhead /></section>
        <button className="btn-text self-center" onClick={() => go('settings', 'data')}>Erase everything and start over</button>
      </>}
    </>
  )
}

/** One task and every fair way on for it. Something with a deadline asks once more before it leaves sight. */
function OneCard({ t, at, of, onKeep, onStart }: { t: Task; at: number; of: number; onKeep: () => void; onStart: () => void }) {
  const { snap, today, go } = useBloom(), [more, setMore] = useState<'day' | 'help' | null>(null), [sure, setSure] = useState<'archive' | 'delete' | null>(null), busy = useRef(false)
  const once = async (fn: () => Promise<unknown>) => { if (busy.current) return; busy.current = true; onStart(); try { await run(fn()) } finally { busy.current = false } }
  const { way, bind, style } = useSwipe((s) => void once(() => (s === 'right' ? act.moveTo(t.id, addDays(today, 1)) : act.letWait(t.id))))
  const page = moduleById(t.areaId), tiny = tinyStep(t), less = smaller(t, tiny.step) ?? tiny.step, tomorrow = addDays(today, 1), room = roomLeft(snap.tasks, snap.days.find((d) => d.id === tomorrow) ?? blankDay(tomorrow))
  const guard = (what: 'archive' | 'delete', fn: () => Promise<unknown>) => { if (t.due && sure !== what) setSure(what); else void once(fn) }
  const small = async () => { if (less && less !== t.step) await run(act.editTask(t.id, { step: less })); go('step', t.id) }
  return (
    <section aria-labelledby="sort" className="flex flex-col gap-3.5"><p className="-mt-3 text-center text-[15px] text-soft">{at} of {of}</p>
      <div className="relative">{of > at && <div aria-hidden="true" className="decor absolute inset-x-2 -bottom-1.5 top-4 rotate-[1.4deg] rounded-[26px]" style={{ background: 'var(--sky)' }} />}
        <div data-testid="reset-card" {...bind} className="relative cursor-grab touch-pan-y rounded-[26px] border border-hair bg-card px-5 py-6 text-center select-none" style={style}><h2 id="sort" className="text-[24px] break-words">{t.title}</h2><p className="mt-1 text-[15px] text-soft">{page ? `${page.name} · ` : ''}about {minutes(t.minutes)}{t.due ? ` · ${dueText(t.due, today)}` : ''}</p>
          {way && <p aria-hidden="true" className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-deep px-4 py-1 whitespace-nowrap text-on-deep">{way === 'right' ? 'Tomorrow' : 'No day yet'}</p>}</div></div>
      <ul className="card divide-y divide-hair py-0">
        <Way icon="plan" name="Choose a new day" about={room ? `Tomorrow has room for ${room}` : 'Tomorrow is already full'} open={more === 'day'} onClick={() => setMore(more === 'day' ? null : 'day')} />
        {more === 'day' && <li className="py-3"><Days t={t} pick={(d) => void once(() => (d ? act.moveTo(t.id, d) : act.letWait(t.id)))} /></li>}
        <Way icon="scissors" name="Make it smaller" about={tiny.why === 'medical' ? 'This one is yours to decide' : less ?? 'Find the first tiny step'} onClick={() => void small()} />
        <Way icon="people" name="Ask for help" about="Hand it over or share it" open={more === 'help'} onClick={() => setMore(more === 'help' ? null : 'help')} />
        {more === 'help' && <li className="py-3"><AskHelp t={t} hand={(who) => void once(() => act.handTo(t.id, who))} /></li>}
        {!t.assessmentId && <Way icon="box" name="Archive it" about="Out of the way, easy to find" onClick={() => guard('archive', () => act.archive(t.id))} />}
      </ul>
      {sure && <div role="alert" className="card"><p><b className="font-extrabold">{dueText(t.due!, today)}.</b> {sure === 'archive' ? 'Archived things don’t come up again by themselves.' : 'Deleting takes the deadline away too.'}</p><div className="mt-2.5 flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => setSure(null)}>Leave it</button><button className="btn btn-soft" onClick={() => void once(() => (sure === 'archive' ? act.archive(t.id) : act.remove(t.id)))}>{sure === 'archive' ? 'Archive it anyway' : 'Delete it anyway'}</button></div></div>}
      <div className="flex justify-between"><button className="btn-text -ml-2.5" onClick={() => { onStart(); if (t.anchorDate === null || t.anchorDate === today) onKeep(); else void once(() => act.moveTo(t.id, today)).then(onKeep) }}>Keep it for today</button><button className="btn-text -mr-2.5" onClick={() => guard('delete', () => act.remove(t.id))}>Delete</button></div>
    </section>
  )
}
const Way = ({ icon, name, about, open, onClick }: { icon: IconName; name: string; about: string; open?: boolean; onClick: () => void }) => <li><button aria-expanded={open} className="flex min-h-15 w-full items-center gap-3 py-2 text-left" onClick={onClick}><span className="text-accent"><Icon name={icon} size={24} /></span><span className="min-w-0 flex-1"><span className="block font-extrabold">{name}</span><span className="block text-[15px] break-words text-soft">{about}</span></span><Icon name="next" size={20} /></button></li>
/** The next days with their room. A task with a deadline is not offered days after it. */
function Days({ t, pick }: { t: Task; pick: (d: string | null) => void }) {
  const { snap, today } = useBloom(), last = t.due && t.due > today ? t.due : undefined, days = [1, 2, 3, 4].map((n) => addDays(today, n)).filter((d) => !last || d <= last)
  return (
    <div className="flex flex-col gap-2.5"><div className="grid grid-cols-2 gap-2">{days.map((d, i) => { const n = roomLeft(snap.tasks, snap.days.find((x) => x.id === d) ?? blankDay(d)); return <button key={d} className="btn btn-soft flex-col gap-0 py-2" onClick={() => pick(d)}><span>{i === 0 ? 'Tomorrow' : fromYmd(d).toLocaleDateString('en-GB', { weekday: 'long' })}</span><span className="text-[14px] font-normal text-soft">{n ? `room for ${n}` : 'full, but you can'}</span></button> })}</div>
      <label className="flex items-center gap-2.5"><span className="flex-none">Another day</span><input type="date" className="field" min={addDays(today, 1)} max={last} onChange={(e) => { const d = e.target.value; if (isYmd(d) && d > today && (!last || d <= last)) pick(d) }} /></label>
      <button className="btn-text self-start -ml-2.5" onClick={() => pick(null)}>No day yet, keep it in My Life</button></div>
  )
}
/** A message to send yourself, and a note of who has it. Bloom contacts nobody. */
export function AskHelp({ t, hand }: { t: Task; hand: (who: string) => void }) {
  const [words, setWords] = useState(`Hi! Could you help me with something? It’s this: ${t.title}. Even a small part would make it easier.`), [who, setWho] = useState(''), [said, say] = useState('')
  return (
    <div className="flex flex-col gap-2.5"><label className="flex flex-col gap-1.5"><span>A message to send</span><textarea className="field" rows={3} maxLength={600} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <button className="btn btn-soft" onClick={() => void shareWords(words).then(say)}>Send it to someone</button><p role="status" className="-my-1 text-[15px] text-soft">{said}</p>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); hand(who) }}><label className="flex min-w-0 flex-1 flex-col gap-1.5"><span>Who has it now?</span><input className="field" maxLength={60} placeholder="A name, or leave empty" value={who} onChange={(e) => setWho(e.target.value)} /></label><button className="btn btn-main flex-none">They have it</button></form></div>
  )
}

/** Asks first, offers a copy, then empties Bloom on this device. */
export function EraseAll({ label }: { label: string }) {
  const { open, go } = useBloom(), [ask, setAsk] = useState(false), [said, say] = useState('')
  const copy = async () => { if (await handOver(`bloom-backup-${ymd()}.json`, await exportAll(), 'application/json')) { say('Backup file made.'); await run(act.backedUp()) } }
  if (!ask) return <button className="btn-text -ml-2.5 self-start" onClick={() => setAsk(true)}>{label}</button>
  return (
    <div className="card mt-2" role="group" aria-label="Are you sure?"><p>Every task, note, page, health and money record on this device will be gone, and Spotify will be unlinked. This can’t be undone.</p><p className="mt-1.5">You can save a copy first and bring it back later. Recordings aren’t in it.</p>
      <div className="mt-3 flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => void copy()}>Save a backup first</button><button className="btn btn-soft" onClick={() => setAsk(false)}>Keep everything</button></div>
      <p role="status">{said}</p><button className="btn-text -ml-2.5 mt-1" onClick={() => void deleteAll().then(() => { open(null); go('today') })}>Yes, {label.toLowerCase()}</button>
    </div>
  )
}
