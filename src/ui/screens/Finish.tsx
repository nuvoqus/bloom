'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import type { How } from '../../core/types.ts'
import { tookMinutes, worthSaying } from '../../core/honest.ts'
import { progress } from '../../steps/tiny.ts'
import { Icon, type IconName } from '../art.tsx'
import { minutes, run, useBloom } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'
import { Bar } from './Begin.tsx'
import { RealTime } from './Clock.tsx'

const ways: { how: How; name: string; icon: IconName }[] = [{ how: 'all', name: 'All of it', icon: 'check' }, { how: 'part', name: 'Part of it', icon: 'clock' }, { how: 'some', name: 'I showed up', icon: 'heart' }]
/** After a timer. The time is already saved, so everything here can be skipped. */
export function Finish() {
  const { snap, part: id, go, partOf } = useBloom(), s = snap.sessions.find((x) => x.id === id), t = s && snap.tasks.find((x) => x.id === s.taskId), [note, setNote] = useState('')
  if (!s || !t || s.outcome === 'live') return <><TopBack title="How far did you get?" to="today" label="Today" /><p className="text-center">{s && t ? 'That timer is running again.' : 'There is nothing to look back on here.'}</p><a className="btn btn-go" href={s && t ? '#now' : '#today'}>{s && t ? 'Open the timer' : 'Back to Today'}</a></>
  const a = partOf(t), p = progress(t), real = tookMinutes(t, snap.sessions), all = s.how === 'all', next = worthSaying(t.minutes, real), top = Math.max(t.minutes, real, 1)
  const left = [...(t.step ? [t.step] : []), ...(t.steps ?? [])], more = !all || snap.assessments.some((a) => a.id === t.assessmentId && a.status === 'open')
  const leave = () => { if (note.trim()) void run(act.leaveNote(t.id, note)).then((ok) => { if (ok) go('today') }); else go('today') }
  return (
    <>
      <TopBack title="How far did you get?" to="today" label="Today" />
      <p className="-mt-3 text-center break-words text-soft">{t.title}</p>
      <div role="group" aria-label="How far did you get?" className="flex flex-col gap-2.5">{ways.map((w) => { const on = s.how === w.how; return <button key={w.how} aria-pressed={on} onClick={() => run(act.howFar(s.id, w.how))} className={`flex min-h-15 items-center gap-3 rounded-[20px] border-2 px-4 text-left ${on ? 'border-accent bg-rest font-extrabold' : 'border-hair bg-card'}`}><span className="text-accent"><Icon name={w.icon} /></span><span className="flex-1">{w.name}</span>{w.how === 'part' && p.listed && <span className="text-[15px] font-normal text-soft">{p.done} of {p.of} steps</span>}</button> })}</div>
      {s.how && <p role="status" className="-my-1 text-center text-[15px] text-soft">Saved. Each of these is something you did.{s.how === 'all' && a && <> It fed {a.name} <span aria-hidden="true">{a.emoji}</span>.</>}</p>}
      {s.how === 'part' && t.step && <button className="flex min-h-12 items-center gap-3 rounded-[18px] bg-rest px-4 py-2 text-left" onClick={() => run(act.didStep(t.id, left[0]!))}><span className="size-[26px] flex-none rounded-[9px] border-2 border-line bg-card" /><span className="min-w-0 break-words">I did this step: {left[0]}</span></button>}
      {all && real > 0 && <section className="card" aria-labelledby="honest"><h2 id="honest" className="text-lg">Time, honestly</h2><p className="mt-0.5 mb-2.5">You planned {minutes(t.minutes)}. It took {minutes(real)}.</p>
        <div aria-hidden="true" className="flex flex-col gap-1.5 text-[15px]"><div className="flex items-center gap-2.5"><span className="w-16 flex-none">Planned</span><Bar part={t.minutes / top} color="var(--line)" /></div><div className="flex items-center gap-2.5"><span className="w-16 flex-none">Really</span><Bar part={real / top} /></div></div>
        {next && <button aria-pressed={t.usual === next} className={`btn mt-3 w-full ${t.usual === next ? 'btn-on' : 'btn-soft'}`} onClick={() => run(act.setUsual(t.id, t.usual === next ? null : next))}>{t.usual === next ? `Next time I’ll suggest ${minutes(next)}` : `Suggest ${minutes(next)} next time`}</button>}</section>}
      <RealTime t={t} label={all ? 'How long did it really take?' : 'Time so far'} />
      {more && <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Leave a note for next time</span><textarea className="field" rows={2} maxLength={500} placeholder="Start with the second heading" value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      <button className="btn btn-go min-h-14" onClick={leave}>{note.trim() ? 'Save and go back to Today' : 'Back to Today'}</button>
    </>
  )
}
