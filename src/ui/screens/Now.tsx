'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { leftOf, TIMER_MAX } from '../../core/day.ts'
import { shrink } from '../../steps/shrink.ts'
import { progress } from '../../steps/tiny.ts'
import { clock, run, useBloom } from '../ctx.tsx'
import { lastNote } from '../../core/study.ts'
import { readySound } from '../chime.ts'
import { Top } from '../Top.tsx'
import { Music } from '../Music.tsx'
import { Capture, Fold } from '../parts.tsx'
import { GearNote } from './Tools.tsx'
import { Sticker } from '../stickers.tsx'

export function Now() {
  const { snap, now, live, nowTask: t, shape, open, go } = useBloom(), [said, say] = useState('')
  const end = (fn: () => Promise<unknown>) => { const id = live!.id; void run(fn()).then((ok) => { if (ok) go('finish', id) }) }
  const [timing, setTiming] = useState(false)
  if (!t) return (
    <>
      <Top title="Now" />
      <div className="flex flex-col items-center gap-3 pt-3 text-center"><Sticker name="sun" size={116} className="decor" /><h2 className="text-2xl">What would you like to start?</h2><p className="text-soft">Pick one. Everything else can wait.</p><button className="btn btn-go" onClick={() => open({ kind: 'pick', for: 'now' })}>Pick one thing</button></div>
      {shape.music && <Music />}
    </>
  )
  const steps = progress(t), resting = snap.prefs.rest, min = t.minutes, left = live ? leftOf(live, now) : min * 60_000, over = !!live && left === 0, paused = !!live && live.leftMs !== null && !over
  const before = t.leftOff || (t.assessmentId ? lastNote(snap.tasks, t.assessmentId)?.leftOff : '')
  const deg = live ? (left / (live.plannedMin * 60_000)) * 360 : 360, sec = Math.ceil(left / 1000)
  const smaller = () => {
    const r = shrink(t.title, t.step ? 'smaller' : 'normal', t.step ?? undefined)
    if (r.result === 'step') { say(r.step === t.step ? 'That is as small as it gets.' : ''); void run(act.editTask(t.id, { step: r.step })) }
    else { say(r.result === 'medical' ? 'Changes to medicine are best made with a doctor or pharmacist, so there’s no step here.' : 'What is the very first thing your hands would do? Write that as the step.'); if (r.result === 'manual') open({ kind: 'task', id: t.id }) }
  }
  return (
    <>
      <Top title="Now" />
      <GearNote />
      <div className="text-center">
        <p className="break-words text-soft">{t.step ? t.title : live ? 'Happening now' : 'Next up'}{steps.listed && ` · step ${steps.done + 1} of ${steps.of}`}</p><h2 className="mt-1 text-[28px] break-words">{t.step ?? t.title}</h2>
        {!live && <div className="mt-1 flex flex-wrap justify-center"><button className="btn-text" onClick={smaller}>Make it smaller</button><button className="btn-text" onClick={() => open({ kind: 'pick', for: 'now' })}>Pick another</button></div>}
        {live && steps.listed && <button className="btn-text" onClick={() => run(act.didStep(t.id, t.step!))}>That step’s done</button>}
        {before && <p className="mx-auto mt-2 max-w-md rounded-2xl bg-rest px-3 py-2 text-left break-words"><span className="block text-[15px] text-soft">Where you left off</span>{before}</p>}
        {said && <p role="status" className="text-soft">{said}</p>}
      </div>
      <div className="mx-auto grid aspect-square w-[clamp(204px,30dvh,248px)] flex-none place-items-center rounded-full border-[7px] border-card" style={{ background: `conic-gradient(var(--disc) ${deg}deg, var(--disc-off) ${deg}deg)` }}>
        <div className="flex size-[84%] flex-col items-center justify-center rounded-full bg-card px-3 text-center">
          <Sticker name="sun" size={44} className="decor short:hidden" />
          <p role="timer" aria-live="off" className="font-title text-4xl leading-tight tabular-nums">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</p>
          <p className="text-[15px] leading-tight text-soft" role="status">{over ? 'You started. That counts.' : paused ? (resting ? 'Resting' : 'Paused') : live ? `Ends at ${clock(live.endsAt)}` : 'then you can stop'}</p>
        </div>
      </div>
      {timing ? <TimeEditor key={live?.id ?? 'idle'} running={!!live} save={(n) => (live ? act.setTimeLeft(n) : act.setMinutes(t.id, n))} from={live ? Math.max(1, Math.ceil(left / 60_000)) : min} onClose={() => setTiming(false)} />
        : live ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-2.5"><button className="btn btn-go min-h-14 flex-1 text-lg" onClick={() => end(() => act.complete(t.id))}>Done</button>{!over && <button className="btn btn-soft min-h-14 flex-1 text-lg" onClick={() => run(paused ? (readySound(), act.resumeTimer()) : act.pauseTimer())}>{paused ? 'Carry on' : 'Pause'}</button>}</div>
            <div className="flex flex-wrap justify-between gap-x-1"><button className="btn-text px-0" onClick={() => run(act.extendTimer(5))}>5 more</button><button className="btn-text px-0" onClick={() => setTiming(true)}>Change the time</button><button className="btn-text px-0" onClick={() => end(() => act.stopTimer())}>Stop here</button><button className="btn-text px-0" onClick={() => go('rest')}>Break</button></div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {shape.quiet ? <button className="btn-text self-center" onClick={() => setTiming(true)}>Change the time</button>
              : <div role="group" aria-label="Minutes on the timer" className="flex gap-1.5">{[...new Set([5, 10, 15, 25, min])].sort((a, b) => a - b).slice(0, 5).map((v) => <button key={v} aria-label={`${v} minutes`} aria-pressed={v === min} className={`btn min-w-0 flex-1 px-1 tabular-nums ${v === min ? 'btn-on' : 'btn-soft'}`} onClick={() => run(act.setMinutes(t.id, v))}>{v}</button>)}<button className="btn btn-soft flex-none px-3" onClick={() => setTiming(true)}>Other</button></div>}
            <button className="btn btn-go min-h-14 w-full text-lg" onClick={() => { say(''); readySound(); void run(act.startNow(t.id)) }}>Start {min} {min === 1 ? 'minute' : 'minutes'}</button>
          </div>
        )}
      {shape.catcher && <Fold title="Park a stray thought"><Capture label="Park a thought" placeholder="Park the thought here" button="Park" /><p className="text-[15px] text-soft">It goes to your Inbox.{live ? ' The timer keeps going.' : ''}</p></Fold>}
      {shape.music && (!shape.quiet || !!snap.prefs.music.length) && <Music />}
    </>
  )
}

/** Any whole number of minutes. While the timer runs, it changes how long is left. */
function TimeEditor({ running, from, save, onClose }: { running: boolean; from: number; save: (n: number) => Promise<unknown>; onClose: () => void }) {
  const [text, set] = useState(String(from)), box = useRef<HTMLInputElement>(null), n = Number(text), ok = /^\d+$/.test(text) && n >= 1 && n <= TIMER_MAX
  useEffect(() => { box.current?.focus(); box.current?.select() }, [])
  const by = (d: number) => set(String(Math.min(TIMER_MAX, Math.max(1, (ok ? n : from) + d))))
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (ok) void run(save(n)).then((saved) => { if (saved) onClose() }) }}>
      <label htmlFor="minutes" className="font-title text-lg">{running ? 'Minutes left' : 'Minutes'}</label>
      <div className="mt-1.5 flex items-center gap-2">
        <button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One less" onClick={() => by(-1)}>−</button>
        <input ref={box} id="minutes" className="field text-center font-title text-2xl" inputMode="numeric" autoComplete="off" maxLength={3} value={text} aria-invalid={!ok} aria-describedby="minutes-help" onChange={(e) => set(e.target.value.trim())} />
        <button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One more" onClick={() => by(1)}>+</button>
      </div>
      <p id="minutes-help" className="mt-1.5 text-[15px] text-soft">Any whole number from 1 to {TIMER_MAX}.</p>
      <div className="mt-2 flex gap-2.5"><button className="btn btn-main" disabled={!ok}>Set the time</button><button type="button" className="btn btn-soft" onClick={onClose}>Never mind</button></div>
    </form>
  )
}
