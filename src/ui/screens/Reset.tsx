'use client'
import { useRef } from 'react'
import * as act from '../../core/actions.ts'
import { anchorsOn } from '../../core/day.ts'
import { moduleById } from '../../core/modules.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { useSwipe } from '../swipe.ts'
import { Sticker } from '../stickers.tsx'
import { PlanAhead } from './Deck.tsx'

type Way = 'tomorrow' | 'vault' | 'drop'
const WAYS = { left: 'drop', up: 'vault', right: 'tomorrow' } as const
export function Reset() {
  const { snap, today, go } = useBloom()
  const cards = snap.tasks.filter((t) => t.status === 'open' && t.anchorDate !== null && t.anchorDate <= today).sort((a, b) => a.anchorDate!.localeCompare(b.anchorDate!) || a.anchoredAt - b.anchoredAt)
  const busy = useRef(false)
  const t = cards[0], page = moduleById(t?.areaId ?? null)
  const move = async (way: Way) => { if (!t || busy.current) return; busy.current = true; try { await run(way === 'drop' ? act.drop(t.id) : way === 'vault' ? act.letWait(t.id) : act.toTomorrow(t.id)) } finally { busy.current = false } }
  const { way: to, bind, style } = useSwipe((s) => void move(WAYS[s]), true), w = to && WAYS[to]
  const hint = { tomorrow: 'Tomorrow', vault: 'Vault', drop: 'Let it go' }
  if (!t) return (
    <>
      <h1 className="text-[34px]">{anchorsOn(snap.tasks, today).length ? 'All clear' : 'A fresh page'}</h1>
      <div className="flex flex-col items-center gap-4 pt-8 text-center"><Sticker name="sun" size={180} className="decor" /><h2 className="text-2xl">Tomorrow’s page is ready</h2><p className="text-soft">Nothing is left to sort.</p><PlanAhead /><button className="btn btn-soft" onClick={() => go('today')}>Back to Today</button></div>
    </>
  )
  return (
    <>
      <header><h1 className="text-[34px]">A fresh page</h1><p className="text-soft">One card at a time. Nothing here is late.</p></header>
      <div className="relative mx-3 mt-3 min-h-[330px]">
        <div aria-hidden="true" className="absolute inset-0 rotate-4 rounded-[30px]" style={{ background: 'var(--pink)' }} /><div aria-hidden="true" className="absolute inset-0 -rotate-3 rounded-[30px]" style={{ background: 'var(--sky)' }} />
        <div key={t.id} data-testid="reset-card" {...bind}
          className="relative flex min-h-[330px] cursor-grab touch-none flex-col items-center justify-center gap-3 rounded-[30px] bg-card p-6 text-center select-none" style={style}>
          <Sticker name={page?.sticker ?? 'cloud'} size={116} tilt={-3} className="decor" /><h2 className="text-[27px] break-words">{t.title}</h2><p className="text-soft">{page ? `${page.name}, ` : ''}{minutes(t.minutes)}</p>
          {w && <p aria-hidden="true" className="absolute top-4 rounded-full bg-deep px-4 py-1 text-on-deep">{hint[w]}</p>}
        </div>
      </div>
      <div className="mt-4 flex gap-2.5">
        {([['drop', 'Let it go', 'flower'], ['vault', 'Vault', 'book'], ['tomorrow', 'Tomorrow', 'sun']] as const).map(([k, label, s]) => <button key={k} onClick={() => move(k)} className="btn btn-soft min-h-24 flex-1 flex-col gap-1 px-1"><Sticker name={s} size={44} />{label}</button>)}
      </div>
      <p className="text-center text-[15px] text-soft">Or swipe the card: left, up or right.</p>
      <PlanAhead />
      {cards.length > 3 && <button className="btn-text self-center" onClick={() => run(act.allToVault(cards.map((c) => c.id)))}>Put them all back in the Vault</button>}
    </>
  )
}
