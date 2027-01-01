'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { addDays, fromYmd } from '../../core/dates.ts'
import { dueText } from '../../core/day.ts'
import { alone, onTrack, percent, programmes, partsOf, shareOf, terms } from '../../core/learn.ts'
import { academicWeek, marks, openWork } from '../../core/study.ts'
import type { Course, Item } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Dialog, Field, Fold } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'
import { ItemRow } from './Calendar.tsx'
import { StudyBlock } from './Study.tsx'

const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v.replace(',', '.'))) ? null : Number(v.replace(',', '.')))
/** The degree itself: where, how many credits are in, and when it may end. */
function DegreeCard({ d, courses }: { d: Item; courses: Course[] }) {
  const { open } = useBloom(), need = num(d.fields.credits ?? ''), got = Math.round(courses.filter((c) => c.finished).reduce((n, c) => n + (c.credits ?? 0), 0) * 10) / 10
  return <button className="card w-full text-left" onClick={() => open({ kind: 'item', id: d.id })}><span className="flex items-center gap-3"><Sticker name="book" size={44} /><span className="min-w-0 flex-1"><span className="block font-title text-lg leading-tight break-words">{d.title}</span><span className="block text-[15px] text-soft">{[d.fields.place, d.date && `until ${fromYmd(d.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`].filter(Boolean).join(', ') || 'Tap to add your university, credits and dates'}</span></span><Icon name="next" size={20} /></span>
    {need ? <span className="mt-2.5 block"><span className="text-[15px]">{got} of {need} credits</span><span aria-hidden="true" className="mt-1 block h-2.5 overflow-hidden rounded-full bg-rest"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (got / need) * 100)}%` }} /></span></span> : null}</button>
}
function AddDegree() {
  const { open } = useBloom(), [text, set] = useState(''), busy = useRef(false)
  const add = async () => { if (!text.trim() || busy.current) return; busy.current = true; try { let id = ''; if (await run(act.newItem('degree', { title: text }).then((i) => { id = i?.id ?? '' })) && id) open({ kind: 'item', id }) } finally { busy.current = false } }
  return <form className="card flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void add() }}><label htmlFor="degree" className="font-title text-lg">What are you studying?</label><div className="flex gap-2"><input id="degree" className="field min-w-0 flex-1" placeholder="Master’s in…" maxLength={200} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-soft flex-none">Add</button></div></form>
}
function CourseRow({ c }: { c: Course }) {
  const { snap, today, open } = useBloom(), work = openWork(snap).filter((a) => a.courseId === c.id), mark = marks(snap.assessments.filter((a) => a.courseId === c.id && a.status !== 'dropped')), next = work.find((a) => a.due)
  const about = [c.finished ? 'Finished' : next ? `${next.title}: ${dueText(next.due!, today).replace(/^\w/, (x) => x.toLowerCase())}` : work.length ? `${work.length} open` : '', c.credits !== null && `${c.credits} credits`, mark && `${mark.mark}% so far`, partsOf(c).length > 0 && !c.finished && `${percent(shareOf(c))}% of its modules`].filter(Boolean).join(' · ')
  return <li><button className="flex min-h-14 w-full items-center gap-3 py-2 text-left" onClick={() => open({ kind: 'course', id: c.id })}><span className="min-w-0 flex-1 break-words"><span className="font-extrabold">{c.name}</span>{about && <span className="block text-[15px] text-soft">{about}</span>}</span><Icon name="next" size={18} /></button></li>
}
/** The academic planner: what this week holds, the next deadline, and the courses by semester. */
export function AcademicSpace() {
  const { snap, today, open } = useBloom(), mine = onTrack(snap.courses, 'degree'), degrees = snap.items.filter((i) => i.kind === 'degree'), week = academicWeek(snap, today), work = openWork(snap), past = snap.assessments.filter((a) => a.status !== 'open').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)), semesters = terms(alone(mine)), now = semesters.filter((t) => !t.over), over = semesters.filter((t) => t.over), groups = programmes(mine)
  const day = (d: string) => (d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : fromYmd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }))
  return (
    <>
      {degrees.length ? degrees.map((d) => <DegreeCard key={d.id} d={d} courses={mine} />) : <AddDegree />}
      {week.length > 0 && <section aria-label="This week"><h2 className="text-xl">The next seven days</h2><div className="card mt-2 py-2">{week.map((d) => <div key={d.date}><h3 className="pt-1 text-[15px] text-soft">{day(d.date)}</h3><ul>{d.list.map((i) => <ItemRow key={`${i.kind}${i.id}`} i={i} />)}</ul></div>)}</div></section>}
      <StudyBlock variant="single" plain />
      <div className={work.length ? '-mt-1.5' : ''}>{!work.length && <><h2 className="text-xl">Deadlines and exams</h2><p className="text-soft">Nothing due. Add one, and Bloom helps you break it into steps.</p></>}<button className="btn btn-soft mt-2" onClick={() => open({ kind: 'assessment', id: null })}>Add an assignment or exam</button></div>
      <section aria-label="Courses"><h2 className="text-xl">Courses</h2>
        {now.map((t) => <div key={t.term} className="mt-2">{(t.term || now.length > 1) && <h3 className="mb-1 text-lg">{t.term || 'No semester yet'}</h3>}<ul className="card divide-y divide-hair py-1">{t.list.map((c) => <CourseRow key={c.id} c={c} />)}</ul></div>)}
        {groups.map((g) => <div key={g.name} className="mt-2"><h3 className="text-lg"><button className="min-h-11 text-left break-words" onClick={() => open({ kind: 'programme', name: g.name })}>{g.name} ›</button></h3><ul className="card divide-y divide-hair py-1">{g.list.map((c) => <CourseRow key={c.id} c={c} />)}</ul></div>)}
        {!mine.length && <p className="mt-1 text-soft">Put in this semester’s courses. Names are enough to start.</p>}
        <button className="btn btn-soft mt-2" onClick={() => open({ kind: 'course', id: null, track: 'degree' })}>Add courses</button>
        {over.length > 0 && <Fold plain title={`Finished semesters (${over.length})`}>{over.map((t) => <div key={t.term}><h3 className="text-lg">{t.term || 'No semester'}</h3><ul className="divide-y divide-hair">{t.list.map((c) => <CourseRow key={c.id} c={c} />)}</ul></div>)}</Fold>}
        {past.length > 0 && <Fold plain title={`Handed in (${past.length})`}><ul className="divide-y divide-hair">{past.map((a) => <li key={a.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'assessment', id: a.id })}><span className="min-w-0 break-words">{a.title}</span><span className="flex-none text-[15px] text-soft">{a.status === 'dropped' ? 'Let go' : a.grade !== null ? `${a.grade}%` : 'Handed in'}</span></button></li>)}</ul></Fold>}
      </section>
    </>
  )
}
/** Several courses at once, or one with a little more about it. */
export function NewDegreeCourse() {
  const { snap, open } = useBloom(), mine = onTrack(snap.courses, 'degree'), known = [...new Set(mine.map((c) => c.term).filter(Boolean))], [text, set] = useState(''), [term, setTerm] = useState([...mine].sort((a, b) => b.createdAt - a.createdAt).find((c) => !c.finished && c.term)?.term ?? ''), [credits, setCredits] = useState(''), [teacher, setTeacher] = useState(''), busy = useRef(false), names = text.split('\n').map((x) => x.trim()).filter(Boolean), one = names.length < 2
  const save = async () => { if (!names.length || busy.current) return; busy.current = true; try { let ids: string[] = []; if (await run(act.addDegreeCourses({ names, term, credits: num(credits), ...(one && { teacher }) }).then((x) => { ids = x ?? [] })) && ids.length) open(ids.length === 1 ? { kind: 'course', id: ids[0]! } : null) } finally { busy.current = false } }
  return (
    <Dialog title="Add your courses" lead={<Sticker name="book" size={48} />} onClose={() => open(null)}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="Names, one on each line"><textarea className="field [field-sizing:content]" rows={3} maxLength={4000} placeholder={'Research methods\nStatistics'} value={text} onChange={(e) => set(e.target.value)} /></Field>
        <Field label="Semester"><input className="field" list="semesters" maxLength={80} placeholder="Semester 1" value={term} onChange={(e) => setTerm(e.target.value)} /><datalist id="semesters">{known.map((t) => <option key={t} value={t} />)}</datalist></Field>
        <Field label={one ? 'Credits' : 'Credits for each'}><input className="field" inputMode="decimal" maxLength={6} value={credits} onChange={(e) => setCredits(e.target.value)} /></Field>
        {one && <Field label="Teacher"><input className="field" maxLength={200} value={teacher} onChange={(e) => setTeacher(e.target.value)} /></Field>}
        <button className="btn btn-main" disabled={!names.length}>{one ? 'Add the course' : `Add ${names.length} courses`}</button><p className="text-[15px] text-soft">Only the names are needed. Classes, deadlines and exams go inside each course.</p>
      </form>
    </Dialog>
  )
}
