'use client'
import { smallest } from '../../core/steps.ts'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { MEDICAL, progress, smaller, tinyStep } from '../../steps/tiny.ts'
import { CloudBunny, Icon, Windowsill } from '../art.tsx'
import { chime, readySound } from '../chime.ts'
import { isNight } from '../../core/still.ts'
import { liveSession } from '../../core/day.ts'
import { clock, run, useBloom } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'
import { useSwipe } from '../swipe.ts'

/** The task in the address. Gone or finished tasks send the person back to Today instead of showing an empty screen. */
const useTask = () => { const { snap, part } = useBloom(); return snap.tasks.find((t) => t.id === part && t.status === 'open') }
const Gone = () => <><TopBack title="One tiny step" to="today" label="Today" /><p className="text-center">That task is finished or gone.</p><a className="btn btn-go" href="#today">Back to Today</a></>

/** One tiny step and nothing else. There is no clock here: starting is its own thing, apart from working for a while. */
export function Step() {
  const { list, open, go } = useBloom(), t = useTask(), [said, say] = useState(''), [own, setOwn] = useState(''), busy = useRef(false)
  const tiny = t ? tinyStep(t) : null, at = t && progress(t), step = tiny?.step ?? null
  const once = async (fn: () => Promise<boolean>, then: () => void) => { if (busy.current) return; busy.current = true; try { if (await fn()) then() } finally { busy.current = false } }
  const did = () => { if (t && step) void once(() => run(act.didStep(t.id, step)), () => go('began', t.id)) }
  const wait = () => { if (t) void once(() => run(act.letWait(t.id)), () => go('today')) }
  const { way, bind, style } = useSwipe((s) => { if (step) { if (s === 'right') did(); else wait() } })
  if (!t) return <Gone />
  const timer = () => { readySound(); void once(() => run(act.startNow(t.id)), () => go('now')) }
  const less = () => { const s = smaller(t, step); if (s) { say(''); void run(act.editTask(t.id, { step: s })) } else say('That is as small as it gets.') }
  const others = list.all.filter((x) => x.id !== t.id)
  return (
    <>
      <TopBack title="One tiny step" to="today" label="Today" />
      <div {...(step ? bind : {})} style={style} data-testid="step-card" className={`relative overflow-hidden rounded-[26px] border border-hair bg-card text-center ${step ? 'cursor-grab touch-pan-y select-none' : ''}`}>
        <Windowsill className="h-[clamp(110px,26dvh,220px)]" />
        <div className="px-5 pt-4 pb-5">
          <p className="text-[15px] break-words text-soft">{t.title}{at!.listed && ` · step ${at!.done + 1} of ${at!.of}`}</p>
          {step ? <><h2 className="mt-1.5 text-[26px] break-words">{step}</h2>{smallest(t, t.step) && <p className="mt-1 break-words">Start with: {smallest(t, t.step)}</p>}</> : <h2 className="mt-1.5 text-[22px]">{tiny!.why === 'medical' ? 'This one is yours to decide' : t.did?.length ? 'What’s the next tiny step?' : 'What would your hands do first?'}</h2>}
          {tiny!.why === 'medical' && <p className="mt-1">{MEDICAL}</p>}
        </div>
        {way && <p aria-hidden="true" className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-deep px-4 py-1 whitespace-nowrap text-on-deep">{way === 'right' ? 'I did it' : 'Not today'}</p>}
      </div>
      {step ? <>
        <button className="btn btn-go min-h-[58px] w-full text-lg" onClick={did}>I did it</button>
        <button className="btn btn-soft w-full" onClick={less}><Icon name="scissors" size={20} />Make it smaller</button>
      </> : <>
        {tiny!.why === 'ask' && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void run(act.editTask(t.id, { step: own })).then((ok) => { if (ok) setOwn('') }) }}><input className="field" aria-label="A tiny step" placeholder="Open the document" maxLength={200} value={own} onChange={(e) => setOwn(e.target.value)} /><button className="btn btn-go flex-none">Use it</button></form>}
        <button className="btn btn-soft w-full" onClick={timer}><Icon name="clock" size={20} />Work on it with a timer</button>
      </>}
      <p role="status" className="-my-2 text-center text-soft">{said}</p>
      <div className="flex justify-between"><button className="btn-text -ml-2.5" onClick={wait}>Not today</button><button className="btn-text -mr-2.5" onClick={() => { if (others[0]) go('step', others[(list.all.indexOf(t)) % others.length]!.id); else open({ kind: 'pick', for: 'step' }) }}>Another task</button></div>
      {step && <p className="text-center text-[15px] text-soft">No clock on this screen. You can also swipe the card: right for “I did it”, left for “Not today”.</p>}
    </>
  )
}

/** After a step: it counted, and every way on is as good as the others. */
export function Began() {
  const { go, open } = useBloom(), t = useTask(), [own, setOwn] = useState('')
  if (!t) return <Gone />
  const p = progress(t), n = p.done, next = t.step
  const timer = () => { readySound(); void run(act.startNow(t.id)).then((ok) => { if (ok) go('now') }) }
  return (
    <>
      <div className="text-center"><CloudBunny className="h-[clamp(96px,20dvh,150px)]" /><h1 className="mt-1 text-[25px]">{n > 1 ? 'Another step. That counts.' : 'You began. That counts.'}</h1><p className="break-words text-soft">{p.listed ? `${n} of ${p.of} steps` : n === 1 ? 'One tiny step done' : `${n} tiny steps done`} on {t.title}</p></div>
      {p.listed && <Bar part={n / p.of} />}
      <h2 className="text-lg">What feels right now?</h2>
      {next ? <button className="btn btn-go min-h-[56px] break-words" onClick={() => go('step', t.id)}>Next tiny step: {next}</button> : <button className="btn btn-go min-h-[56px]" onClick={timer}><Icon name="clock" size={20} />Work on it with a timer</button>}
      {next ? <button className="btn btn-soft" onClick={timer}><Icon name="clock" size={20} />Work on it with a timer</button>
        : <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void run(act.editTask(t.id, { step: own })).then((ok) => { if (ok) go('step', t.id) }) }}><input className="field" aria-label="Next tiny step" placeholder="Or name the next tiny step" maxLength={200} value={own} onChange={(e) => setOwn(e.target.value)} /><button className="btn btn-soft flex-none">Next</button></form>}
      <button className="btn btn-soft" onClick={() => go('rest', t.id)}><Icon name="leaf" size={20} />Rest a little</button>
      <button className="btn btn-soft" onClick={() => void run(act.letWait(t.id)).then((ok) => { if (ok) go('today') })}><Icon name="next" size={20} />Do something else</button>
      <div className="flex flex-wrap justify-between"><button className="btn-text -ml-2.5" onClick={() => (next ? open({ kind: 'task', id: t.id }) : void run(act.complete(t.id)).then((ok) => { if (ok) go('today') }))}>{next ? 'See all the steps' : 'The whole thing is done'}</button><a className="btn-text -mr-2.5 flex items-center" href="#today">That’s enough for now</a></div>
    </>
  )
}
export const Bar = ({ part, color = 'var(--accent)' }: { part: number; color?: string }) => <div aria-hidden="true" className="h-3 w-full overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full" style={{ width: `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%`, background: color }} /></div>

const gentle = ['Drink some water.', 'Look out of a window for a bit.', 'Stretch your hands and shoulders.', 'Step outside if you can.', 'Lie down. That counts too.']
/** A rest is not time lost. This page only says when it ends. On any other page Bloom asks, see Still.tsx, which also rings. */
export function Rest() {
  const { snap, now, part, go } = useBloom(), had = snap.prefs.rest, r = had && now - (had.until ?? had.from) < 3 * 3_600_000 ? had : null, live = liveSession(snap.sessions), t = snap.tasks.find((x) => x.id === (live?.taskId ?? part) && x.status === 'open'), over = !!r?.until && now >= r.until, rang = useRef(false)
  useEffect(() => { if (!over || rang.current || !r?.until) return; rang.current = true; const p = snap.prefs.still; if (!(p.on && p.back !== 0) && Date.now() - r.until < 60_000 && p.sound && !(p.nightQuiet && isNight(Date.now()))) void chime() }, [over, r, snap.prefs.still])
  const rest = (n: number | null) => { readySound(); rang.current = false; void run(act.takeRest(n)) }
  const back = () => { readySound(); void run(act.resumeTimer()).then((ok) => { if (ok) { if (live) go('now'); else if (t) go('step', t.id); else go('today') } }) }
  const enough = () => { const id = live?.id; void run(act.stopTimer()).then((ok) => { if (ok) { if (id) go('finish', id); else go('today') } }) }
  return (
    <>
      <TopBack title="Rest a little" to={live ? 'now' : 'today'} label={live ? 'Now' : 'Today'} />
      <CloudBunny className="h-[clamp(110px,24dvh,170px)]" />
      {!r ? <>
        <h2 className="text-center text-[23px]">How long would feel good?</h2>
        {live && <p className="-mt-3 text-center text-soft">Your timer waits for you.</p>}
        <div role="group" aria-label="Length of the rest" className="grid grid-cols-3 gap-2.5">{[5, 10, 20].map((n) => <button key={n} className="btn btn-soft min-h-14" onClick={() => rest(n)}>{n} min</button>)}</div>
        <button className="btn btn-soft" onClick={() => rest(null)}>No clock, just rest</button>
        <button className="btn btn-soft" onClick={() => go('life', 'joys')}>Something small and nice</button>
      </> : <>
        <div className="text-center" role="status"><h2 className="text-[25px]">{over ? 'Whenever you’re ready' : r.what ? r.what : r.until ? `Resting until ${clock(r.until)}` : 'Resting'}</h2><p className="mt-1 text-soft">{over ? 'No hurry. Your place is kept.' : r.what ? (r.until ? `Until ${clock(r.until)}. ${live ? 'Your timer waits.' : 'Nothing else to do.'}` : 'No clock.') : gentle[Math.floor(r.from / 1000) % gentle.length]}</p></div>
        <button className="btn btn-go min-h-14" onClick={back}>{t ? 'Back to it' : 'I’m back'}</button>
        <button className="btn btn-soft" onClick={() => rest(r.until && !over ? Math.ceil((r.until - now) / 60_000) + 5 : 5)}>{r.until ? '5 more minutes' : 'Set 5 minutes'}</button>
      </>}
      <button className="btn-text self-center" onClick={enough}>That’s enough for today</button>
    </>
  )
}
