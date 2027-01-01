'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { leftOf, lightAt, suggest, TIMER_MAX } from '../../core/day.ts'
import { shrink } from '../../steps/shrink.ts'
import { progress, tinyStep } from '../../steps/tiny.ts'
import { clock, run, useBloom } from '../ctx.tsx'
import { lastNote } from '../../core/study.ts'
import { readySound } from '../chime.ts'
import { JOYS } from '../../core/joys.ts'
import { Desk, Icon } from '../art.tsx'
import { useSwipe } from '../swipe.ts'
import { Top } from '../Top.tsx'
import { Music } from '../Music.tsx'
import { Capture, Fold } from '../parts.tsx'
import { GearNote } from './Tools.tsx'
import { Sticker } from '../stickers.tsx'

export function Now() {
  const { snap, now, live, nowTask: t, shape, open, go } = useBloom(), [said, say] = useState('')
  const end = (fn: () => Promise<unknown>) => { const id = live!.id; void run(fn()).then((ok) => { if (ok) go('finish', id) }) }
  const [timing, setTiming] = useState(false)
  if (!t) return <Choose />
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
      {!live && <SetUp />}
      {shape.catcher && <Fold title="Park a stray thought"><Capture label="Park a thought" placeholder="Park the thought here" button="Park" /><p className="text-[15px] text-soft">It goes to your Inbox.{live ? ' The timer keeps going.' : ''}</p></Fold>}
      {shape.music && (!shape.quiet || !!snap.prefs.music.length) && <Music />}
    </>
  )
}

const FIRST = ['Phone out of reach', 'Water beside me', 'Only this on the screen', 'Other tabs closed']
/** A moment to clear the way before starting. Ticks are for this moment only, so nothing is ever left undone. */
function SetUp() {
  const { snap } = useBloom(), list = snap.prefs.setup ?? FIRST, [on, set] = useState<string[]>([]), [edit, setEdit] = useState(false), [text, type] = useState(''), ready = list.length > 0 && list.every((x) => on.includes(x))
  return (
    <Fold title="Set the stage">{!edit ? <>
      <ul className="flex flex-col gap-1">{list.map((x) => { const y = on.includes(x); return <li key={x}><button aria-pressed={y} onClick={() => set(y ? on.filter((z) => z !== x) : [...on, x])} className="flex min-h-12 w-full items-center gap-3 text-left"><span className={`grid size-8 flex-none place-items-center rounded-full ${y ? 'pop bg-accent text-bg' : 'border-2 border-line'}`}>{y && <Icon name="check" size={18} bold />}</span><span className={`min-w-0 break-words ${y ? 'text-soft' : ''}`}>{x}</span></button></li> })}</ul>
      <p role="status" className="text-soft">{ready ? 'The stage is set. One thing, for a little while.' : 'Do one, some or none, then start.'}</p><button className="btn-text -ml-2.5 self-start" onClick={() => setEdit(true)}>Change this list</button></>
      : <><ul className="divide-y divide-hair">{list.map((x) => <li key={x} className="flex items-center justify-between gap-2"><span className="min-w-0 break-words">{x}</span><button className="btn-text flex-none" aria-label={`Take out ${x}`} onClick={() => run(act.setSetup(list.filter((z) => z !== x)))}>Take out</button></li>)}</ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(act.setSetup([...list, text])).then((ok) => { if (ok) type('') }) }}><input className="field" aria-label="Add to the set-up list" placeholder="Headphones on" maxLength={80} value={text} onChange={(e) => type(e.target.value)} /><button className="btn btn-main flex-none">Add</button></form><button className="btn btn-soft self-start" onClick={() => setEdit(false)}>Finished</button></>}</Fold>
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

/** Nothing is picked yet: the desk is ready and one idea is on it, never the whole list. A swipe or a tap brings the next one. */
function Choose() {
  const { snap, today, now, day, shape, open, go } = useBloom(), [n, setN] = useState(0), all = suggest(snap.tasks, today, now), ideas = day.survival ? all.slice(0, 1) : all, at = ideas.length ? n % ideas.length : 0, idea = ideas[at], more = ideas.length > 1
  const { way, bind, style } = useSwipe((s) => { if (more) setN(s === 'right' ? (at + ideas.length - 1) % ideas.length : at + 1) }), step = idea && tinyStep(idea.task).step, joy = JOYS[2][Math.floor(now / 3_600_000) % JOYS[2].length]!
  return (
    <>
      <Top title="Now" />
      <div className="decor -mx-5 overflow-hidden lg:mx-0 lg:rounded-[24px]"><Desk light={lightAt(now)} className="h-[clamp(128px,22dvh,186px)] short:h-[104px]" /></div>
      <div className="text-center"><h2 className="text-2xl">{idea ? 'What would you like to start?' : 'The desk is clear'}</h2><p className="mt-1 text-soft short:hidden">{idea ? 'Here’s one idea. Everything else can wait.' : 'Pick something, or simply enjoy it.'}</p></div>
      {idea ? (
        <div className="flex flex-col gap-2.5">
          <div className={`relative ${more ? 'mb-3' : ''}`}>
            {more && <><span aria-hidden="true" className="decor absolute inset-x-7 -bottom-3 h-12 rounded-[22px] bg-main opacity-60" /><span aria-hidden="true" className="decor absolute inset-x-3.5 -bottom-1.5 h-12 rounded-[22px] bg-lav" /></>}
            <section key={idea.task.id} {...(more ? bind : {})} style={style} data-testid="idea" aria-live="polite" aria-label="One idea" className={`pop-in relative rounded-[24px] border border-hair bg-card px-5 py-4 text-center ${more ? 'cursor-grab touch-pan-y select-none' : ''}`}>
              <p className="inline-block rounded-full bg-rest px-3 py-0.5 text-[15px]">{idea.reason}</p>
              <h3 className="mt-2 text-[22px] break-words">{idea.task.title}</h3>
              {step && <p className="mt-1 break-words text-soft">First: {step}</p>}
              {way && <p aria-hidden="true" className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-deep px-4 py-1 whitespace-nowrap text-on-deep">Another one</p>}
            </section>
          </div>
          <button className="btn btn-go min-h-14 w-full text-lg" onClick={() => { readySound(); void run(act.startNow(idea.task.id)) }}><Icon name="start" size={22} />Start {idea.task.minutes} {idea.task.minutes === 1 ? 'minute' : 'minutes'}</button>
          <div className="flex gap-2.5"><button className="btn btn-soft min-w-0 flex-1 px-2" onClick={() => go('step', idea.task.id)}><Icon name="scissors" size={20} />Tiny step</button>{more && <button className="btn btn-soft min-w-0 flex-1 px-2" onClick={() => setN(at + 1)}><Icon name="shuffle" size={20} />Another one</button>}</div>
          <button className="btn-text self-center" onClick={() => open({ kind: 'pick', for: 'now' })}>Pick one thing myself</button>
        </div>
      ) : <button className="btn btn-go self-center" onClick={() => open({ kind: 'pick', for: 'now' })}>Pick one thing</button>}
      {shape.music && <Music />}
      <button className="flex min-h-16 w-full items-center gap-3 rounded-[20px] px-4 py-2.5 text-left" style={{ background: `var(--${joy.tint})` }} onClick={() => go('life', 'joys')}><Icon name={joy.icon} size={24} /><span className="min-w-0 flex-1"><span className="block text-[15px]">Not ready yet? A little joy first</span><span className="block font-extrabold">{joy.text}</span></span><Icon name="next" size={20} /></button>
    </>
  )
}
