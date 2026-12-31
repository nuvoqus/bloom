'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { suggest } from '../../core/day.ts'
import { ago, askOf, isNight } from '../../core/still.ts'
import { chime } from '../chime.ts'
import { clock, run, useBloom } from '../ctx.tsx'
import { Capture, Dialog } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'

/** Questions the person closed without answering. Each is asked once. */
let closed = 0
/** Asks once whether the person is still on it. Shown over any screen, but never over an open sheet. */
export function Still() {
  const { snap, now, live } = useBloom(), a = askOf(live, snap.prefs.still, now)
  if (!a || !live || a.at === closed) return null
  const t = snap.tasks.find((x) => x.id === live.taskId)
  return t ? <Question key={a.at} at={a.at} /> : null
}
function Question({ at }: { at: number }) {
  const { snap, today, now, live, list, go } = useBloom(), a = askOf(live, snap.prefs.still, now), t = snap.tasks.find((x) => x.id === live?.taskId), [moved, setMoved] = useState(false), [, again] = useState(0), rang = useRef(false)
  useEffect(() => {
    if (rang.current) return; rang.current = true
    const p = snap.prefs.still, fresh = Date.now() - at < 60_000
    if (p.sound && fresh && !(p.nightQuiet && isNight(Date.now()))) { void chime(); navigator.vibrate?.(120) }
  }, [at, snap.prefs.still])
  if (!a || !t || !live) return null
  const id = live.id, end = (work: Promise<unknown>) => void run(work).then((ok) => { if (ok) go('finish', id) })
  const close = () => { closed = at; again((n) => n + 1) }
  const more = Math.min(15, t.minutes), others = [...new Set([...list.all, ...suggest(snap.tasks, today, now).map((x) => x.task)])].filter((x) => x.id !== t.id).slice(0, 4)
  const to = (id: string) => void run(act.switchTo(id, a)).then((ok) => { if (ok) go('now') })
  if (moved) return (
    <Dialog title="What are you on now?" onClose={() => setMoved(false)}>
      <p>That’s fine. “{t.title}” keeps its place, and the timer moves with you.</p>
      <Capture label="Something new" placeholder="Something new" button="Start" onSaved={to} />
      {others.length > 0 && <ul className="flex flex-col gap-2">{others.map((x) => <li key={x.id}><button className="card w-full text-left font-extrabold break-words" onClick={() => to(x.id)}>{x.title}</button></li>)}</ul>}
      <button className="btn-text -ml-2.5 self-start" onClick={() => end(act.stopAt(a))}>Nothing for now</button>
    </Dialog>
  )
  return (
    <Dialog title={a.away ? 'Welcome back' : 'Still there?'} lead={<Sticker name="cloud" size={48} />} onClose={close}>
      <p>{a.away ? <>You were on <b className="break-words">{t.title}</b>. I asked at {clock(a.at)}, {ago(now - a.at)} ago, and nothing since then is counted yet.</> : a.end ? <>Time’s up on <b className="break-words">{t.title}</b>. How is it going?</> : <>Are you still on <b className="break-words">{t.title}</b>?</>}</p>
      <div className="flex flex-col gap-2.5">
        <button className="btn btn-go min-h-14 text-lg" onClick={() => run(act.stillOn(a, more))}>{a.away ? 'I was on it the whole time' : a.end ? `Still on it, ${more} more` : 'Still on it'}</button>
        {a.away && <button className="btn btn-soft min-h-13" onClick={() => run(act.backOn(a, more))}>I drifted, but I’m back on it</button>}
        <button className="btn btn-soft min-h-13" onClick={() => end(act.finishAt(a))}>I finished it</button>
        <button className="btn btn-soft min-h-13" onClick={() => setMoved(true)}>I moved to something else</button>
      </div>
      <button className="btn-text self-center" onClick={() => end(act.stopAt(a))}>Stop for now</button>
    </Dialog>
  )
}
