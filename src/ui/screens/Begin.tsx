'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { MEDICAL, smaller, tinyStep } from '../../steps/tiny.ts'
import { CloudBunny, Icon, Windowsill } from '../art.tsx'
import { readySound } from '../chime.ts'
import { run, useBloom } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'
import { useSwipe } from '../swipe.ts'

/** The task in the address. Gone or finished tasks send the person back to Today instead of showing an empty screen. */
const useTask = () => { const { snap, part } = useBloom(); return snap.tasks.find((t) => t.id === part && t.status === 'open') }
const Gone = () => <><TopBack title="One tiny step" to="today" label="Today" /><p className="text-center">That task is finished or gone.</p><a className="btn btn-go" href="#today">Back to Today</a></>

/** One tiny step and nothing else. There is no clock here: starting is its own thing, apart from working for a while. */
export function Step() {
  const { list, open, go } = useBloom(), t = useTask(), [said, say] = useState(''), [own, setOwn] = useState(''), busy = useRef(false)
  const tiny = t ? tinyStep(t) : null, step = tiny?.step ?? null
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
          <p className="text-[15px] break-words text-soft">{t.title}</p>
          {step ? <h2 className="mt-1.5 text-[26px] break-words">{step}</h2> : <h2 className="mt-1.5 text-[22px]">{tiny!.why === 'medical' ? 'This one is yours to decide' : t.did?.length ? 'What’s the next tiny step?' : 'What would your hands do first?'}</h2>}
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
  const { go } = useBloom(), t = useTask(), [own, setOwn] = useState('')
  if (!t) return <Gone />
  const n = t.did?.length ?? 0
  return (
    <>
      <div className="text-center"><CloudBunny className="h-[clamp(96px,20dvh,150px)]" /><h1 className="mt-1 text-[25px]">{n > 1 ? 'Another step. That counts.' : 'You began. That counts.'}</h1><p className="break-words text-soft">{n === 1 ? 'One tiny step done' : `${n} tiny steps done`} on {t.title}</p></div>
      <h2 className="text-lg">What feels right now?</h2>
      <button className="btn btn-go min-h-[56px]" onClick={() => { readySound(); void run(act.startNow(t.id)).then((ok) => { if (ok) go('now') }) }}><Icon name="clock" size={20} />Work on it with a timer</button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void run(act.editTask(t.id, { step: own })).then((ok) => { if (ok) go('step', t.id) }) }}><input className="field" aria-label="Next tiny step" placeholder="Or name the next tiny step" maxLength={200} value={own} onChange={(e) => setOwn(e.target.value)} /><button className="btn btn-soft flex-none">Next</button></form>
      <button className="btn btn-soft" onClick={() => void run(act.complete(t.id)).then((ok) => { if (ok) go('today') })}><Icon name="check" size={20} />The whole thing is done</button>
      <button className="btn btn-soft" onClick={() => void run(act.letWait(t.id)).then((ok) => { if (ok) go('today') })}><Icon name="next" size={20} />Do something else</button>
      <a className="btn-text flex items-center justify-center self-center" href="#today">That’s enough for now</a>
    </>
  )
}
