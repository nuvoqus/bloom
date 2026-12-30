'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { daysBetween, fromYmd, addDays } from '../../core/dates.ts'
import { dueText } from '../../core/day.ts'
import { findRequirements, lastNote, marks, nextStep, openWork, slipped, spareDays, spread, STARTERS, stepsFor, weekAhead } from '../../core/study.ts'
import type { Assessment, AssessmentKind, BlockVariant, Course, Task } from '../../core/types.ts'
import { clock, minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Choice, Dialog } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'
import { TaskRow } from './Vault.tsx'

export const shortDay = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
export const kinds: { value: AssessmentKind; label: string }[] = [{ value: 'coursework', label: 'Coursework' }, { value: 'exam', label: 'Exam' }, { value: 'project', label: 'Project' }]
const Summary = ({ children }: { children: React.ReactNode }) => <summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">{children}</summary>
const courseOf = (list: Course[], id: string | null) => list.find((c) => c.id === id)?.name
const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v))

/** Opens the timer on a step, with the last note on screen. */
function useStart() {
  const { snap, open, go } = useBloom()
  return (t: Task) => run(act.startTimer(t.id, snap.prefs.timerMin)).then((ok) => { if (ok) { open(null); go('now') } })
}

/** Finished steps out of all steps. Shown only as what is done. */
function Progress({ a }: { a: Assessment }) {
  const { snap } = useBloom(), steps = stepsFor(snap.tasks, a.id), done = steps.filter((t) => t.status === 'done').length
  if (!steps.length) return null
  return <div className="mt-2 flex items-center gap-2.5"><div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-[#ee9db7]" style={{ width: `${(done / steps.length) * 100}%` }} /></div><span className="text-[15px] text-soft">{done} of {steps.length} steps</span></div>
}

function WorkCard({ a, big }: { a: Assessment; big?: boolean }) {
  const { snap, today, open } = useBloom(), start = useStart(), step = nextStep(snap.tasks, a.id), note = lastNote(snap.tasks, a.id), course = courseOf(snap.courses, a.courseId)
  return (
    <li className="card">
      <button className="min-h-11 w-full rounded-xl text-left" onClick={() => open({ kind: 'assessment', id: a.id })}><span className={`block break-words ${big ? 'font-title text-[22px] leading-tight' : 'font-extrabold'}`}>{a.title}</span><span className="block text-[15px] text-soft">{[course, a.due ? dueText(a.due, today) : 'No date yet'].filter(Boolean).join(' · ')}</span></button>
      {!big && <Progress a={a} />}
      {note && <p className="mt-2 rounded-2xl bg-rest px-3 py-2 break-words"><span className="block text-[15px] text-soft">Where you left off</span>{note.leftOff}</p>}
      <div className="mt-2.5 flex items-center justify-between gap-3">
        {step ? <><span className="min-w-0 break-words"><span className="block text-[15px] text-soft">Next, about {minutes(step.minutes)}</span>{step.step ?? step.title}</span><button className="btn btn-main flex-none" aria-label={`Start ${step.title}`} onClick={() => void start(step)}>Start</button></>
          : <button className="btn btn-soft" onClick={() => open({ kind: 'assessment', id: a.id })}>{stepsFor(snap.tasks, a.id).length ? 'All steps done. Hand it in?' : 'Break it into steps'}</button>}
      </div>
    </li>
  )
}

/** Bars from today to each deadline, on one shared scale. */
function Timeline({ list }: { list: Assessment[] }) {
  const { snap, today, open } = useBloom(), dated = list.filter((a) => a.due), left = (a: Assessment) => Math.max(0, daysBetween(today, a.due!)), most = Math.max(7, ...dated.map(left)), week = weekAhead(snap, today)
  return (
    <div className="card mt-2">
      <p className="text-soft">Next seven days: {week.minutes ? `${minutes(week.minutes)} of steps` : 'no steps planned'}, {week.deadlines === 0 ? 'no deadlines' : week.deadlines === 1 ? '1 deadline' : `${week.deadlines} deadlines`}.</p>
      <ul className="mt-2 flex flex-col gap-1">{list.map((a) => <li key={a.id}><button className="min-h-11 w-full rounded-xl py-1.5 text-left" onClick={() => open({ kind: 'assessment', id: a.id })}>
        <span className="flex justify-between gap-3"><span className="min-w-0 font-extrabold break-words">{a.title}</span><span className="flex-none text-[15px] text-soft">{!a.due ? 'No date yet' : a.due < today ? dueText(a.due, today) : left(a) === 0 ? 'Today' : left(a) === 1 ? '1 day' : `${left(a)} days`}</span></span>
        {a.due && <span aria-hidden="true" className="mt-1.5 block h-3.5 rounded-full bg-rest"><span className="block h-full min-w-3.5 rounded-full bg-[#a3c0ea]" style={{ width: `${(left(a) / most) * 100}%` }} /></span>}
      </button></li>)}</ul>
    </div>
  )
}

/** For coming back after a gap: nearest first, with one tap to spread the rest again. */
function Recover({ list }: { list: Assessment[] }) {
  const { snap, today, open } = useBloom()
  return (
    <>
      <p className="mt-1 text-soft">You are here now, and that is the hard part. Nearest deadline first.</p>
      <ul className="mt-2 flex flex-col gap-2.5">{list.map((a) => { const gone = a.due !== null && a.due < today, steps = stepsFor(snap.tasks, a.id).filter((t) => t.status === 'open').length; return (
        <li key={a.id} className="card"><p className="font-extrabold break-words">{a.title}</p><p className="text-[15px] text-soft">{a.due ? dueText(a.due, today) : 'No date yet'}{steps ? `, ${steps} ${steps === 1 ? 'step' : 'steps'} left` : ''}</p>
          <div className="mt-2 flex flex-wrap gap-2">{!gone && a.due && slipped(snap.tasks, a.id, today) && <button className="btn btn-main" onClick={() => run(act.replan(a.id))}>Spread the rest from today</button>}<button className="btn btn-soft" onClick={() => open({ kind: 'assessment', id: a.id })}>{gone ? 'See what is possible' : 'Open'}</button></div></li>) })}</ul>
    </>
  )
}

export function StudyBlock({ variant }: { variant: BlockVariant }) {
  const { snap, open } = useBloom(), list = openWork(snap)
  if (!list.length) return <section aria-label="Study"><h2 className="text-xl">Study</h2><div className="card mt-2"><p>No assignments yet. Add one, and Bloom helps you break it into steps.</p><button className="btn btn-main mt-3" onClick={() => open({ kind: 'assessment', id: null })}>Add an assignment</button></div></section>
  const one = variant === 'single'
  return (
    <section aria-label="Study">
      <div className="flex items-center justify-between gap-2"><h2 className="text-xl">{one ? 'Just this next' : variant === 'recover' ? 'Catching up' : 'Study'}</h2>
        {variant !== 'recover' && <label className="flex items-center gap-1.5 text-[15px] text-soft">Show<select aria-label="Show study as" className="min-h-11 rounded-xl bg-transparent font-extrabold text-ink" value={snap.prefs.studyView} onChange={(e) => run(act.setStudyView(e.target.value as typeof snap.prefs.studyView))}><option value="auto">as it fits</option><option value="cards">as cards</option><option value="single">one step</option><option value="timeline">a timeline</option></select></label>}</div>
      {variant === 'timeline' ? <Timeline list={list} /> : variant === 'recover' ? <Recover list={list} /> : <ul className="mt-2 flex flex-col gap-2.5">{(one ? list.slice(0, 1) : list).map((a) => <WorkCard key={a.id} a={a} big={one} />)}</ul>}
      {one && list.length > 1 && <details><Summary>{list.length - 1} more</Summary><ul className="mt-1 flex flex-col gap-2.5">{list.slice(1).map((a) => <WorkCard key={a.id} a={a} />)}</ul></details>}
    </section>
  )
}

/** The top of the Study page: assignments, modules and what is finished. */
export function StudySpace() {
  const { snap, today, open } = useBloom(), list = openWork(snap), past = snap.assessments.filter((a) => a.status !== 'open').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  const now = snap.courses.filter((c) => !c.finished).sort((a, b) => a.term.localeCompare(b.term) || a.name.localeCompare(b.name)), old = snap.courses.filter((c) => c.finished)
  const row = (c: Course) => { const n = list.filter((a) => a.courseId === c.id).length; return <li key={c.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'course', id: c.id })}><span className="min-w-0 break-words"><span className="block">{c.name}</span>{c.term && <span className="block text-[15px] text-soft">{c.term}</span>}</span><span className="flex-none text-[15px] text-soft">{n ? `${n} open` : ''}</span></button></li> }
  return (
    <>
      <section aria-label="Assignments"><h3 className="text-xl">Assignments and exams</h3>
        {list.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{list.map((a) => <li key={a.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'assessment', id: a.id })}><span className="min-w-0 break-words"><span className="block font-extrabold">{a.title}</span>{a.courseId && <span className="block text-[15px] text-soft">{courseOf(snap.courses, a.courseId)}</span>}</span><span className="flex-none text-[15px] text-soft">{a.due ? dueText(a.due, today) : ''}</span></button></li>)}</ul>}
        <button className="btn btn-soft mt-2" onClick={() => open({ kind: 'assessment', id: null })}>Add an assignment</button>
      </section>
      <section aria-label="Modules"><h3 className="text-xl">Modules</h3>
        {now.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{now.map(row)}</ul>}
        <button className="btn btn-soft mt-2" onClick={() => open({ kind: 'course', id: null })}>Add a module</button>
      </section>
      {(past.length > 0 || old.length > 0) && <details><Summary>Finished study</Summary>
        {old.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{old.map(row)}</ul>}
        {past.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{past.map((a) => <li key={a.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'assessment', id: a.id })}><span className="min-w-0 break-words">{a.title}</span><span className="flex-none text-[15px] text-soft">{a.status === 'done' ? 'Handed in' : 'Let go'}</span></button></li>)}</ul>}
      </details>}
    </>
  )
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="flex flex-col gap-1.5"><span className="font-title text-lg">{label}</span>{children}</label>

export function NewAssessmentSheet({ courseId = null }: { courseId?: string | null }) {
  const { snap, open } = useBloom(), [title, setTitle] = useState(''), [kind, setKind] = useState<AssessmentKind>('coursework'), [due, setDue] = useState(''), [course, setCourse] = useState(courseId ?? ''), [fresh, setFresh] = useState(''), courses = snap.courses.filter((c) => !c.finished)
  const save = async () => {
    let made: string | null = null
    if (await run((async () => { const c = course === 'new' ? await act.saveCourse(null, { name: fresh }) : course || null; made = await act.saveAssessment(null, { title, kind, due: due || null, courseId: c }) })()) && made) open({ kind: 'assessment', id: made })
  }
  return (
    <Dialog title="Add an assignment" lead={<Sticker name="book" size={48} />} onClose={() => open(null)}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="What is it?"><input className="field" value={title} maxLength={200} required placeholder="Research methods essay" onChange={(e) => setTitle(e.target.value)} /></Field>
        <Choice label="What kind?" value={kind} options={kinds} onPick={setKind} />
        <Field label={kind === 'exam' ? 'When is it?' : 'When is it due?'}><input type="date" className="field" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Which module?"><select className="field" value={course} onChange={(e) => setCourse(e.target.value)}><option value="">None for now</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="new">A new module</option></select></Field>
        {course === 'new' && <Field label="Name of the module"><input className="field" value={fresh} maxLength={120} required onChange={(e) => setFresh(e.target.value)} /></Field>}
        <button className="btn btn-main">Add it</button><p className="text-[15px] text-soft">Only the name is needed. Everything else can wait.</p>
      </form>
    </Dialog>
  )
}

function Breakdown({ a }: { a: Assessment }) {
  const { today } = useBloom(), starter = STARTERS[a.kind], [text, set] = useState(starter.map((x) => x.title).join('\n'))
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean), days = spread(lines.length, today, a.due), spare = a.due ? spareDays(today, a.due) : 0
  return (
    <section aria-label="Break it into steps" className="card">
      <h3 className="text-xl">Break it into steps</h3><p className="mt-1 text-soft">Here is a start. Change, remove or add lines.</p>
      <textarea aria-label="Steps, one per line" className="field mt-2 [field-sizing:content]" rows={8} maxLength={5000} value={text} onChange={(e) => set(e.target.value)} />
      <p className="mt-2 text-soft">{!a.due ? 'With a due date, Bloom can spread these over the days you have.' : !days[0] ? 'The date has passed, so these stay without days.' : `Spread from today to ${shortDay(days.at(-1)!)}${spare ? `, with ${spare} ${spare === 1 ? 'day' : 'days'} spare` : ''}.`}</p>
      <button className="btn btn-main mt-3" disabled={!lines.length} onClick={() => run(act.addSteps(a.id, lines.map((title) => ({ title, minutes: starter.find((s) => s.title === title)?.minutes ?? 20 }))))}>Use these steps</button>
    </section>
  )
}

function Requirements({ a }: { a: Assessment }) {
  const [text, set] = useState(''), [brief, setBrief] = useState(a.brief), [said, say] = useState(''), done = a.rubric.filter((r) => r.covered).length
  return (
    <details open={a.rubric.length > 0}><Summary>What it must include{a.rubric.length ? ` (${done} of ${a.rubric.length} covered)` : ''}</Summary>
      <div className="mt-1 flex flex-col gap-3">
        {a.rubric.length > 0 && <ul className="card divide-y divide-rest py-1">{a.rubric.map((r) => <li key={r.id} className="flex items-center gap-2 py-1"><label className="flex min-h-11 flex-1 items-center gap-3"><input type="checkbox" className="h-6 w-6 flex-none accent-[var(--accent)]" checked={r.covered} onChange={() => run(act.tickRequirement(a.id, r.id))} /><span className="min-w-0 break-words">{r.text}</span></label><button className="btn-text flex-none" aria-label={`Remove ${r.text}`} onClick={() => run(act.removeRequirement(a.id, r.id))}>Remove</button></li>)}</ul>}
        <Field label="Paste the brief or the marking criteria"><textarea className="field max-h-60" rows={3} maxLength={20_000} value={brief} onChange={(e) => setBrief(e.target.value)} onBlur={() => { if (brief !== a.brief) void run(act.saveAssessment(a.id, { brief })) }} /></Field>
        {brief.trim() && <button className="btn btn-soft self-start" onClick={() => { const got = findRequirements(brief).filter((x) => !a.rubric.some((r) => r.text === x)); if (got.length) set(got.join('\n')); say(got.length ? 'Check these against the real brief. It is a simple word match and can miss things.' : 'Nothing new stood out. Add the points yourself below.') }}>Find what it asks for</button>}
        {said && <p role="status" className="text-soft">{said}</p>}
        <Field label="Add points, one per line"><textarea className="field max-h-60 [field-sizing:content]" rows={2} maxLength={10_000} value={text} onChange={(e) => set(e.target.value)} /></Field>
        {text.trim() && <button className="btn btn-main self-start" onClick={() => run(act.addRequirements(a.id, text)).then((ok) => { if (ok) { set(''); say('') } })}>Add to the list</button>}
      </div>
    </details>
  )
}

function Letter({ a }: { a: Assessment }) {
  const { snap } = useBloom(), course = snap.courses.find((c) => c.id === a.courseId), [said, say] = useState('')
  const [text, set] = useState(`Dear ${course?.teacher || '[name]'},\n\nI am working on "${a.title}"${course ? ` for ${course.name}` : ''}${a.due ? `, due on ${fromYmd(a.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}. I am behind where I wanted to be.\n\nSo far I have [what is done]. I would like to ask [your question, or how many more days].\n\nCould you tell me what is possible, and whether there is a form I should use?\n\nThank you,\n[your name]`)
  return (
    <details><Summary>Write to your lecturer</Summary>
      <div className="mt-1 flex flex-col gap-3"><textarea aria-label="Message to your lecturer" className="field [field-sizing:content]" rows={10} value={text} onChange={(e) => set(e.target.value)} />
        <div className="flex flex-wrap items-center gap-3"><button className="btn btn-soft" onClick={() => void navigator.clipboard.writeText(text).then(() => say('Copied. Paste it into an email.'), () => say('Copying did not work. Select the text and copy it.'))}>Copy</button><span role="status" className="text-soft">{said}</span></div><p className="text-[15px] text-soft">Bloom never sends anything. Your university’s rules on extensions decide what is possible.</p></div>
    </details>
  )
}

/** Waits until a just-made assignment has arrived, so its fields start filled in. */
export function AssessmentSheet({ id }: { id: string }) {
  const a = useBloom().snap.assessments.find((x) => x.id === id)
  return a ? <Work a={a} /> : null
}
function Work({ a }: { a: Assessment }) {
  const { snap, today, open } = useBloom(), id = a.id, start = useStart(), [title, setTitle] = useState(a.title)
  const steps = stepsFor(snap.tasks, id), next = steps.find((t) => t.status === 'open'), todo = steps.filter((t) => t.status === 'open'), done = steps.filter((t) => t.status === 'done'), note = lastNote(snap.tasks, id), course = courseOf(snap.courses, a.courseId), edit = (p: act.AssessmentEdit) => run(act.saveAssessment(id, p))
  return (
    <Dialog title={a.title} onClose={() => open(null)}>
      <div><p className="text-soft">{[course, a.due ? dueText(a.due, today) : 'No date yet'].filter(Boolean).join(' · ')}</p><Progress a={a} /></div>
      {a.status !== 'open' ? <div className="card"><p>{a.status === 'done' ? 'Handed in.' : 'You let this go.'} Everything on it is kept.</p><button className="btn btn-soft mt-2" onClick={() => run(act.reopenAssessment(id))}>Open it again</button></div> : <>
        {note && <section className="rounded-[22px] bg-rest px-4 py-3"><h3 className="text-xl">Where you left off</h3><p className="mt-1 break-words">{note.leftOff}</p><p className="mt-1 text-[15px] text-soft">{new Date(note.leftAt!).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, during “{note.title}”</p></section>}
        {next && <section className="card"><p className="text-soft">Next, about {minutes(next.minutes)}</p><p className="mt-0.5 font-title text-[22px] leading-tight break-words">{next.step ?? next.title}</p><button className="btn btn-main mt-3" onClick={() => void start(next)}>Start {snap.prefs.timerMin} minutes</button></section>}
        {steps.length === 0 && <Breakdown a={a} />}
        {slipped(snap.tasks, id, today) && a.due && a.due >= today && <div className="card"><p>Some days went differently than planned. That is normal.</p><button className="btn btn-soft mt-2" onClick={() => run(act.replan(id))}>Spread the rest from today</button></div>}
        {steps.length > 0 && <section aria-label="Steps"><h3 className="text-xl">Steps</h3>
          {todo.length ? <ul className="card mt-2 divide-y divide-rest py-1">{todo.map((t) => <TaskRow key={t.id} t={t} side={t.aim ? (t.aim === today ? 'Today' : t.aim === addDays(today, 1) ? 'Tomorrow' : shortDay(t.aim)) : undefined} />)}</ul> : <p className="mt-1 text-soft">All done. Hand it in when you are ready.</p>}
          <div className="mt-2"><AddStep id={id} /></div>
          {done.length > 0 && <details><Summary>{done.length} finished</Summary><ul className="card mt-1 divide-y divide-rest py-1">{done.map((t) => <TaskRow key={t.id} t={t} side="Done" />)}</ul></details>}
        </section>}
      </>}
      <Requirements a={a} />
      <details><Summary>Name, date, module and marks</Summary>
        <div className="mt-1 flex flex-col gap-4">
          <Field label="What is it?"><input className="field" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} onBlur={() => { if (title.trim() && title !== a.title) void edit({ title }) }} /></Field>
          <Choice label="What kind?" value={a.kind} options={kinds} onPick={(kind) => edit({ kind })} />
          <Field label="Due date"><input type="date" className="field" value={a.due ?? ''} onChange={(e) => edit({ due: e.target.value || null })} /></Field>
          <Field label="Which module?"><select className="field" value={a.courseId ?? ''} onChange={(e) => edit({ courseId: e.target.value || null })}><option value="">None</option>{snap.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3"><NumberField label="Weight, %" value={a.weight} onSave={(weight) => edit({ weight })} /><NumberField label="Mark, %" value={a.grade} onSave={(grade) => edit({ grade })} /></div>
        </div>
      </details>
      {a.status === 'open' && <><Letter a={a} /><div className="flex flex-wrap gap-2.5"><button className="btn btn-soft" onClick={() => run(act.handIn(id)).then(() => open(null))}>{a.kind === 'exam' ? 'It is over' : 'Handed in'}</button><button className="btn-text" onClick={() => run(act.dropAssessment(id)).then(() => open(null))}>Let it go</button></div></>}
    </Dialog>
  )
}
function NumberField({ label, value, onSave }: { label: string; value: number | null; onSave: (n: number | null) => void }) {
  const [text, set] = useState(value === null ? '' : String(value))
  return <Field label={label}><input className="field" inputMode="decimal" value={text} onChange={(e) => set(e.target.value.replace(',', '.'))} onBlur={() => { const n = num(text); if (n !== value) onSave(n); if (n === null) set('') }} /></Field>
}
function AddStep({ id }: { id: string }) {
  const [text, set] = useState('')
  return <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(act.addSteps(id, [{ title: text, minutes: 20 }])).then((ok) => ok && set('')) }}><input aria-label="Add a step" placeholder="Add a step" className="field" maxLength={200} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-soft">Add</button></form>
}

export function CourseSheet({ id }: { id: string | null }) {
  const { snap, today, open } = useBloom(), c = snap.courses.find((x) => x.id === id), [f, set] = useState({ name: c?.name ?? '', term: c?.term ?? '', teacher: c?.teacher ?? '', credits: c?.credits?.toString() ?? '' })
  const work = snap.assessments.filter((a) => a.courseId === id && a.status !== 'dropped').sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')), classes = snap.events.filter((e) => e.courseId === id), mark = marks(work)
  const changed = !c || f.name !== c.name || f.term !== c.term || f.teacher !== c.teacher || num(f.credits) !== c.credits
  const save = async () => (!f.name.trim() || !changed ? true : run(act.saveCourse(id, { name: f.name, term: f.term, teacher: f.teacher, credits: num(f.credits) })))
  return (
    <Dialog title={c ? c.name : 'Add a module'} lead={<Sticker name="book" size={48} />} onClose={() => void (c ? save() : Promise.resolve()).then(() => open(null))}>
      {c && <>
        <section aria-label="Assignments"><h3 className="text-xl">Assignments and exams</h3>{work.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{work.map((a) => <li key={a.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'assessment', id: a.id })}><span className="min-w-0 break-words">{a.title}</span><span className="flex-none text-[15px] text-soft">{a.status === 'done' ? 'Handed in' : a.due ? dueText(a.due, today) : ''}</span></button></li>)}</ul>}<button className="btn btn-soft mt-2" onClick={() => open({ kind: 'assessment', id: null, courseId: c.id })}>Add an assignment</button></section>
        {mark && <p>Your marks so far average {mark.mark}%, from {mark.weight}% of the module.</p>}
        <section aria-label="Classes"><h3 className="text-xl">Classes and meetings</h3>{classes.length > 0 && <ul className="card mt-2 divide-y divide-rest py-1">{classes.map((e) => <li key={e.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'event', id: e.id })}><span className="min-w-0 break-words">{e.title}</span><span className="flex-none text-[15px] text-soft">{e.weekly ? `${fromYmd(e.date).toLocaleDateString('en-GB', { weekday: 'long' })}s` : shortDay(e.date)}{e.start ? `, ${at(e.start)}` : ''}</span></button></li>)}</ul>}<button className="btn btn-soft mt-2" onClick={() => open({ kind: 'event', id: null, courseId: c.id })}>Add a class</button></section>
      </>}
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save().then((ok) => ok && open(null)) }}>
        <Field label="Name"><input className="field" value={f.name} maxLength={120} required placeholder="Research methods" onChange={(e) => set({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Semester"><input className="field" value={f.term} maxLength={80} placeholder="Semester 1" onChange={(e) => set({ ...f, term: e.target.value })} /></Field><Field label="Credits"><input className="field" inputMode="decimal" value={f.credits} onChange={(e) => set({ ...f, credits: e.target.value })} /></Field></div>
        <Field label="Lecturer"><input className="field" value={f.teacher} maxLength={200} onChange={(e) => set({ ...f, teacher: e.target.value })} /></Field>
        <div className="flex flex-wrap gap-2.5">{changed && <button className="btn btn-main">{c ? 'Save' : 'Add it'}</button>}
          {c && <button type="button" className="btn btn-soft" onClick={() => run(act.saveCourse(c.id, { finished: !c.finished })).then(() => open(null))}>{c.finished ? 'I’m taking this again' : 'I finished this module'}</button>}
          {c && work.length === 0 && classes.length === 0 && !snap.assessments.some((a) => a.courseId === c.id) && <button type="button" className="btn-text" onClick={() => run(act.removeCourse(c.id)).then(() => open(null))}>Remove</button>}</div>
      </form>
    </Dialog>
  )
}
/** '14:30' in the way this device writes times. */
export const at = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return clock(new Date(2026, 0, 1, h, m).getTime()) }

/** After a timer ends, one question so the next start is easier. Skipping is remembered too. */
export function LeaveNote() {
  const { snap, now, live } = useBloom(), last = snap.sessions.filter((s) => s.outcome !== 'live').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0], t = last && snap.tasks.find((x) => x.id === last.taskId), [text, set] = useState('')
  if (live || !last || !t || now - (last.endedAt ?? 0) > 30 * 60_000 || (t.leftAt ?? 0) >= last.startedAt || t.status === 'dropped' || (t.status === 'done' && !snap.assessments.some((a) => a.id === t.assessmentId && a.status === 'open'))) return null
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(act.leaveNote(t.id, text)).then((ok) => ok && set('')) }}>
      <h2 className="text-xl">Leave a note for next time?</h2><p className="mt-1 text-[15px] text-soft break-words">{t.title}</p>
      <input aria-label="Where did you get to, and what comes next?" placeholder="Where you got to, what comes next" className="field mt-2" maxLength={500} value={text} onChange={(e) => set(e.target.value)} />
      <div className="mt-2.5 flex gap-2"><button className="btn btn-main">Keep it</button><button type="button" className="btn-text" onClick={() => run(act.leaveNote(t.id, null))}>Skip</button></div>
    </form>
  )
}
