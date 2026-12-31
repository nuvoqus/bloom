'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { deleteAll, exportAll } from '../../core/backup.ts'
import { ymd } from '../../core/dates.ts'
import { moduleById } from '../../core/modules.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { CloudBunny, Icon } from '../art.tsx'
import { TopBack } from '../Top.tsx'
import { when } from './Calendar.tsx'
import { coming } from '../../core/study.ts'
import { useSwipe } from '../swipe.ts'
import { Sticker } from '../stickers.tsx'
import { PlanAhead } from './Deck.tsx'

type Way = 'tomorrow' | 'spaces' | 'delete'
/** A clean start, whenever. Swipes mean the same as on Today: right keeps it going, left puts it back in Spaces. */
export function Reset() {
  const { snap, today, part, go, from } = useBloom()
  const cards = snap.tasks.filter((t) => t.status === 'open' && t.anchorDate !== null && t.anchorDate <= today).sort((a, b) => a.anchorDate!.localeCompare(b.anchorDate!) || a.anchoredAt - b.anchoredAt)
  const fixed = coming(snap, today), busy = useRef(false), t = cards[0], page = moduleById(t?.areaId ?? null)
  const move = async (way: Way) => { if (!t || busy.current) return; busy.current = true; try { await run(way === 'delete' ? act.remove(t.id) : way === 'spaces' ? act.letWait(t.id) : act.toTomorrow(t.id)) } finally { busy.current = false } }
  const { way: to, bind, style } = useSwipe((s) => void move(s === 'right' ? 'tomorrow' : 'spaces')), sorting = part === 'sort' && !!t
  return (
    <>
      <TopBack title="Bloom Reset" to={sorting ? 'reset' : from} label={sorting ? 'Bloom Reset' : { now: 'Now', plan: 'Plan', life: 'My Life' }[from as string] ?? 'Today'} />
      {sorting ? (
        <section aria-labelledby="sort"><div className="flex items-center justify-between gap-2"><h2 id="sort" className="text-xl">What about this one?</h2><span className="text-[15px] text-soft">{cards.length === 1 ? 'Last one' : `${cards.length} left`}</span></div>
          <div className="relative mt-3">
            {cards.length > 1 && <div aria-hidden="true" className="absolute inset-x-2 -bottom-1.5 top-4 rotate-[1.4deg] rounded-[28px]" style={{ background: 'var(--sky)' }} />}
            <div key={t.id} data-testid="reset-card" {...bind} className="relative flex min-h-[190px] cursor-grab touch-pan-y flex-col items-center justify-center gap-2 rounded-[28px] bg-card p-5 text-center border border-hair select-none" style={style}>
              <Sticker name={page?.sticker ?? 'cloud'} size={72} tilt={-3} className="decor" /><h3 className="max-w-full text-[24px] break-words">{t.title}</h3><p className="text-soft">{page ? `${page.name} · ` : ''}{minutes(t.minutes)}</p>
              {to && <p aria-hidden="true" className="absolute top-3 rounded-full bg-deep px-4 py-1 text-on-deep">{to === 'right' ? 'Tomorrow' : 'My Life'}</p>}
            </div>
          </div>
          <div className="mt-5 flex gap-2.5"><button className="btn btn-soft flex-1 px-1" onClick={() => move('spaces')}>Back to My Life</button><button className="btn btn-main flex-1 px-1" onClick={() => move('tomorrow')}>Tomorrow</button></div>
          <div className="mt-1 flex justify-between"><button className="btn-text -ml-2.5" onClick={() => move('delete')}>Delete it</button><button className="btn-text -mr-2.5" onClick={() => go('reset')}>Leave the rest</button></div>
        </section>
      ) : <>
        <div className="text-center"><CloudBunny className="h-[clamp(90px,18dvh,140px)]" /><h2 className="text-[24px]">You can begin again.</h2><p className="text-soft">No guilt, no catching up.</p></div>
        {fixed.length > 0 && <section aria-label="These stay put"><ul className="card divide-y divide-hair py-1">{fixed.slice(0, 5).map((i) => <li key={`${i.kind}${i.id}${i.date}`} className="flex min-h-12 items-center gap-3 py-1.5"><span className="text-accent"><Icon name="lock" /></span><span className="min-w-0 flex-1 break-words">{i.title}</span><span className="flex-none text-[15px] text-soft">{when(i, today)}</span></li>)}</ul><p className="mt-2 text-[15px] text-soft">{fixed.length > 5 ? `These and ${fixed.length - 5} more stay put.` : 'These stay put.'} Bloom never clears deadlines, bills, medicines or bookings.</p></section>}
        <button className="btn btn-go min-h-14" onClick={() => void run(act.clearToday()).then((ok) => { if (ok) go('today') })}>{t ? `Clear ${cards.length === 1 ? 'one task' : `${cards.length} tasks`} from today` : 'Start today again'}</button>
        {t && <button className="btn btn-soft" onClick={() => go('reset', 'sort')}>Go through them one by one</button>}
        <p className="text-center text-[15px] text-soft">Tasks go back to My Life. Nothing is deleted, and you can undo it.</p>
        <section className="card p-5" aria-labelledby="ahead"><h2 id="ahead" className="text-xl">Get ready for tomorrow</h2><p className="mt-1 mb-3">Pick up to five. In the morning, Today shows them one at a time.</p><PlanAhead /></section>
        <button className="btn-text self-center" onClick={() => go('settings', 'data')}>Erase everything and start over</button>
      </>}
    </>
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
