'use client'
import { useEffect, useState } from 'react'
import * as act from '../../core/actions.ts'
import { setDevice } from '../../core/device.ts'
import { TOOK_MAX, tookMinutes } from '../../core/honest.ts'
import { leftOf } from '../../core/day.ts'
import { ranMs } from '../../core/still.ts'
import type { Session, Task } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { readySound } from '../chime.ts'
import { clock, lapse, minutes, run, useBloom, useDevice } from '../ctx.tsx'
import { Length } from '../parts.tsx'

/** What the clock says: time so far when it counts up, time left when it counts down. */
export const reading = (s: Session, now: number) => lapse(s.open ? ranMs(s, now) : Math.ceil(leftOf(s, now) / 1000) * 1000)
export const pauseOrGo = (s: Session) => void run(s.leftMs !== null ? (readySound(), act.resumeTimer()) : act.pauseTimer())

/** The clock on the task itself, so nobody has to know about the Now page to find it. */
export function TaskClock({ t, start }: { t: Task; /** Saves what was typed first, then starts and opens Now. */ start: (fn: () => Promise<unknown>) => void }) {
  const { live, now, go, open } = useBloom(), s = live?.taskId === t.id ? live : undefined
  return (
    <section aria-label="Clock" className="card flex flex-col gap-2.5">
      {s ? <>
        <p className="flex items-baseline justify-between gap-3"><span className="text-soft">{s.leftMs !== null ? 'Paused' : s.open ? `Running since ${clock(s.startedAt)}` : `Until ${clock(s.endsAt)}`}</span><span role="timer" aria-live="off" className="font-title text-3xl tabular-nums">{reading(s, now)}</span></p>
        <div className="flex gap-2.5"><button className="btn btn-go flex-1" onClick={() => pauseOrGo(s)}>{s.leftMs !== null ? 'Carry on' : 'Pause'}</button><button className="btn btn-soft flex-1" onClick={() => { open(null); go('now') }}>Open the clock</button></div>
      </> : <>
        <div className="flex flex-col gap-2"><button className="btn btn-go" onClick={() => { readySound(); start(() => act.startClock(t.id)) }}><Icon name="clock" size={20} />Start the clock</button><button className="btn btn-soft" onClick={() => { readySound(); start(() => act.startNow(t.id)) }}>Count down {minutes(t.minutes)}</button></div>
        <p className="text-[15px] text-soft">The clock counts up for as long as it takes. You can pause it.</p>
      </>}
    </section>
  )
}

/** How long it really took: what the clock saw, or the person's own word, at any length. */
export function RealTime({ t, label }: { t: Task; label: string }) {
  const { snap } = useBloom(), real = tookMinutes(t, snap.sessions), [edit, setEdit] = useState(false)
  if (edit) return <Length title={label} from={real || t.minutes} max={TOOK_MAX} button="Save the time" save={(n) => act.setTook(t.id, n)} onClose={() => setEdit(false)} />
  return (
    <section className="card flex items-center justify-between gap-3"><p className="min-w-0"><span className="block font-title text-lg">{label}</span><span className="block text-soft">{real > 0 ? minutes(real) : 'Not written down'}</span></p>
      <button className="btn btn-soft flex-none" aria-label={`${real > 0 ? 'Change' : 'Write it down'}: ${label}`} onClick={() => setEdit(true)}>{real > 0 ? 'Change' : 'Write it down'}</button></section>
  )
}

/** On every page but Now and Today, which show the clock themselves. It sits in the page, so it never covers anything. */
export function Running() {
  const { snap, live, now, go } = useBloom(), t = snap.tasks.find((x) => x.id === live?.taskId); if (!live || !t) return null
  return (
    <section aria-label="Running clock" className="flex items-center gap-2 rounded-[20px] bg-rest py-1.5 pr-1.5 pl-4">
      <button className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => go('now')}><span className="flex-none font-title text-xl tabular-nums">{reading(live, now)}</span><span className="min-w-0 truncate">{live.leftMs !== null ? 'Paused: ' : ''}{t.title}</span></button>
      <button className="btn btn-soft flex-none" onClick={() => pauseOrGo(live)}>{live.leftMs !== null ? 'Carry on' : 'Pause'}</button>
    </section>
  )
}

/** A phone stops web apps when its screen turns off. If the person asks, the screen stays on while a clock or a break runs, so the chime can reach them. */
export function useAwake(wanted: boolean) {
  useEffect(() => {
    if (!wanted || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, gone = false
    const ask = () => { if (document.visibilityState === 'visible' && (!lock || lock.released)) navigator.wakeLock.request('screen').then((l) => { if (gone) void l.release(); else lock = l }, () => { /* low battery, or not allowed: the screen sleeps as usual */ }) }
    ask(); document.addEventListener('visibilitychange', ask)
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}) }
  }, [wanted])
}
export function KeepOn() {
  const on = !!useDevice().awake, [can, set] = useState(false); useEffect(() => set('wakeLock' in navigator), [])
  return can ? <button aria-pressed={on} className="btn-text inline-flex items-center gap-2 self-center" onClick={() => setDevice({ awake: !on })}>{on && <Icon name="check" size={18} bold />}{on ? 'The screen stays on' : 'Keep the screen on'}</button> : null
}
