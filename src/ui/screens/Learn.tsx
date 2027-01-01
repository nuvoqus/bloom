'use client'
import { useId, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords } from '../../core/dates.ts'
import { alone, counts, type Found, hoursOf, type Learnt, looksLikeOne, unclear, nextUp, onTrack, partDone, partsOf, PARTS_MAX, percent, programmes, readPage, type Row, sayFar, shareOf, shareOfAll, stones, trackOf } from '../../core/learn.ts'
import type { Course, CoursePart, Task } from '../../core/types.ts'
import { useArrange } from '../arrange.ts'
import { Arranger } from '../Arranger.tsx'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Choice, DayBack, Dialog, Field, Fold } from '../parts.tsx'
import { celebrate } from '../Sky.tsx'
import { Sticker } from '../stickers.tsx'

export const web = (v: string) => { try { const u = new URL(/^[a-z]+:/i.test(v) ? v : `https://${v}`); return /^https?:$/.test(u.protocol) ? u.href : null } catch { return null } }
const COLOURS = ['#b79be6', '#86c9a5', '#f2ab74', '#86b8e6', '#e3bd50', '#ee97b6'], hoursText = (n: number) => (n === 1 ? '1 hour' : `${n} hours`), number = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && n > 0 ? n : null }
/** Something is being learnt that isn't finished. */
export const learning = (courses: Course[]) => courses.some((c) => !c.finished && (c.group || partsOf(c).length))

/** The way through: a stone for each module, a colour for each course, the rabbit on the next one and a cap at the end. */
export function Trail({ list, className = '' }: { list: Course[]; className?: string }) {
  const all = stones(list), spots = all.length + 1, across = Math.min(7, spots), rows = Math.ceil(spots / across), gap = 320 / across, here = all.findIndex((s) => !s.done), at = (n: number) => { const row = Math.floor(n / across), col = n % across; return { x: gap / 2 + (row % 2 ? across - 1 - col : col) * gap, y: 26 + row * 46 + (col % 2 ? 5 : -3) } }
  const line = (to: number) => Array.from({ length: to }, (_, n) => { const p = at(n); return `${n ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y}` }).join(''), end = at(all.length)
  return (
    <svg viewBox={`0 0 320 ${rows * 46 + 10}`} className={`decor block w-full max-w-[440px] flex-none ${className}`} aria-hidden="true">
      <path d={line(spots)} fill="none" stroke="var(--line)" strokeOpacity=".45" strokeWidth="4" strokeDasharray="1 9" strokeLinecap="round" strokeLinejoin="round" /><path d={line(here < 0 ? spots : here + 1)} fill="none" stroke="var(--accent)" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      {all.map((s, n) => { const p = at(n), next = n === here; return <g key={n}><circle data-stone={s.done ? 'done' : 'open'} cx={p.x} cy={p.y} r={next ? 16 : 13} fill={s.done ? COLOURS[s.hue % 6] : 'var(--card)'} stroke={s.done ? 'var(--card)' : COLOURS[s.hue % 6]} strokeWidth="3" className={s.done ? 'pop' : undefined} />{s.done ? <path d={`M${p.x - 5} ${p.y}l3.6 3.8 6.6-7.4`} fill="none" stroke="#3b2440" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /> : next && <text x={p.x} y={p.y} fontSize="19" textAnchor="middle" dominantBaseline="central">🐰</text>}</g> })}
      <text x={end.x} y={end.y} fontSize="28" textAnchor="middle" dominantBaseline="central" opacity={here < 0 ? 1 : .45}>🎓</text>
    </svg>
  )
}
/** How far, in one number and one line. The bar is for lists, where the path would be too much. */
const Far = ({ list, bar = false }: { list: Course[]; bar?: boolean }) => { const share = list.length === 1 ? shareOf(list[0]!) : shareOfAll(list), n = percent(share); return <div className="min-w-0"><p className="flex flex-wrap items-baseline gap-x-2"><b className={`font-title ${bar ? 'text-lg' : 'text-3xl'} leading-none`}>{n}%</b><span className="text-[15px] text-soft">{sayFar(list)}</span></p>{bar && <div aria-hidden="true" className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${n}%` }} /></div>}</div> }
const Tick = ({ on, name, tap }: { on: boolean; name: string; tap: () => void }) => <button type="button" className="-ml-2.5 grid size-12 flex-none place-items-center rounded-full" aria-pressed={on} aria-label={on ? `${name} is done` : `Done: ${name}`} onClick={tap}>{on ? <span className="pop grid size-7 place-items-center rounded-[9px] bg-accent text-bg"><Icon name="check" size={18} bold /></span> : <span className="size-[26px] rounded-[9px] border-2 border-line" />}</button>
/** Ticks a module or, where a course has none, the course. The last one gets a small party. */
function useTick() {
  const { snap } = useBloom()
  return (c: Course, p: CoursePart | null, date?: string) => { const last = p ? partsOf(c).filter((x) => !partDone(c, x)).length === 1 : true, more = c.group ? snap.courses.filter((x) => x.group === c.group && x.id !== c.id) : []; return run(p ? act.tickPart(c.id, p.id, date) : act.finishCourse(c.id, date)).then((ok) => { if (ok && last) celebrate(more.length > 0 && more.every((x) => x.finished)); return ok }) }
}
function NextOne({ list }: { list: Course[] }) {
  const up = nextUp(list), tick = useTick(); if (!up) return <p className="font-extrabold">You finished all of it.</p>; const { course, part, n } = up
  return <div className="flex items-center gap-1"><Tick on={false} name={part?.name ?? course.name} tap={() => void tick(course, part)} /><p className="min-w-0 flex-1"><span className="block text-[15px] text-soft">Next{part ? `: module ${n}${list.length > 1 ? ` of ${course.name}` : ''}` : ''}</span><span className="font-extrabold break-words">{part?.name ?? course.name}</span>{(part?.hours ?? (!part && course.hours)) ? <span className="text-[15px] text-soft">, {hoursText((part?.hours ?? course.hours)!)}</span> : null}</p></div>
}
function Card({ name, list, tap }: { name: string; list: Course[]; tap: () => void }) {
  return <li className="card flex flex-col gap-2"><button className="flex min-h-11 w-full items-center justify-between gap-3 text-left" onClick={tap}><span className="min-w-0 font-title text-lg leading-tight break-words">{name}</span><Icon name="next" size={20} /></button><Trail list={list} /><Far list={list} /><NextOne list={list} /></li>
}
/** Certificates typed in as tasks, each one tap from its place. */
function WereTasks() {
  const { snap } = useBloom(), list = snap.tasks.filter(looksLikeOne); if (!list.length) return null
  return <section aria-label="Certificates among your tasks" className="tile mt-4 flex flex-col gap-3 rounded-[24px] p-4" style={{ '--tint': 'var(--butter)' } as React.CSSProperties}><div><h3 className="text-lg">You already typed {list.length === 1 ? 'this one' : 'these'} as {list.length === 1 ? 'a task' : 'tasks'}</h3><p className="text-[15px]">Nothing to type again. What’s inside comes along.</p></div><ul className="flex flex-col gap-2.5">{list.map((t) => <li key={t.id} className="rounded-2xl bg-card p-3"><p className="mb-2 font-extrabold break-words">{t.title}</p><Certify t={t} /></li>)}</ul></section>
}
/** The one tap, and one question only when the subtasks could be either. */
export function Certify({ t, soft, first = async () => true }: { t: Task; soft?: boolean; first?: () => Promise<boolean> }) {
  const { open } = useBloom(), [ask, set] = useState(false), busy = useRef(false)
  const go = async (as: 'courses' | 'modules') => { if (busy.current) return; busy.current = true; try { if (!(await first())) return; let to: { first: string; programme: string | null } | undefined; if (await run(act.toCertificate(t.id, as).then((r) => { to = r })) && to) open(to.programme ? { kind: 'programme', name: to.programme } : { kind: 'course', id: to.first }) } finally { busy.current = false } }
  return ask ? <div role="group" aria-label="What are its subtasks?" className="flex w-full flex-wrap items-center gap-2"><span className="w-full">What are its subtasks?</span><button className="btn btn-main" onClick={() => void go('courses')}>Courses</button><button className="btn btn-main" onClick={() => void go('modules')}>Modules</button></div> : <button className={`btn ${soft ? 'btn-soft' : 'btn-main'}`} onClick={() => (unclear(t) ? set(true) : void go('courses'))}>Make it a certificate</button>
}
const isPath = (c: Course) => partsOf(c).length > 0 || !!c.hours
/** Certificates: programmes and courses that lead towards work. */
export function Certificates() {
  const { snap, open } = useBloom(), mine = onTrack(snap.courses, 'career'), groups = programmes(mine), busy = (c: Course) => !c.finished || snap.assessments.some((a) => a.courseId === c.id && a.status === 'open'), one = alone(mine).filter(busy), paths = one.filter(isPath), plain = one.filter((c) => !isPath(c)), going = groups.filter((g) => g.list.some(busy)), over = [...groups.filter((g) => !going.includes(g)).map((g) => ({ name: g.name, tap: () => open({ kind: 'programme', name: g.name }) })), ...alone(mine).filter((c) => !busy(c)).map((c) => ({ name: c.name, tap: () => open({ kind: 'course', id: c.id }) }))]
  return (
    <section aria-label="Certificates"><h2 className="text-xl">Certificates</h2><p className="text-[15px] text-soft">For your career. What you finish here counts there.</p>
      {going.length + paths.length > 0 && <ul className="mt-2 flex flex-col gap-3">{going.map((g) => <Card key={g.name} {...g} tap={() => open({ kind: 'programme', name: g.name })} />)}{paths.map((c) => <Card key={c.id} name={c.name} list={[c]} tap={() => open({ kind: 'course', id: c.id })} />)}</ul>}
      {plain.length > 0 && <ul className="card mt-2 divide-y divide-hair py-1">{plain.map((c) => <li key={c.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'course', id: c.id })}><span className="min-w-0 break-words">{c.name}</span><Icon name="next" size={18} /></button></li>)}</ul>}
      <WereTasks />
      <button className="btn btn-main mt-3 w-full" onClick={() => open({ kind: 'course', id: null, track: 'career' })}>Add a certificate or course</button>
      {over.length > 0 && <Fold plain title={`Finished (${over.length})`}><ul className="divide-y divide-hair">{over.map((g) => <li key={g.name}><button className="min-h-12 w-full text-left break-words" onClick={g.tap}>🎓 {g.name}</button></li>)}</ul></Fold>}
    </section>
  )
}
/** On the Career page: how far each certificate is, with the way in. */
export function TowardsCareer() {
  const { snap, open } = useBloom(), mine = onTrack(snap.courses, 'career'), list = [...programmes(mine).map((g) => ({ ...g, tap: () => open({ kind: 'programme', name: g.name }) })), ...alone(mine).map((c) => ({ name: c.name, list: [c], tap: () => open({ kind: 'course', id: c.id }) }))].filter((g) => g.list.some((c) => !c.finished))
  return list.length ? <section aria-label="Certificates"><h2 className="text-xl">Certificates</h2><ul className="card mt-2 divide-y divide-hair py-1">{list.map((g) => <li key={g.name}><button className="flex min-h-14 w-full items-center gap-3 py-2 text-left" onClick={g.tap}><span className="min-w-0 flex-1"><span className="mb-1 block font-extrabold break-words">{g.name}</span><Far list={g.list} bar /></span><Icon name="next" size={18} /></button></li>)}</ul></section> : null
}
/** Which side a course is on, and the way to the other. */
export function Belongs({ c, first = async () => true }: { c: Course; first?: () => Promise<boolean> }) {
  return <Choice label="What is it for?" {...(c.group && { about: `Moves all of ${c.group}` })} value={trackOf(c)} options={[{ value: 'career', label: 'Certificate, for my career' }, { value: 'degree', label: 'My degree' }]} onPick={(t) => { if (t !== trackOf(c)) void first().then((ok) => { if (ok) void run(act.setTrack(c.id, t)) }) }} />
}
/** On Today, when learning is what there is: only the next module. */
export function LearnNow() {
  const { snap, open } = useBloom(), g = programmes(snap.courses).find((x) => x.list.some((c) => !c.finished)), c = alone(snap.courses).find((x) => !x.finished && partsOf(x).length), list = g?.list ?? (c ? [c] : [])
  return list.length ? <section aria-label="Learning"><h2 className="text-xl">Learning</h2><ul className="mt-2"><Card name={g?.name ?? c!.name} list={list} tap={() => open(g ? { kind: 'programme', name: g.name } : { kind: 'course', id: c!.id })} /></ul></section> : null
}

// ---- bringing names in
const blank = (): Row => ({ name: '', hours: null })
/** The rows as read, to check and put right before anything is saved. */
function Check({ rows, set, what }: { rows: Row[]; set: (r: Row[]) => void; what: 'course' | 'module' }) {
  const put = (n: number, p: Partial<Row>) => set(rows.map((r, k) => (k === n ? { ...r, ...p } : r)))
  return <ol className="flex flex-col gap-2.5">{rows.map((r, n) => <li key={n} className="flex items-center gap-2"><input className="field min-w-0 flex-1 px-3" aria-label={`Name of ${what} ${n + 1}`} maxLength={120} value={r.name} onChange={(e) => put(n, { name: e.target.value })} /><Hours key={`${n}/${rows.length}`} label={`Hours of ${what} ${n + 1}`} value={r.hours} set={(hours) => put(n, { hours })} /><button type="button" className="grid size-11 flex-none place-items-center rounded-full text-accent" aria-label={`Leave out ${r.name || `${what} ${n + 1}`}`} onClick={() => set(rows.filter((_, k) => k !== n))}><span aria-hidden="true" className="text-2xl leading-none">×</span></button></li>)}</ol>
}
function Hours({ label, value, set }: { label: string; value: number | null; set: (n: number | null) => void }) { const [t, put] = useState(value?.toString() ?? ''); return <input className="field w-[68px] flex-none px-2 text-center" inputMode="decimal" placeholder="hours" aria-label={label} maxLength={6} value={t} onChange={(e) => { put(e.target.value); set(number(e.target.value)) }} /> }
/** Paste or type, then look, then save. */
function BringIn({ what, rows, set, onFound }: { what: 'course' | 'module'; rows: Row[] | null; set: (r: Row[] | null) => void; onFound?: (f: Found) => void }) {
  const [text, put] = useState(''), [said, say] = useState(''), id = useId()
  const read = (t: string) => { const f = readPage(t); onFound?.(f); if (f.rows.length) { set(f.rows); say('') } else say(f.title ? `Got the name. Now the ${what}s, from the next picture.` : `No ${what}s in there. Try one name on each line.`); if (!f.rows.length && f.title) put('') }
  if (rows) { const h = rows.reduce((n, r) => n + (r.hours ?? 0), 0); return <div className="flex flex-col gap-2.5"><p role="status" className="font-extrabold">{rows.length} {rows.length === 1 ? what : `${what}s`}{h ? `, ${hoursText(Math.round(h * 10) / 10)}` : ''}. Right?</p><Check rows={rows} set={set} what={what} /><div className="flex flex-wrap gap-2">{rows.length < PARTS_MAX && <button type="button" className="btn btn-soft" onClick={() => set([...rows, blank()])}>One more</button>}<button type="button" className="btn-text" onClick={() => set(null)}>Start over</button></div></div> }
  return (
    <div className="flex flex-col gap-2"><label htmlFor={id} className="font-title text-lg">Its {what}s</label><textarea id={id} rows={4} className="field" maxLength={40_000} placeholder={`One ${what} on each line,\nor paste the whole page`} value={text} onChange={(e) => { put(e.target.value); say('') }} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (!text.trim() && t.includes('\n')) { e.preventDefault(); put(t); read(t) } }} />
      <p role="status" className="text-[15px] text-soft">{said || 'From a screenshot on your iPhone: open it in Photos, hold a word, tap Select All, then Copy. Paste it here, and Bloom picks out the names and hours.'}</p>{text.trim() && <button type="button" className="btn btn-soft self-start" onClick={() => read(text)}>Read it</button>}</div>
  )
}
export function NewLearning({ group }: { group?: string }) {
  const { open } = useBloom(), [programme, setProgramme] = useState(!!group), [name, setName] = useState(group ?? ''), [rows, set] = useState<Row[] | null>(null), busy = useRef(false), what = programme ? 'course' : 'module'
  const found = (f: Found) => { if (group) return; if (f.title && !name.trim()) setName(f.title); if (f.what || f.title) setProgramme(f.what ? f.what === 'course' : true) }
  const save = async () => { if (!name.trim() || busy.current || (programme && !rows?.some((r) => r.name.trim()))) return; busy.current = true; try { let id: string | null = null; const ok = await run(act.addLearning({ name, rows: rows ?? [], programme, track: 'career' }).then((r) => { id = r })); if (ok && id) open(programme ? { kind: 'programme', name: name.trim().replace(/\s+/g, ' ').slice(0, 120) } : { kind: 'course', id }) } finally { busy.current = false } }
  return (
    <Dialog title={group ? 'Add courses' : 'Add a certificate'} lead={<Sticker name="book" size={48} />} onClose={() => open(group ? { kind: 'programme', name: group } : null)}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        {!group && <><Choice label="What is it?" value={programme ? 'many' : 'one'} options={[{ value: 'one', label: 'One course' }, { value: 'many', label: 'A programme of courses' }]} onPick={(v) => setProgramme(v === 'many')} /><Field label={programme ? 'Name of the programme' : 'Name of the course'}><input className="field" maxLength={120} required value={name} onChange={(e) => setName(e.target.value)} /></Field></>}
        <BringIn what={what} rows={rows} set={set} onFound={found} />
        <button className="btn btn-main" disabled={!name.trim() || (programme && !rows?.some((r) => r.name.trim()))}>{programme ? (group ? 'Add them' : 'Add the programme') : 'Add the course'}</button>
      </form>
    </Dialog>
  )
}

/** The modules of one course, in its sheet. */
export function Modules({ c }: { c: Course }) {
  const { today } = useBloom(), parts = partsOf(c), tick = useTick(), [at, edit] = useState<string | null>(null), [text, set] = useState(''), [rows, setRows] = useState<Row[] | null>(null), [bring, setBring] = useState(false), by = new Map(parts.map((p) => [p.id, p])), a = useArrange(parts.map((p) => p.id), (ids) => { edit(null); return run(act.orderParts(c.id, ids)) }), busy = useRef(false)
  const add = async (l: Row[]) => { if (busy.current || !l.some((r) => r.name.trim())) return; busy.current = true; try { if (await run(act.addParts(c.id, l))) { set(''); setRows(null); setBring(false) } } finally { busy.current = false } }
  return (
    <section aria-label="Modules" className="flex flex-col gap-3">
      {(parts.length > 0 || c.finished) && <><Trail list={[c]} /><Far list={[c]} /></>}
      {parts.length > 0 && <div><h3 className="text-lg">Modules</h3><ul {...a.bind} className="movable card mt-1.5 divide-y divide-hair py-1">{a.ids.map((id, n) => { const p = by.get(id); if (!p) return null; const on = partDone(c, p); return <li key={id} data-move={id}>
        <div className="flex items-center gap-1"><Tick on={on} name={p.name} tap={() => void (on ? run(act.tickPart(c.id, p.id, null)) : tick(c, p))} /><button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left" aria-expanded={at === id} aria-label={`Change ${p.name}`} onClick={() => edit(at === id ? null : id)}><span className={`min-w-0 break-words ${on ? 'text-soft' : ''}`}>{p.name}<span className="block text-[15px] text-soft">{[p.hours && hoursText(p.hours), p.on && `done ${dayWords(p.on, today)}`].filter(Boolean).join(', ')}</span></span></button></div>
        {at === id && <OnePart c={c} p={p} n={n} ids={a.ids} shut={() => edit(null)} />}</li> })}</ul>{parts.length > 1 && <p className="mt-1.5 text-[15px] text-soft">Hold one to drag it.</p>}</div>}
      {bring ? <div className="card flex flex-col gap-3"><BringIn what="module" rows={rows} set={setRows} /><div className="flex flex-wrap gap-2">{rows && <button type="button" className="btn btn-main" onClick={() => void add(rows)}>Add them</button>}<button type="button" className="btn-text" onClick={() => { setBring(false); setRows(null) }}>Never mind</button></div></div>
        : <>{parts.length < PARTS_MAX && <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void add(readPage(text).rows.length ? readPage(text).rows : [{ name: text, hours: null }]) }}><input className="field min-w-0 flex-1" aria-label="Add a module" placeholder="Add a module" enterKeyHint="done" maxLength={200} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-main flex-none" aria-label="Add the module">Add</button></form>}<button type="button" className="btn-text -my-1.5 -ml-2.5 self-start" onClick={() => setBring(true)}>Paste them from the course page</button></>}
    </section>
  )
}
function OnePart({ c, p, n, ids, shut }: { c: Course; p: CoursePart; n: number; ids: string[]; shut: () => void }) {
  const [name, set] = useState(p.name), [hours, setHours] = useState<number | null>(p.hours ?? null), to = (k: number) => { const l = [...ids]; l.splice(k, 0, ...l.splice(n, 1)); void run(act.orderParts(c.id, l)) }, then = (x: Promise<unknown>) => void run(x).then((ok) => { if (ok) shut() })
  return <div data-still className="flex flex-col gap-3 pb-3"><div className="flex gap-2"><input className="field min-w-0 flex-1" aria-label="Name of this module" maxLength={120} value={name} onChange={(e) => set(e.target.value)} /><Hours label="Hours of this module" value={hours} set={setHours} /></div><div className="flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={!name.trim()} onClick={() => then(act.editPart(c.id, p.id, { name, hours }))}>Save</button><button type="button" className="btn btn-soft" onClick={() => then(act.editPart(c.id, p.id, null))}>Delete</button>{n > 0 && <button type="button" className="btn btn-soft" onClick={() => to(n - 1)}>Move up</button>}{n < ids.length - 1 && <button type="button" className="btn btn-soft" onClick={() => to(n + 1)}>Move down</button>}</div><DayBack label={p.on ? 'When did you do it?' : 'Already done?'} from={p.on ? 0 : 1} value={p.on ?? null} onPick={(d) => then(act.tickPart(c.id, p.id, d))} /></div>
}
export function ProgrammeSheet({ name }: { name: string }) {
  const { snap, open } = useBloom(), list = programmes(snap.courses).find((g) => g.name === name)?.list ?? [], [to, set] = useState(name), [moving, setMoving] = useState(false), [sure, ask] = useState(false), tick = useTick()
  const held = list.some((c) => snap.assessments.some((a) => a.courseId === c.id) || snap.events.some((e) => e.courseId === c.id))
  if (!list.length) return <Dialog title={name} onClose={() => open(null)}><p>This programme has no courses any more.</p></Dialog>
  return (
    <Dialog title={name} lead={<Sticker name="book" size={48} />} onClose={() => open(null)}>
      <Trail list={list} /><Far list={list} /><NextOne list={list} />
      <section aria-label="Its courses"><h3 className="text-lg">Courses</h3>{moving ? <Arranger what="course" list={list.map((c) => ({ id: c.id, name: c.name }))} save={act.orderCourses} done={() => setMoving(false)} /> : <><ul className="card mt-1.5 divide-y divide-hair py-1">{list.map((c, n) => { const parts = partsOf(c).length; return <li key={c.id} className="flex items-start gap-1 py-1.5">{!parts && <Tick on={c.finished} name={c.name} tap={() => void (c.finished ? run(act.finishCourse(c.id, null)) : tick(c, null))} />}<button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open({ kind: 'course', id: c.id })}><span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span aria-hidden="true" className="size-3 flex-none rounded-full" style={{ background: COLOURS[n % 6] }} /><span className="min-w-0 font-extrabold break-words">{c.name}</span></span>{parts ? <span className="mt-1 block"><Far list={[c]} bar /></span> : <span className="block text-[15px] text-soft">{[hoursOf(c) && hoursText(hoursOf(c)!), c.finished ? 'finished' : 'tap to add its modules'].filter(Boolean).join(', ')}</span>}</span><Icon name="next" size={18} /></button></li> })}</ul>
        <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn btn-soft" onClick={() => open({ kind: 'course', id: null, group: name })}>Add courses</button>{list.length > 1 && <button type="button" className="btn-text" onClick={() => setMoving(true)}>Change the order</button>}</div></>}</section>
      <Fold title="What it is for"><Belongs c={list[0]!} /></Fold>
      <Fold title="Rename or remove"><form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const t = to.trim().replace(/\s+/g, ' '); if (t && t !== name) void run(act.nameProgramme(name, t)).then((ok) => { if (ok) open({ kind: 'programme', name: t }) }) }}><input className="field" aria-label="Name of the programme" maxLength={120} value={to} onChange={(e) => set(e.target.value)} /><div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={!to.trim() || to.trim() === name}>Save</button>{!held && <button type="button" className="btn-text" onClick={() => ask(true)}>Remove it all</button>}</div>{sure && <div className="flex flex-wrap items-center gap-2"><p>Remove this programme and its {counts(list).courses} courses?</p><button type="button" className="btn btn-soft" onClick={() => void run(act.removeProgramme(name)).then((ok) => { if (ok) open(null) })}>Yes, remove it</button><button type="button" className="btn-text" onClick={() => ask(false)}>Keep it</button></div>}</form></Fold>
    </Dialog>
  )
}
/** Which programme a course is in. */
export function InProgramme({ c }: { c: Course }) {
  const { snap } = useBloom(), names = programmes(onTrack(snap.courses, trackOf(c))).map((g) => g.name); if (!names.length) return null
  return <Field label="Part of a programme?"><select className="field" value={c.group ?? ''} onChange={(e) => run(act.putInProgramme(c.id, e.target.value || null))}><option value="">No</option>{names.map((n) => <option key={n}>{n}</option>)}</select></Field>
}
/** What was learnt on a day, in the lists of things done. */
export const sayLearnt = (l: Learnt) => (l.whole ? l.text : `${l.text}, module of ${l.course.name}`)
