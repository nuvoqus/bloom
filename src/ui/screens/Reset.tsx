'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { deleteAll, exportAll } from '../../core/backup.ts'
import { ymd } from '../../core/dates.ts'
import { moduleById } from '../../core/modules.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { useSwipe } from '../swipe.ts'
import { Sticker } from '../stickers.tsx'
import { PlanAhead } from './Deck.tsx'

type Way = 'tomorrow' | 'vault' | 'delete'
const WAYS = { left: 'delete', up: 'vault', right: 'tomorrow' } as const
export function Reset() {
  const { snap, today, go } = useBloom()
  const cards = snap.tasks.filter((t) => t.status === 'open' && t.anchorDate !== null && t.anchorDate <= today).sort((a, b) => a.anchorDate!.localeCompare(b.anchorDate!) || a.anchoredAt - b.anchoredAt)
  const busy = useRef(false), t = cards[0], page = moduleById(t?.areaId ?? null)
  const move = async (way: Way) => { if (!t || busy.current) return; busy.current = true; try { await run(way === 'delete' ? act.remove(t.id) : way === 'vault' ? act.letWait(t.id) : act.toTomorrow(t.id)) } finally { busy.current = false } }
  const { way: to, bind, style } = useSwipe((s) => void move(WAYS[s]), true), w = to && WAYS[to]
  const hint = { tomorrow: 'Tomorrow', vault: 'Vault', delete: 'Delete' }
  return (
    <>
      <header><h1 className="text-[34px]">Reset</h1><p className="text-soft">Start again whenever you like. Nothing here is late.</p></header>
      <section className="card" aria-labelledby="clear"><h2 id="clear" className="text-xl">Clear today</h2>
        <p className="mt-1">Unfinished tasks go back to the Vault. The timer and today’s choices start again. Nothing is deleted.</p>
        <button className="btn btn-main mt-3" onClick={() => void run(act.clearToday()).then((ok) => { if (ok) go('today') })}>Clear today</button>
      </section>
      {t && (
        <section aria-labelledby="sort"><h2 id="sort" className="text-xl">Or sort them one by one</h2>
          <div className="relative mx-3 mt-4">
            {cards.length > 1 && <div aria-hidden="true" className="absolute inset-0 rotate-2 rounded-[30px]" style={{ background: 'var(--sky)' }} />}
            <div key={t.id} data-testid="reset-card" {...bind} className="relative flex min-h-[190px] cursor-grab touch-none flex-col items-center justify-center gap-2 rounded-[30px] bg-card p-5 text-center select-none" style={style}>
              <Sticker name={page?.sticker ?? 'cloud'} size={72} tilt={-3} className="decor" /><h3 className="text-[24px] break-words">{t.title}</h3><p className="text-soft">{page ? `${page.name}, ` : ''}{minutes(t.minutes)}</p>
              {w && <p aria-hidden="true" className="absolute top-3 rounded-full bg-deep px-4 py-1 text-on-deep">{hint[w]}</p>}
            </div>
          </div>
          <div className="mt-5 flex gap-2">{([['delete', 'Delete'], ['vault', 'Vault'], ['tomorrow', 'Tomorrow']] as const).map(([k, label]) => <button key={k} onClick={() => move(k)} className="btn btn-soft flex-1 px-1">{label}</button>)}</div>
          <p className="mt-2 text-center text-[15px] text-soft">Or swipe the card: left, up or right.</p>
        </section>
      )}
      <PlanAhead />
      <section aria-labelledby="fresh"><h2 id="fresh" className="text-xl">Start completely fresh</h2><p className="mt-1 text-soft">Erases everything in Bloom on this device, as if you had just opened it for the first time.</p><EraseAll label="Erase everything" /></section>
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
