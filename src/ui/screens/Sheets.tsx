'use client'
import { PartChoice } from './Part.tsx'
import { Certify } from './Learn.tsx'
import { looksLikeOne } from '../../core/learn.ts'
import { isPlan } from '../../core/plans.ts'
import { PlanSheet } from './Plans.tsx'
import { useEffect, useRef, useState } from 'react'
import type { Task, TaskKind } from '../../core/types.ts'
import * as act from '../../core/actions.ts'
import { asleep, NOTE_MAX, suggest, TIMER_MAX } from '../../core/day.ts'
import { dayWords, fromYmd, ymd } from '../../core/dates.ts'
import { circles } from '../../core/items.ts'
import { canGoUnder, canHold } from '../../core/under.ts'
import { manualId } from '../../core/joys.ts'
import { MODULES } from '../../core/modules.ts'
import { MEDICAL, smaller, tinyStep } from '../../steps/tiny.ts'
import { needsSupport, support } from '../../safety/index.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Choice, DayBack, Dialog, Fold, Length } from '../parts.tsx'
import { Icon, type IconName } from '../art.tsx'
import { Sticker } from '../stickers.tsx'
import { readySound } from '../chime.ts'
import { AskHelp } from './Reset.tsx'
import { shareWords } from '../files.ts'
import { Subtasks } from './Steps.tsx'
import { RealTime, TaskClock } from './Clock.tsx'
import { realMinutes } from '../../core/honest.ts'
import { nameOf } from './Space.tsx'
import { PageTile } from './Life.tsx'

export function PickSheet({ to }: { to: 'today' | 'now' | 'step' }) {
  const { snap, today, now, list: l, open, go } = useBloom(), [all, setAll] = useState(false)
  const mine = to !== 'today' ? l.all.map((task) => ({ task, reason: 'On today’s list' })) : []
  const list = [...mine, ...suggest(snap.tasks, today, now).filter((x) => !l.all.includes(x.task))], shown = all ? list : list.slice(0, 5)
  const pick = (id: string) => { if (to === 'step') { open(null); go('step', id); return } if (to === 'now') readySound(); void run(to === 'today' ? act.addToday(id) : act.startNow(id)).then((ok) => { if (!ok) return; open(null); if (to === 'now') go('now') }) }
  return (
    <Dialog title={{ today: 'Add to today', now: 'What are you doing?', step: 'Begin which one?' }[to]} onClose={() => open(null)}>
      {to === 'now' && <p className="-mt-2 text-soft">Picking one starts its timer.</p>}
      <Capture label="Something new" placeholder="Something new" button={{ today: 'Add', now: 'Start', step: 'Begin' }[to]} onSaved={pick} />
      {shown.length > 0 && <ul className="card divide-y divide-hair py-1">{shown.map(({ task, reason }) => <li key={task.id}><button className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => pick(task.id)}><span className="min-w-0"><span className="block font-extrabold break-words">{task.title}</span><span className="block text-[15px] text-soft">{reason}</span></span><span className="flex-none text-[15px] text-soft">{minutes(task.minutes)}</span></button></li>)}</ul>}
      {!all && list.length > shown.length && <button className="btn-text self-start" onClick={() => setAll(true)}>Show everything</button>}
    </Dialog>
  )
}

/** A task, or only a thought: each has its own sheet. */
export function TaskSheet({ id }: { id: string }) {
  const { snap, live } = useBloom(), idea = snap.thoughts?.find((x) => x.id === id), t = snap.tasks.find((x) => x.id === id)
  if (t && isPlan(t) && live?.taskId !== id) return <PlanSheet key="plan" t={t} />
  return idea ? <ThoughtSheet key="thought" t={idea} /> : <OneTask key="task" id={id} />
}
function OneTask({ id }: { id: string }) {
  const { snap, list, live, open, go } = useBloom(), t = snap.tasks.find((x) => x.id === id)
  const [title, setTitle] = useState(t?.title ?? ''), [note, setNote] = useState(t?.note ?? ''), [other, setOther] = useState(false), [before, setBefore] = useState(false)
  // Closing the app, not the sheet, used to lose what was typed.
  const leave = useRef<() => unknown>(() => {}); useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') leave.current() }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide) }, [])
  if (!t) return null
  const save = () => { const p: act.TaskEdit = {}; if (title.trim() && title !== t.title) p.title = title; if (note !== t.note) p.note = note; return Object.keys(p).length ? run(act.editTask(id, p)) : Promise.resolve(true) }
  leave.current = () => { if (!needsSupport(title) && !needsSupport(note)) void save() }
  const then = (fn: () => Promise<unknown>) => async () => { if (await save() && await run(fn())) open(null) }
  const sizes = [5, 15, 30, 60, 120]; if (!sizes.includes(t.minutes)) sizes.push(t.minutes)
  return (
    <Dialog title={{ done: 'Finished', dropped: 'Archived', open: 'This task' }[t.status]} onClose={() => void save().then(() => open(null))}>
      {t.assessmentId && snap.assessments.some((a) => a.id === t.assessmentId) && <button className="btn-text -mt-3 -ml-2.5 self-start text-left" onClick={() => void save().then(() => open({ kind: 'assessment', id: t.assessmentId }))}>A step of {snap.assessments.find((a) => a.id === t.assessmentId)!.title}</button>}
      {t.itemId && snap.items.some((i) => i.id === t.itemId) && <button className="btn-text -mt-3 -ml-2.5 self-start text-left" onClick={() => void save().then(() => open({ kind: 'item', id: t.itemId! }))}>Part of {nameOf(snap.items.find((i) => i.id === t.itemId)!)}</button>}
      {t.leftOff && <p className="rounded-2xl bg-rest px-3 py-2 break-words"><span className="block text-[15px] text-soft">Where you left off</span>{t.leftOff}</p>}
      {t.withWho && <div className="flex items-center justify-between gap-2 rounded-2xl bg-rest py-1 pr-1 pl-3"><p className="min-w-0 break-words">With {t.withWho}</p><button className="btn-text flex-none" onClick={() => run(act.takeOver(id))}>I’ll do it myself</button></div>}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">What is it?</span><input className="field" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
      <PartChoice t={t} />
      <Subtasks t={t} finish={then(() => act.complete(id))} bring={canHold(t) ? () => void save().then((ok) => { if (ok) open({ kind: 'bring', id }) }) : undefined} />
      {t.status === 'open' && <TaskClock t={t} start={(fn) => void then(fn)().then(() => go('now'))} />}
      {t.status === 'done' ? <RealTime t={t} label="How long did it really take?" /> : (t.took || realMinutes(snap.sessions, id) > 0) && live?.taskId !== id && <RealTime t={t} label="Time so far" />}
      <div className="flex flex-wrap gap-2.5">
        {t.status === 'open' ? <>
          {list.all.includes(t) ? <button className="btn btn-soft" onClick={then(() => act.letWait(id))}>Not today</button> : <button className="btn btn-soft" onClick={then(() => act.addToday(id))}>Do it today</button>}
          <button className="btn btn-soft" onClick={then(() => act.complete(id))}>Done</button><button className="btn btn-soft" aria-expanded={before} onClick={() => setBefore(!before)}>Done earlier</button></> : <button className="btn btn-soft" onClick={then(() => (t.status === 'dropped' ? act.unarchive(id) : act.reopen(id)))}>{t.status === 'dropped' ? 'Bring it back' : 'Open it again'}</button>}
        {t.status === 'open' && !t.assessmentId && <button className="btn btn-soft" onClick={then(() => act.archive(id))}>Archive</button>}
        {snap.tasks.some((x) => canHold(x) && canGoUnder(t, x, live?.taskId ?? null)) && <button className="btn btn-soft" onClick={() => void save().then((ok) => { if (ok) open({ kind: 'under', id }) })}>Put under another task</button>}
        {(looksLikeOne(t) || (t.areaId === 'study' && t.status === 'open' && !t.assessmentId && !t.repeat)) && <Certify t={t} soft first={save} />}
        {t.status === 'open' && !t.assessmentId && !t.repeat && <button className="btn btn-soft" onClick={() => void save().then((ok) => { if (ok) void run(act.setPlan(id, true, t.due)) })}>It’s a plan, not a task</button>}
        {t.status === 'open' && !t.assessmentId && <button className="btn btn-soft" onClick={then(() => act.toThought(id))}>It’s only a thought</button>}
        <button className="btn btn-soft" onClick={() => void run(act.remove(id)).then((ok) => { if (ok) open(null) })}>Delete</button>
      </div>
      {t.status === 'open' && before && <DayBack label="When did you do it?" from={1} value={null} onPick={(d) => void then(() => act.doneOn(id, d))()} />}
      {t.status === 'done' && <DayBack label="When did you do it?" value={t.completedAt ? ymd(t.completedAt) : null} onPick={(d) => run(act.doneOn(id, d))} />}
      {t.status === 'done' ? null : other ? <Length title="About how long?" from={t.minutes} max={TIMER_MAX} save={(n) => act.editTask(id, { minutes: n })} onClose={() => setOther(false)} />
        : <Choice label="About how long?" value={t.minutes} options={[...sizes.sort((a, b) => a - b).map((v) => ({ value: v, label: minutes(v) })), { value: 0, label: 'Other' }]} onPick={(v) => (v ? run(act.editTask(id, { minutes: v })) : setOther(true))} />}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Must it be done by a day?</span><input type="date" className="field" value={t.due ?? ''} onChange={(e) => run(act.editTask(id, { due: e.target.value || null }))} /></label>
      {t.assessmentId ? <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Hoping to do it on</span><input type="date" className="field" value={t.aim ?? ''} onChange={(e) => run(act.editTask(id, { aim: e.target.value || null }))} /></label> : null}
      <TaskMore t={t} />
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Notes</span><textarea className="field" rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} /></label>
      {t.status === 'open' && !t.withWho && <Fold title="Ask for help"><AskHelp t={t} hand={(who) => void then(() => act.handTo(id, who))()} /></Fold>}
    </Dialog>
  )
}

const dayName = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const REPEATS = [['', 'No'], ['day', 'Every day'], ['week', 'Every week'], ['fortnight', 'Every two weeks'], ['month', 'Every month'], ['quarter', 'Every three months'], ['year', 'Every year']] as const
/** Repeats, waiting and what matters: there when wanted, folded away until then. */
function TaskMore({ t }: { t: Task }) {
  const { snap, shape, today, open } = useBloom(), others = snap.tasks.filter((x) => x.id !== t.id && x.status === 'open' && !circles(snap.tasks, t.id, x.id)).sort((a, b) => a.title.localeCompare(b.title)), wait = snap.tasks.find((x) => x.id === t.after && x.status === 'open'), edit = (p: act.TaskEdit) => run(act.editTask(t.id, p))
  const said = [t.repeat && REPEATS.find((r) => r[0] === t.repeat)![1].toLowerCase(), asleep(t, today) && `resting until ${dayName(t.wakes!)}`, wait && `after ${wait.title}`, t.star && 'matters more'].filter(Boolean).join(', ')
  if (t.status !== 'open') return null
  return (
    <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center text-left">{said ? `Repeat and wait: ${said}` : 'Repeat, wait, or mark it'}</summary>
      <div className="mt-1 flex flex-col gap-4">
        {!t.assessmentId && <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Which page is it on?</span><select className="field" value={t.areaId ?? ''} onChange={(e) => edit({ areaId: e.target.value || null })}><option value="">Inbox</option>{[...shape.pages, ...shape.waiting].map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Does it repeat?</span><select className="field" value={t.repeat ?? ''} onChange={(e) => edit({ repeat: (e.target.value || null) as Task['repeat'] })}>{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {t.repeat && <p className="-mt-2 text-[15px] text-soft">When you finish it, the next one is made for you. <button className="min-h-11 font-extrabold text-ink underline underline-offset-4" onClick={() => run(act.skipOnce(t.id)).then(() => open(null))}>Skip this time</button></p>}
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Let it rest until</span><input type="date" className="field" min={today} max={t.due ?? undefined} value={t.wakes ?? ''} onChange={(e) => edit({ wakes: e.target.value || null })} /></label>
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Does it wait for something else?</span><select className="field" value={wait?.id ?? ''} onChange={(e) => edit({ after: e.target.value || null })}><option value="">No</option>{others.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-6 w-6 flex-none accent-[var(--accent)]" checked={t.star} onChange={(e) => edit({ star: e.target.checked })} />This one matters more to me</label>
      </div>
    </details>
  )
}

type Why = 'many' | 'tired' | 'beside' | 'afraid' | 'dull' | 'foggy' | 'heavy'
const titles: Record<Why, string> = { many: 'I’ll pick one for you', tired: 'Then we go gently', beside: 'Work beside someone', afraid: 'Make a bad first version', dull: 'Add something nice to it', foggy: 'Find the next three steps', heavy: 'Tell it a lighter way' }
const spice = ['Put on one song and stop when it ends.', 'Take it to a different room or chair.', 'Get a drink you like, then begin.', 'Race it: how much fits in five minutes?', 'Sit near someone, or call a friend while you do it.']
const lighter: [string, string][] = [['I have to do all of this.', 'I’m only opening it.'], ['I should have done this already.', 'Now is a fine time to begin.'], ['It has to be good.', 'It only has to exist.'], ['I always get stuck here.', 'I’m here again, and I know the way in.']]
function Way({ icon, name, about, onClick }: { icon: IconName; name: string; about: string; onClick: () => void }) {
  return <li><button className="flex min-h-15 w-full items-center gap-3 py-2 text-left" onClick={onClick}><span className="text-accent"><Icon name={icon} size={24} /></span><span className="min-w-0 flex-1"><span className="block font-extrabold">{name}</span><span className="block text-[15px] text-soft">{about}</span></span><Icon name="next" size={20} /></button></li>
}
/** For something foggy: the next three steps, in rough words. The first one becomes the tiny step. */
function Three({ t, onDone }: { t: Task; onDone: () => void }) {
  const had = [t.step ?? '', ...(t.steps ?? [])], [l, set] = useState([had[0] ?? '', had[1] ?? '', had[2] ?? '']), ok = l.some((x) => x.trim())
  const save = () => { const [step, ...steps] = [...l, ...had.slice(3)].map((x) => x.trim()).filter(Boolean); if (step) void run(act.editTask(t.id, { step, steps })).then((ok) => { if (ok) onDone() }) }
  return <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save() }}><p className="font-title text-[22px] break-words">{t.title}</p><p>What would you do first? Rough words are fine, and one is enough.</p>{['First', 'Then', 'After that'].map((w, i) => <label key={w} className="flex items-center gap-3"><span className="w-20 flex-none">{w}</span><input className="field" maxLength={200} value={l[i]} onChange={(e) => set(l.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}<button className="btn btn-go" disabled={!ok}>Start with the first</button></form>
}
/** Always ends in one small thing to do. Nothing chosen here is stored. */
export function StuckSheet() {
  const { snap, today, now, list, nowTask, open, go } = useBloom(), [why, setWhy] = useState<Why | null>(null), [n, setN] = useState(0), [said, say] = useState('')
  const pool: Task[] = [...list.all, ...suggest(snap.tasks, today, now).map((x) => x.task).filter((x) => !list.all.includes(x))]
  const t = why === 'many' ? pool[n % Math.max(1, pool.length)] : nowTask ?? pool[0], tiny = t && tinyStep(t)
  const mine = snap.items.find((i) => i.id === manualId('start'))?.body
  const leave = (then: () => void) => { open(null); then() }
  const begin = () => { if (t) leave(() => go('step', t.id)) }
  /** One size smaller than what Today shows, straight to the step itself. */
  const shrinkIt = () => { if (!t) { open({ kind: 'capture' }); return } const s = smaller(t, tiny!.step); void run(s ? act.editTask(t.id, { step: s }) : Promise.resolve()).then(begin) }
  const card = t && <div className="card"><p className="font-title text-[22px] break-words">{t.title}</p>{tiny!.step ? <p className="mt-1 break-words">First tiny step: {tiny!.step}</p> : <p className="mt-1">{tiny!.why === 'medical' ? MEDICAL : 'What is the very first thing your hands would do? Do only that.'}</p>}</div>
  const ask = `Hi! Would you keep me company for 25 minutes while I do something I’m putting off? A call or just messages is fine. You can do your own thing.`
  const back = <button className="btn-text -ml-2.5 self-start" onClick={() => { setWhy(null); setN(0); say('') }}>It’s something else</button>
  const share = async () => say(await shareWords(ask))
  return (
    <Dialog title={why ? titles[why] : 'What would help?'} onClose={() => open(null)}>
      {!why ? <>
        {mine && <div className="rounded-[20px] bg-lav px-4 py-3"><p className="text-[15px]">You told yourself this helps</p><p className="break-words whitespace-pre-wrap">{mine}</p></div>}
        <ul className="card divide-y divide-hair py-0">
          <Way icon="scissors" name="Make it smaller" about="One step you can do in a minute" onClick={shrinkIt} />
          <Way icon="star" name="Pick one for me" about="Bloom chooses, you can swap" onClick={() => setWhy('many')} />
          <Way icon="wind" name="My head is full" about="Put it all down first" onClick={() => open({ kind: 'capture' })} />
          <Way icon="leaf" name="I need a rest" about="Less today, no guilt" onClick={() => setWhy('tired')} />
          <Way icon="people" name="Work beside someone" about="Ask a friend, with a message ready" onClick={() => setWhy('beside')} />
        </ul>
        <button className="flex min-h-16 w-full items-center gap-3 rounded-[20px] bg-main px-4 py-2 text-left text-on-main" onClick={() => leave(() => go('reset'))}><Icon name="moon" size={24} /><span className="flex-1"><span className="block font-extrabold">Start fresh</span><span className="block text-[15px]">Bloom Reset</span></span><Icon name="next" size={20} /></button>
        <div className="-my-1 flex flex-wrap justify-center gap-x-2"><button className="btn-text" onClick={() => setWhy('foggy')}>It’s not clear</button><button className="btn-text" onClick={() => setWhy('heavy')}>It feels heavy</button><button className="btn-text" onClick={() => setWhy('dull')}>It’s boring</button><button className="btn-text" onClick={() => setWhy('afraid')}>I’m afraid of getting it wrong</button></div>
        <button className="btn-text self-center" onClick={() => void run(act.setSurvival(true)).then(() => leave(() => go('today')))}>Survival mode: only the essentials</button>
      </> : why === 'tired' ? <><p>You can do less today. That’s allowed.</p><div className="flex flex-col gap-2.5"><button className="btn btn-go" onClick={() => void run(act.setRoom(1)).then(() => leave(() => go('today')))}>Make room for just one thing</button><button className="btn btn-soft" onClick={() => void run(act.setSurvival(true)).then(() => leave(() => go('today')))}>Only the essentials today</button></div><p className="text-soft">Or close this and lie down for a bit. Your list will be the same when you’re back.</p>{back}</>
        : why === 'beside' ? <><p>Having someone near can make starting easier for some people. They don’t need to help, only be there.</p><p className="card select-text">{ask}</p><button className="btn btn-go" onClick={() => void share()}>Send this to someone</button><p role="status">{said}</p>{back}</>
        : !t ? <><p>Nothing is saved yet. What is taking up space in your head?</p><Capture label="What’s on your mind?" placeholder="What’s on your mind?" button="Save" />{back}</>
        : <>
          {why === 'afraid' && <p>Nobody sees it but you. One messy step, and you can throw it away afterwards.</p>}
          {why === 'dull' && <p className="font-extrabold">{spice[n % spice.length]}</p>}
          {why === 'heavy' && <div className="card text-center" aria-live="polite"><p className="text-soft line-through">{lighter[n % lighter.length]![0]}</p><p key={n} className="pop-in mt-1 font-title text-[22px]">{lighter[n % lighter.length]![1]}</p></div>}
          {why === 'foggy' ? <Three key={t.id} t={t} onDone={begin} /> : card}
          <div className="flex flex-wrap gap-2.5">{why !== 'foggy' && <button className="btn btn-go" onClick={begin}>Begin this one</button>}{why === 'heavy' && <button className="btn btn-soft" onClick={() => setN(n + 1)}>Another way</button>}
            {why === 'many' && pool.length > 1 && <button className="btn btn-soft" onClick={() => setN(n + 1)}>Not that one</button>}
            {why === 'dull' && <button className="btn btn-soft" onClick={() => setN(n + 1)}>Another idea</button>}
          </div>{back}
        </>}
    </Dialog>
  )
}

const kinds: { id: TaskKind; label: string }[] = [{ id: 'task', label: 'Task' }, { id: 'thought', label: 'Thought' }, { id: 'idea', label: 'Idea' }, { id: 'worry', label: 'Worry' }, { id: 'note', label: 'Note' }]
/** Something that was only on the mind. Words and nothing else, until the person says it is a task. */
function ThoughtSheet({ t }: { t: Task }) {
  const { open } = useBloom(), [title, setTitle] = useState(t.title), [note, setNote] = useState(t.note)
  const leave = useRef<() => unknown>(() => {}); useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') leave.current() }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide) }, [])
  const save = () => { const p: act.TaskEdit = {}; if (title.trim() && title !== t.title) p.title = title; if (note !== t.note) p.note = note; return Object.keys(p).length ? run(act.editTask(t.id, p)) : Promise.resolve(true) }, kind = t.kind ?? 'thought'
  leave.current = () => { if (!needsSupport(title) && !needsSupport(note)) void save() }
  const then = (fn: () => Promise<unknown>, shut = true) => () => void save().then(async (ok) => { if (ok && await run(fn()) && shut) open(null) })
  return (
    <Dialog title="On your mind" onClose={() => void save().then(() => open(null))}>
      <label className="flex flex-col gap-1.5"><span className="sr-only">What’s on your mind?</span><textarea className="field text-lg [field-sizing:content]" rows={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} /></label>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">More about it</span><textarea className="field [field-sizing:content]" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div role="group" aria-label="What is it?" className="flex flex-wrap gap-2">{kinds.filter((k) => k.id !== 'task').map((k) => <button key={k.id} type="button" aria-pressed={kind === k.id} className={`btn min-h-11 px-3.5 ${kind === k.id ? 'btn-on' : 'border border-hair bg-card'}`} onClick={then(() => act.editTask(t.id, { kind: k.id }), false)}>{k.label}</button>)}</div>
      <p className="text-[15px] text-soft">It can stay just this. Nothing to do, nothing to finish.</p>
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={then(() => act.ideaTo(t.id, 'task'), false)}>Make it a task</button>{t.status === 'dropped' ? <button className="btn btn-soft" onClick={then(() => act.unarchive(t.id))}>Bring it back</button> : <button className="btn btn-soft" onClick={then(() => act.archive(t.id))}>Let it go</button>}<button className="btn btn-soft" onClick={() => void run(act.remove(t.id)).then((ok) => { if (ok) open(null) })}>Delete</button></div>
    </Dialog>
  )
}
/** One box from anywhere. Nothing to choose before saving. */
export function CaptureSheet() {
  const { open, today } = useBloom(), [kind, setKind] = useState<TaskKind | 'plan' | null>(null), [did, setDid] = useState<string | null>(null)
  return (
    <Dialog title="What’s on your mind?" onClose={() => open(null)}>
      <Capture big label="What’s on your mind?" placeholder="A task, a worry, an idea, anything" button={did ? 'Log it as done' : 'Save'} more={did ? { doneOn: did } : kind === 'plan' ? { plan: true } : { kind, ...(kind && kind !== 'task' && { sorted: true }) }} onSaved={(id) => open(kind === 'plan' && !did ? { kind: 'task', id } : null)} />
      <p className="-mt-1 text-center text-[15px] text-soft">{did ? `It counts as done ${dayWords(did, today)}.` : kind === 'plan' ? 'Next you can give it a day, or leave it for someday.' : kind && kind !== 'task' ? 'It goes in your brain dump. Nothing to do about it.' : 'That’s all it needs. It lands in your Inbox.'}</p>
      <button type="button" aria-pressed={did !== null} className={`btn self-center ${did ? 'btn-on' : 'btn-soft'}`} onClick={() => setDid(did ? null : today)}>I already did this</button>
      {did && <DayBack label="When did you do it?" value={did} onPick={setDid} />}
      <div hidden={did !== null} className="border-t border-hair pt-3"><p id="kind" className="mb-2 text-[15px] text-soft">Or say what it is first, if you already know</p><div role="group" aria-labelledby="kind" className="flex flex-wrap gap-2">{[kinds[0]!, { id: 'plan' as const, label: 'Plan' }, ...kinds.slice(1)].map((k) => <button key={k.id} type="button" aria-pressed={kind === k.id} className={`btn min-h-11 px-3.5 ${kind === k.id ? 'btn-on' : 'border border-hair bg-card'}`} onClick={() => setKind(kind === k.id ? null : k.id)}>{k.label}</button>)}</div></div>
    </Dialog>
  )
}

export function SupportSheet({ onClose, onOther, own }: { onClose: () => void; onOther: () => void; own: boolean }) {
  return (
    <Dialog title={support.title} onClose={onClose}>
      {support.body.map((p) => <p key={p}>{p}</p>)}
      <a className="btn btn-main" href={support.link.url} target="_blank" rel="noreferrer">{support.link.label}</a><p className="text-soft">{support.privacy}</p><button className="btn btn-soft" onClick={onOther}>{own ? support.keep : support.notCrisis}</button>
    </Dialog>
  )
}

/** Few enough to choose from on a first day. The rest wait in Settings. */
const FIRST = ['study', 'work', 'money', 'body', 'meals', 'people', 'goals', 'create']
export function Welcome() {
  const [busy, setBusy] = useState(false), done = (id: string | null) => { setBusy(true); void run(act.finishWelcome(id)).then(() => setBusy(false)) }
  useEffect(() => { void navigator.storage?.persist?.() }, [])
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 pt-8 pb-10" inert={busy}>
      <Sticker name="flower" size={130} tilt={-4} className="self-center" /><h1 className="text-center text-[34px]">Hello. I’m Bloom.</h1><p className="text-center text-soft">Grow at your own pace.</p>
      <p className="text-center">A small planner for your whole life. It starts with two spaces, Home and Me, and grows when you need more.</p>
      <h2 className="text-xl">What else is on your mind these days?</h2>
      <div className="grid grid-cols-2 gap-2.5">{MODULES.filter((m) => FIRST.includes(m.id)).map((m) => <PageTile key={m.id} m={m} onClick={() => done(m.id)} />)}</div>
      <button className="btn btn-soft" onClick={() => done(null)}>Not sure yet</button><p className="text-center text-[15px] text-soft">You can add or hide spaces later. What you write stays on this device.</p>
    </main>
  )
}
