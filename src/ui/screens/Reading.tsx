'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { booksOf, type BookYear, CHAPTERS_MAX, chaptersOf, COVER_MAX, coverOf, factsOf, filled, FORMS, genreOf, GENRES, goalOf, goalsFrom, logOf, monthsFrom, onShelf, planned, planOf, readOn, starsOf, typeGoal, yearOf } from '../../core/books.ts'
import { dayWords, fromYmd } from '../../core/dates.ts'
import { byRank, rankIn } from '../../core/order.ts'
import { useArrange } from '../arrange.ts'
import { Arranger } from '../Arranger.tsx'
import { papersNow, passOf } from '../../core/papers.ts'
import type { Item } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Choice, DayBack, Dialog, Field, Fold } from '../parts.tsx'
import { celebrate } from '../Sky.tsx'
import { TopBack } from '../Top.tsx'

const short = (d: string, today: string) => fromYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`, chaps = (n: number) => `${n} ${n === 1 ? 'chapter' : 'chapters'}`, near = (n: number) => Math.round(n)
const TINTS = ['lilac', 'mint', 'butter', 'pink', 'sky', 'peach'], tintOf = (i: Item) => TINTS[[...i.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 6]!

/** Small enough to live inside the book itself, so it is in backups too. */
async function small(f: File): Promise<string | null> {
  try {
    const b = await createImageBitmap(f), c = document.createElement('canvas')
    for (const [side, q] of [[480, .8], [480, .6], [400, .6], [320, .6], [240, .5], [160, .5]] as const) {
      const k = Math.min(1, side / Math.max(b.width, b.height)); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height)
      const url = c.toDataURL('image/jpeg', q); if (url.length <= COVER_MAX) return url
    }
  } catch { /* said below */ }
  return null
}
export function Cover({ i, className }: { i: Item; className: string }) {
  const src = coverOf(i)
  return src ? <img src={src} alt="" className={`flex-none rounded-[10px] object-cover shadow-sm ${className}`} /> : <span aria-hidden="true" className={`grid flex-none place-items-center rounded-[10px] text-2xl ${className}`} style={{ background: `var(--${tintOf(i)})` }}>📖</span>
}
/** A cover, or one made from the title, that fills with colour from the bottom up. */
export function Rising({ i, className, words = true }: { i: Item; className: string; words?: boolean }) {
  const { snap } = useBloom(), src = coverOf(i), up = filled(i, snap.ticks), face = src ? <img src={src} alt="" className="size-full object-cover" /> : <span className="flex size-full flex-col justify-between overflow-hidden p-2 text-left text-[15px] leading-tight font-extrabold text-[#3d2344]" style={{ background: `linear-gradient(160deg, ${PAPER[TINTS.indexOf(tintOf(i))]})` }}><span className="line-clamp-3 break-words hyphens-auto">{words ? i.title : ''}</span><span className="text-2xl leading-none">{i.kind === 'paper' ? '📄' : '📖'}</span></span>
  return <span aria-hidden="true" data-up={Math.round(up * 100)} className={`relative block flex-none overflow-hidden rounded-[8px] bg-card ${up === 1 ? 'shadow-md' : 'outline-1 -outline-offset-1 outline-line/50'} ${className}`} style={{ '--up': `${up * 100}%` } as React.CSSProperties}><span className="absolute inset-0 opacity-30 saturate-50">{face}</span><span className="rising absolute inset-0">{face}</span>{up > 0 && up < 1 && <span className="level absolute inset-x-0 h-[3px] bg-white/90" />}</span>
}
const PAPER = ['#d9c3f0, #b79be0', '#bfe0b6, #93c487', '#fbe0a6, #f3c56c', '#fbc4d6, #f09ab8', '#bcd5f5, #8fb5e8', '#fdd3b0, #f5ae7c']
/** What fills the end of a shelf that has room. */
const Decor = ({ n }: { n: number }) => n % 3 === 0
  ? <svg viewBox="0 0 74 120" className="decor w-[74px]" aria-hidden="true"><g className="sway"><path d="M37 84C34 62 20 54 12 56M37 84c0-26 2-38-2-50M37 84c4-20 16-30 26-28M37 84C30 70 22 74 16 80" stroke="#7fa06f" strokeWidth="3" fill="none" strokeLinecap="round" /><g fill="#a9c597"><ellipse cx="11" cy="55" rx="10" ry="6.5" transform="rotate(20 11 55)" /><ellipse cx="34" cy="28" rx="7" ry="12" /><ellipse cx="63" cy="54" rx="10" ry="6.5" transform="rotate(-24 63 54)" /></g><g fill="#8fb37e"><ellipse cx="24" cy="44" rx="8" ry="5" transform="rotate(48 24 44)" /><ellipse cx="49" cy="46" rx="8" ry="5" transform="rotate(-52 49 46)" /><ellipse cx="15" cy="80" rx="8" ry="5" transform="rotate(-30 15 80)" /></g></g><path d="M18 84h38l-5 36H23z" fill="#f3a3b8" /><rect x="15" y="80" width="44" height="9" rx="4" fill="#ee8fa9" /><path d="M29 102q3 3 6 0M40 102q3 3 6 0" stroke="#6a3f50" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
  : n % 3 === 1
    ? <svg viewBox="0 0 74 120" className="decor w-[74px]" aria-hidden="true"><path d="M8 62 22 18h30l14 44z" fill="#f6b9a4" /><rect x="34" y="60" width="6" height="16" fill="#8a5a48" /><circle cx="37" cy="96" r="23" fill="#fbe9df" /><path d="M16 88q21 7 42 0M14 98q23 8 46 0M19 108q18 6 36 0" stroke="#e0a58f" strokeWidth="2.5" fill="none" /><rect x="22" y="115" width="30" height="5" rx="2.5" fill="#e0a58f" /></svg>
    : <svg viewBox="0 0 74 120" className="decor w-[74px]" aria-hidden="true"><path d="M37 62c-9-9-5-16 0-24 5 8 9 15 0 24z" fill="#fbd98d" /><path d="M37 60c-4-4-2-8 0-11 2 3 4 7 0 11z" fill="#f59f6c" /><path d="M37 60v10" stroke="#6a3f50" strokeWidth="2.5" strokeLinecap="round" /><rect x="16" y="68" width="42" height="52" rx="9" fill="#d9c3f0" /><rect x="22" y="84" width="30" height="20" rx="5" fill="#fff7fb" /><path d="M31 93q6 6 12 0" stroke="#6a3f50" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
/** Books standing on a plank, four at most, with what each is at written on the wood. */
function Plank({ list, n, last, add }: { list: Item[]; n: number; /** The end of this month’s books: there may be room for something nice. */ last: boolean; add?: () => void }) {
  const { snap, open } = useBloom(), room = 4 - list.length - (add ? 1 : 0)
  return (
    <li><ul className="grid grid-cols-4 items-end px-1">{list.map((i) => { const f = factsOf(i, snap.ticks), pass = passOf(snap.ticks, i.id), mark = i.kind === 'paper' ? (pass ? `${pass} of 3` : 'New') : i.state === 'done' ? (f.span ? days(f.span) : 'Done') : f.at ? (f.of ? `${f.at} of ${f.of}` : `Ch. ${f.at}`) : i.state === 'want' ? 'Planned' : 'New', say = i.kind === 'paper' ? `paper, ${pass} of 3 passes` : i.state === 'done' ? `finished${f.span ? ` in ${days(f.span)}` : ''}` : f.at ? `chapter ${f.at}${f.of ? ` of ${f.of}` : ''}` : i.state === 'want' ? 'planned' : 'not started'
      return <li key={i.id} className="min-w-0"><button className="flex w-full flex-col items-center" aria-label={`${i.title}, ${say}${i.fields.form ? `, ${i.fields.form}` : ''}`} onClick={() => open({ kind: 'item', id: i.id })}>{i.fields.form && i.fields.form !== 'Paper' && <span className="mb-1 rounded-full bg-card px-2 text-[15px] leading-snug">{i.fields.form}</span>}<Rising i={i} className="aspect-[2/3] w-[90%] max-w-28" /><span className="plank grid h-8 w-full place-items-center text-[15px] leading-none font-bold whitespace-nowrap">{mark}</span></button></li> })}
      {add && <li className="min-w-0"><button className="flex w-full flex-col items-center" aria-label="Add a book" onClick={add}><span aria-hidden="true" className="grid aspect-[2/3] w-[90%] max-w-28 place-items-center rounded-[8px] border-2 border-dashed border-line text-3xl">+</span><span className="plank grid h-8 w-full place-items-center text-[15px] leading-none font-bold">Add</span></button></li>}
      {room > 0 && <li className="flex flex-col items-end" style={{ gridColumn: `span ${room}` }}><span className="flex w-full justify-end gap-3 pr-1">{last && <Decor n={n} />}{last && room > 1 && <Decor n={n + 1} />}</span><span aria-hidden="true" className="plank h-8 w-full" /></li>}</ul>
      <span aria-hidden="true" className="flex justify-between px-10"><i className="h-4 w-3.5 rounded-b bg-[#7a4a36]" /><i className="h-4 w-3.5 rounded-b bg-[#7a4a36]" /></span></li>
  )
}
function Shelves({ list, n = 0, add }: { list: Item[]; n?: number; add?: () => void }) {
  const rows = Array.from({ length: Math.max(1, Math.ceil((list.length + (add ? 1 : 0)) / 4)) }, (_, r) => list.slice(r * 4, r * 4 + 4))
  return <ul className="mt-2 flex flex-col gap-3">{rows.map((l, r) => <Plank key={r} list={l} n={n + r} last={r === rows.length - 1} add={r === rows.length - 1 ? add : undefined} />)}</ul>
}
export const monthName = (m: string, here: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]}${m.slice(0, 4) === here ? '' : ` ${m.slice(0, 4)}`}`
/** On Today: this month’s books. Tapping one logs a chapter, and its colour rises. */
export function MonthShelf() {
  const { snap, today, go } = useBloom(), month = today.slice(0, 7), here = [...onShelf(snap.items, month, true), ...papersNow(snap.items)], hoped = planned(snap.items, today).get(month) ?? [], some = hoped.slice(0, Math.max(0, 7 - here.length)), more = hoped.length - some.length
  return <section aria-labelledby="month-shelf"><div className="flex items-center justify-between gap-2"><h2 id="month-shelf" className="text-xl">{monthName(month, today.slice(0, 4))} bookshelf</h2><button className="btn-text -mr-2.5" onClick={() => go('life', 'reading')}>All books</button></div><Shelves list={[...here, ...some]} n={Number(month.slice(5)) - 1} add={() => go('life', 'new-book')} />{more > 0 && <button className="btn-text -ml-2.5" onClick={() => go('life', 'reading')}>{more} more planned</button>}</section>
}
const PickGenre = ({ value, onPick }: { value: string; onPick: (v: string) => void }) => <Choice label="What kind of book?" value={value} options={GENRES.map((x) => ({ value: x as string, label: x }))} onPick={(v) => onPick(v === value ? '' : v)} />
/** A month to read it in, or any time. */
export function PickMonth({ value, onPick }: { value: string; onPick: (m: string) => void }) {
  const { today } = useBloom(), list = monthsFrom(today), here = today.slice(0, 4)
  return <Field label="Which month would you like to read it?"><select className="field" value={value} onChange={(e) => onPick(e.target.value)}><option value="">Any time</option>{(value && !list.includes(value) ? [...list, value] : list).map((m) => <option key={m} value={m}>{monthName(m, here)}</option>)}</select></Field>
}
function PickCover({ cover, onPick }: { cover: string | null; onPick: (url: string) => void }) {
  const [said, say] = useState(''), [busy, setBusy] = useState(false)
  const take = async (f: File | undefined) => { if (!f) return; say(''); setBusy(true); const url = await small(f); setBusy(false); if (url) onPick(url); else say('That picture can’t be opened here. A screenshot of the cover works too.') }
  return (
    <div className="flex items-center gap-3">{cover && <img src={cover} alt="The cover" className="h-24 w-16 flex-none rounded-[10px] object-cover" />}
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><label className="btn btn-soft inline-flex cursor-pointer items-center focus-within:outline-3 focus-within:outline-offset-2">{busy ? 'One moment…' : cover ? 'Change the cover' : 'Add a cover'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} /></label>{cover && <button type="button" className="btn-text" onClick={() => onPick('')}>Remove</button>}</div>
        <p role="status" className="mt-1 text-[15px] text-soft">{said || (cover ? '' : 'A photo or a screenshot. It’s saved in your backups.')}</p></div></div>
  )
}
const Stars = ({ n }: { n: number }) => <span role="img" aria-label={`${n} out of 5 stars`} className="text-[17px] tracking-tight text-accent">{'★'.repeat(n)}<span className="opacity-35">{'★'.repeat(5 - n)}</span></span>

/** How long it has taken so far, in words. */
function Took({ i }: { i: Item }) {
  const { snap, today } = useBloom(), f = factsOf(i, snap.ticks)
  const text = i.state === 'done' ? [f.days && `read on ${days(f.days)}`, f.span && `${days(f.span)} from start to finish`] : [f.days && (f.days === 1 && f.from === logOf(snap.ticks, i.id)[0]!.date ? `Started ${dayWords(f.from, today)}` : `Read on ${days(f.days)}${f.from ? ` since ${short(f.from, today)}` : ''}`), f.left && `about ${f.left} more reading ${f.left === 1 ? 'day' : 'days'}`]
  const line = [i.state === 'done' && f.of && chaps(f.of), ...text].filter(Boolean).join(', '); return line ? <p className="text-[15px] text-soft">{line[0]!.toUpperCase() + line.slice(1)}</p> : null
}
const Where = ({ i }: { i: Item }) => {
  const { snap } = useBloom(), { at, of } = factsOf(i, snap.ticks)
  return <><p>{at ? `Chapter ${at}${of ? ` of ${of}` : ''}` : of ? chaps(of) : 'Not started yet'}</p>{of && <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, ((at ?? 0) / of) * 100)}%` }} /></div>}</>
}
/** The one thing to do each day: the chapter they stopped at. */
function LogIt({ i, date }: { i: Item; date: string }) {
  const { snap, today } = useBloom(), log = logOf(snap.ticks, i.id), had = log.find((l) => l.date === date)?.n ?? null, before = log.filter((l) => l.date < date).at(-1)?.n ?? 0, max = chaptersOf(i) ?? CHAPTERS_MAX, first = String(had ?? Math.min(max, before + 1)), [n, set] = useState(first), ok = /^\d+$/.test(n) && Number(n) >= 1 && Number(n) <= max, step = (by: number) => set(String(Math.min(max, Math.max(1, (Number(n) || 0) + by))))
  useEffect(() => set(first), [first])
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (ok) void run(act.logChapter(i.id, Number(n), date)) }}>
      <p className="font-title text-lg">Which chapter did you stop at{date === today ? '' : ` ${dayWords(date, today)}`}?</p>
      <div className="flex items-center gap-2"><button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One chapter less" disabled={!ok || Number(n) <= 1} onClick={() => step(-1)}>−</button><input className="field w-16! flex-none px-1! text-center" inputMode="numeric" maxLength={3} aria-label={`Chapter: ${i.title}`} value={n} onFocus={(e) => e.target.select()} onChange={(e) => set(e.target.value.trim())} /><button type="button" className="btn btn-soft w-12 flex-none px-0 text-2xl" aria-label="One chapter more" disabled={Number(n) >= max} onClick={() => step(1)}>+</button>
        <button className={`btn min-w-0 flex-1 px-2 ${had !== null && had === Number(n) ? 'btn-on' : 'btn-main'}`} disabled={!ok}>{had === null ? 'Log it' : had === Number(n) ? 'Logged' : 'Change it'}</button></div>
      {!ok && n !== '' && <p role="status" className="text-[15px] text-soft">{max < CHAPTERS_MAX ? `A number from 1 to ${max}.` : 'A number, please.'}</p>}
    </form>
  )
}
const finish = (i: Item, date: string) => void run(act.finishBook(i.id, date)).then((ok) => { if (ok) celebrate(true) })
function NowCard({ i }: { i: Item }) {
  const { snap, today, open } = useBloom(), { at, of } = factsOf(i, snap.ticks), last = logOf(snap.ticks, i.id).at(-1), show = () => open({ kind: 'item', id: i.id })
  return (
    <li className="card flex flex-col gap-3.5">
      <div className="flex items-start gap-3.5"><Rising i={i} words={false} className="h-32 w-[86px]" /><div className="flex min-w-0 flex-1 flex-col gap-1.5"><button className="flex min-h-11 w-full items-center justify-between gap-2 text-left" onClick={show}><span className="min-w-0"><span className="block font-title text-xl leading-tight break-words">{i.title}</span>{i.fields.author && <span className="block text-[15px] text-soft">{i.fields.author}</span>}</span><Icon name="next" size={20} /></button><Where i={i} /><Took i={i} /></div></div>
      {of && at && at >= of ? <div className="flex flex-col gap-2"><p>That’s the last chapter. Is the book finished?</p><button className="btn btn-main" onClick={() => finish(i, last!.date)}>Yes, finished {dayWords(last!.date, today)}</button></div> : <LogIt i={i} date={today} />}
      <button className="btn-text -my-1.5 self-start -ml-2.5" aria-label={`More about ${i.title}`} onClick={show}>Another day, or finished</button>
    </li>
  )
}

/** Only the name is needed. */
function NewBook({ onDone }: { onDone: () => void }) {
  const { today } = useBloom(), [title, setTitle] = useState(''), [author, setAuthor] = useState(''), [n, setN] = useState(''), [cover, setCover] = useState(''), [state, setState] = useState('now'), [form, setForm] = useState(''), [ended, setEnded] = useState<string | null>(null), [plan, setPlan] = useState(''), [genre, setGenre] = useState(''), busy = useRef(false)
  const save = async () => { if (!title.trim() || busy.current) return; busy.current = true; const ok = await run(act.addBook({ title, author, chapters: Number(n) || null, cover, form, genre, ...(ended && { ended }), ...(state === 'want' && plan && { plan }) }, state)); busy.current = false; if (ok) onDone() }
  return (
    <form aria-label="Add a book" className="card flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <Field label="Which book?"><input className="field" required autoFocus maxLength={300} placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="grid grid-cols-[1fr_auto] gap-3"><Field label="Author"><input className="field" maxLength={200} placeholder="Optional" value={author} onChange={(e) => setAuthor(e.target.value)} /></Field><Field label="Chapters"><input className="field w-24!" inputMode="numeric" maxLength={3} placeholder="20" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ''))} /></Field></div>
      <PickCover cover={cover || null} onPick={setCover} />
      <Choice label="Where are you with it?" value={state} options={[{ value: 'now', label: 'Reading now' }, { value: 'want', label: 'Up next' }, { value: 'done', label: 'Finished' }]} onPick={setState} />
      <PickGenre value={genre} onPick={setGenre} />
      {state === 'want' && <PickMonth value={plan} onPick={setPlan} />}
      {state === 'done' && <DayBack label="When did you finish?" value={ended} onPick={setEnded} />}
      <Choice label="How?" value={form} options={FORMS.map((x) => ({ value: x, label: x }))} onPick={(v) => setForm(v === form ? '' : v)} />
      <div className="flex gap-2"><button className="btn btn-main" disabled={!title.trim()}>Add the book</button><button type="button" className="btn-text" onClick={onDone}>Never mind</button></div>
      {state === 'done' && !ended && <p className="text-[15px] text-soft">Without a day it still goes on your shelf, but not into a year.</p>}
    </form>
  )
}

/** Books and papers are read differently, and found in the same place. */
export const BooksOrPapers = ({ at }: { at: 'reading' | 'read-papers' }) => <nav aria-label="What you read" className="flex rounded-full bg-rest p-1">{([['reading', 'Books'], ['read-papers', 'Research papers']] as const).map(([id, name]) => <a key={id} href={`#life/${id}`} aria-current={at === id ? 'page' : undefined} className={`flex min-h-11 flex-1 items-center justify-center rounded-full px-2 text-center leading-tight ${at === id ? 'bg-card font-extrabold shadow-sm' : ''}`}>{name}</a>)}</nav>
export function Reading() {
  const { snap, today, open, go, part } = useBloom(), now = booksOf(snap.items, 'now').sort((a, b) => a.createdAt - b.createdAt), next = booksOf(snap.items, 'want').sort((a, b) => a.createdAt - b.createdAt), done = booksOf(snap.items, 'done').sort((a, b) => (b.fields.ended ?? '').localeCompare(a.fields.ended ?? '')), rest = booksOf(snap.items, 'rest'), here = today.slice(0, 4), months = [...new Set(done.flatMap((i) => i.fields.ended?.slice(0, 7) ?? []))], undated = done.filter((i) => !i.fields.ended), ahead = planned(snap.items, today), this7 = today.slice(0, 7), soon = byRank([...(ahead.get(this7) ?? []), ...next.filter((i) => !planOf(i, today))], rankIn), [moving, setMoving] = useState(false), a = useArrange(soon.map((i) => i.id), (ids) => run(act.orderItems(ids))), waits = new Map(soon.map((i) => [i.id, i])), later = [...ahead].filter(([m]) => m !== this7), none = !now.length && !next.length && !done.length && !rest.length, [adding, setAdding] = useState(part === 'new-book'), [all, setAll] = useState(false)
  return (
    <>
      <TopBack title="Books" to="life" label="My Life" />
      <BooksOrPapers at="reading" />
      {none && !adding && <p className="text-center">Add what you’re reading, then log the chapter you stop at. Bloom works out how many days a book takes you.</p>}
      {now.length > 0 && <section aria-labelledby="now-reading"><h2 id="now-reading" className="text-xl">Reading now</h2><ul className="mt-2 flex flex-col gap-3">{now.map((i) => <NowCard key={i.id} i={i} />)}</ul></section>}
      {adding ? <NewBook onDone={() => { setAdding(false); if (part === 'new-book') go('life', 'reading') }} /> : <button className={`btn ${now.length ? 'btn-soft' : 'btn-main'}`} onClick={() => setAdding(true)}>Add a book</button>}
      {soon.length > 0 && <section aria-labelledby="next-reading"><h2 id="next-reading" className="text-xl">Up next</h2>{moving && soon.length > 1 ? <Arranger what="book" list={soon.map((i) => ({ id: i.id, name: i.title }))} save={act.orderItems} usual={soon.some((i) => i.fields.rank) ? () => act.orderItems(soon.map((i) => i.id), true) : undefined} done={() => setMoving(false)} /> : <><ul {...a.bind} className="movable card mt-2 divide-y divide-hair py-1">{a.ids.flatMap((id) => waits.get(id) ?? []).map((i) => <li key={i.id} data-move={i.id} className="flex items-center gap-3 py-2"><button className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => open({ kind: 'item', id: i.id })}><Cover i={i} className="h-16 w-11" /><span className="min-w-0"><span className="block font-extrabold break-words">{i.title}</span>{i.fields.author && <span className="block text-[15px] text-soft">{i.fields.author}</span>}{planOf(i, today) && <span className="block text-[15px] text-soft">For {monthName(this7, here)}</span>}</span></button><button className="btn btn-soft flex-none" aria-label={`Start ${i.title}`} onClick={() => run(act.setBookState(i.id, 'now'))}>Start</button></li>)}</ul>{soon.length > 1 && <button className="btn-text -ml-2.5" onClick={() => setMoving(true)}>Change the order</button>}</>}</section>}
      {later.map(([m, list], k) => <section key={m} aria-label={`Planned for ${monthName(m, here)}`}><h2 className="text-xl">Planned for {monthName(m, here)}</h2><Shelves list={list} n={k + 1} /></section>)}
      {!none && <InYear />}
      {months.slice(0, all ? undefined : 4).map((m, k) => <section key={m} aria-label={`${monthName(m, here)} shelf`}><h2 className="text-xl">{monthName(m, here)}</h2><Shelves list={onShelf(snap.items, m)} n={k} /></section>)}
      {!all && months.length > 4 && <button className="btn-text -ml-2.5 self-start" onClick={() => setAll(true)}>Show {months.length - 4} more {months.length === 5 ? 'month' : 'months'}</button>}
      {undated.length > 0 && <section aria-label="Read before"><h2 className="text-xl">Read before</h2><Shelves list={undated} n={2} /></section>}
      {rest.length > 0 && <Fold title={`Put down (${rest.length})`}><p className="text-[15px] text-soft">Not every book is for you. You can pick one up again any time.</p><ul className="divide-y divide-hair">{rest.map((i) => <li key={i.id}><button className="min-h-12 w-full text-left break-words" onClick={() => open({ kind: 'item', id: i.id })}>{i.title}</button></li>)}</ul></Fold>}
    </>
  )
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
type GoalKey = 'all' | (typeof GENRES)[number]
const GOALS: [GoalKey, string][] = [['Fiction', 'Fiction'], ['Non-fiction', 'Non-fiction'], ['all', 'All books']]
function InYear() {
  const { snap, today } = useBloom(), here = today.slice(0, 4), years = [...new Set([here, ...booksOf(snap.items, 'done').flatMap((i) => i.fields.ended?.slice(0, 4) ?? [])])].sort(), [year, setYear] = useState(here), at = years.indexOf(year), y = yearOf(snap, year), goal = goalOf(snap.prefs.books, year), [edit, setEdit] = useState<Record<GoalKey, string> | null>(null), n = y.list.length, goalFor = (k: GoalKey) => (k === 'all' ? goal : snap.prefs.books?.[`${year}/${k}`] ?? null), any = GOALS.some(([k]) => goalFor(k))
  return (
    <section aria-labelledby="in-year" className="card flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2"><h2 id="in-year" className="text-xl">My {year} in books</h2>{years.length > 1 && <div className="flex flex-none"><button className="btn-text min-w-11 text-xl" aria-label="The year before" disabled={at <= 0} onClick={() => setYear(years[at - 1]!)}>‹</button><button className="btn-text min-w-11 text-xl" aria-label="The year after" disabled={at >= years.length - 1} onClick={() => setYear(years[at + 1]!)}>›</button></div>}</div>
      <div><p><span className="font-title text-4xl leading-none">{n}</span> {goal ? `of ${goal} books` : n === 1 ? 'book read' : 'books read'}</p>{goal && <div aria-hidden="true" className="mt-2 h-3 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (n / goal) * 100)}%` }} /></div>}{goal && n >= goal && <p className="mt-1.5">You got there{n > goal ? `, and ${n - goal} more` : ''}.</p>}</div>
      <ul className="grid grid-cols-2 gap-2.5">{y.genres.map((g, k) => { const of = goalFor(g.name as GoalKey); return <li key={g.name} className="flex flex-col justify-between gap-2 rounded-[18px] p-3" style={{ background: `var(--${k ? 'mint' : 'lilac'})` }}><p>{g.name}<span className="block"><b className="font-title text-2xl leading-none">{g.n}</b>{of ? ` of ${of}` : ''}</span></p>{of && <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (g.n / of) * 100)}%` }} /></div>}</li> })}</ul>
      {y.unmarked > 0 && <p className="text-[15px] text-soft">{y.unmarked === 1 ? 'One finished book has no kind yet.' : `${y.unmarked} finished books have no kind yet.`} Tap it on its shelf to choose one, if you like.</p>}
      {n > 0 && <div><p className="sr-only">{y.months.flatMap((l, m) => (l.length ? `${MONTHS[m]}: ${l.length}` : [])).join(', ')}</p><div aria-hidden="true" className="grid h-28 grid-cols-12 items-end gap-1">{y.months.map((l, m) => <div key={m} className="flex flex-col items-stretch gap-[3px]">{l.slice(0, 9).map((i) => <i key={i.id} className="h-2 rounded-[3px]" style={{ background: `color-mix(in srgb, var(--${tintOf(i)}) 55%, var(--accent))` }} />)}<span className="text-center text-[15px] leading-tight text-soft">{MONTHS[m]![0]}</span></div>)}</div></div>}
      {y.span !== null && <p>A book takes you <b className="font-extrabold">{days(near(y.span))}</b> from start to finish, on average.</p>}
      {y.days !== null && y.chapters !== null && <p>About <b className="font-extrabold">{days(Math.max(1, near(y.days)))} of reading</b> for a book of {chaps(near(y.chapters))}.</p>}
      <More y={y} />
      {edit ? <form aria-label={`Goals for ${year}`} className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(act.setBookGoals(year, goalsFrom(edit))).then((ok) => { if (ok) setEdit(null) }) }}><p>How many would you like to read in {year}? Fill in any, or none. Fiction and non-fiction add up by themselves.</p><div className="grid grid-cols-3 items-end gap-2.5">{GOALS.map(([k, label], x) => <Field key={k} label={label}><input className="field" autoFocus={!x} inputMode="numeric" maxLength={3} value={edit[k]} onChange={(e) => setEdit(typeGoal(edit, k, e.target.value))} /></Field>)}</div><div className="flex gap-2"><button className="btn btn-main">Save</button><button type="button" className="btn-text" onClick={() => setEdit(null)}>Never mind</button></div></form>
        : year === here && <button className="btn-text -my-1.5 -ml-2.5 self-start" onClick={() => setEdit(Object.fromEntries(GOALS.map(([k]) => [k, String(goalFor(k) ?? '')])) as Record<GoalKey, string>)}>{any ? 'Change the goals' : 'Set a goal, if you like'}</button>}
    </section>
  )
}
function More({ y }: { y: BookYear }) {
  const rows = [y.stars !== null && ['Average rating', `${y.stars.toFixed(1)} out of 5`], y.author && ['Most read author', `${y.author.name}, ${y.author.n} books`], y.longest && ['Longest book', `${y.longest.book.title}, ${chaps(y.longest.n)}`], y.forms.length > 0 && ['How you read', y.forms.map((f) => `${f.name} ${f.n}`).join(', ')]].filter((r): r is string[] => !!r)
  return rows.length ? <Fold plain title="More about this year"><dl className="flex flex-col gap-2.5">{rows.map(([k, v]) => <div key={k}><dt className="text-[15px] text-soft">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl></Fold> : null
}

/** One book: log any day, finish it, and everything known about it. */
export function BookSheet({ i }: { i: Item }) {
  const { snap, today, open } = useBloom(), [date, setDate] = useState(today), [ending, setEnding] = useState(false), log = logOf(snap.ticks, i.id), done = i.state === 'done', stars = starsOf(i), f = factsOf(i, snap.ticks)
  const [t, setT] = useState({ title: i.title, author: i.fields.author ?? '', chapters: i.fields.chapters ?? '', body: i.body }), now = useRef(t), dirty = useRef(false)
  const set = (p: Partial<typeof t>) => { now.current = { ...now.current, ...p }; dirty.current = true; setT(now.current) }
  const flush = async () => { if (!dirty.current) return true; dirty.current = false; const x = now.current, ok = await run(act.editBook(i.id, { title: x.title, author: x.author, chapters: Number(x.chapters) || null, body: x.body })); if (!ok) dirty.current = true; return ok }
  const leave = useRef(flush); leave.current = flush
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') void leave.current() }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); void leave.current() } }, [])
  return (
    <Dialog title="Book" onClose={() => void flush().then((ok) => ok && open(null))}>
      <div className="flex items-center gap-4"><Rising i={i} words={false} className="h-36 w-24" /><div className="flex min-w-0 flex-1 flex-col gap-1.5"><p className="font-title text-xl leading-tight break-words">{i.title}</p>{i.fields.author && <p className="text-[15px] text-soft">{i.fields.author}</p>}{done ? <p>Finished{f.to ? ` ${dayWords(f.to, today)}` : ''}</p> : <Where i={i} />}<Took i={i} /></div></div>
      {i.state === 'want' && <PickMonth value={planOf(i, today) ?? ''} onPick={(plan) => void run(act.editBook(i.id, { plan }))} />}
      {!done && <div className="card flex flex-col gap-4"><LogIt key={date} i={i} date={date} /><DayBack label="Which day?" value={date} onPick={setDate} /></div>}
      {done || ending ? <DayBack label="When did you finish?" value={f.to} onPick={(d) => { setEnding(false); if (done) void run(act.finishBook(i.id, d)); else finish(i, d) }} /> : <div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => setEnding(true)}>I finished it</button>{i.state === 'now' && <button className="btn btn-soft" onClick={() => run(act.setBookState(i.id, 'rest'))}>Put it down</button>}{i.state !== 'now' && <button className="btn btn-soft" onClick={() => run(act.setBookState(i.id, 'now'))}>{i.state === 'rest' ? 'Pick it up again' : 'Start reading'}</button>}</div>}
      {done && <fieldset><legend className="mb-1.5 font-title text-lg">How was it?</legend><div className="flex">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={stars === n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} className={`grid size-12 place-items-center text-[30px] leading-none text-accent ${n <= (stars ?? 0) ? '' : 'opacity-35'}`} onClick={() => run(act.editBook(i.id, { stars: stars === n ? null : n }))}>★</button>)}</div></fieldset>}
      <PickGenre value={genreOf(i) ?? ''} onPick={(genre) => void run(act.editBook(i.id, { genre }))} />
      <Field label="What I took from it"><textarea className="field max-h-80 [field-sizing:content]" rows={2} maxLength={50_000} placeholder="A line is plenty" value={t.body} onChange={(e) => set({ body: e.target.value })} onBlur={() => void flush()} /></Field>
      {log.length > 0 && <Fold title={`Reading days (${log.length})`}><ul className="divide-y divide-hair">{log.map((l, k) => ({ ...l, more: k ? l.n - log[k - 1]!.n : 0 })).reverse().map((l) => <li key={l.date} className="flex min-h-12 items-center justify-between gap-3"><span className="min-w-0"><b className="font-extrabold">{short(l.date, today)}</b>: stopped at chapter {l.n}{l.more > 1 && <span className="text-soft"> ({l.more} on)</span>}</span><button className="btn-text flex-none" aria-label={`Remove ${short(l.date, today)}`} onClick={() => run(act.dropLog(i.id, l.date))}>Remove</button></li>)}</ul></Fold>}
      <Fold title="About the book" open={!i.fields.chapters && !done}>
        <div className="grid grid-cols-[1fr_auto] gap-3"><Field label="Author"><input className="field" maxLength={200} value={t.author} onChange={(e) => set({ author: e.target.value })} onBlur={() => void flush()} /></Field><Field label="Chapters"><input className="field w-24!" inputMode="numeric" maxLength={3} value={t.chapters} onChange={(e) => set({ chapters: e.target.value.replace(/\D/g, '') })} onBlur={() => void flush()} /></Field></div>
        <Field label="Title"><input className="field" maxLength={300} value={t.title} onChange={(e) => set({ title: e.target.value })} onBlur={() => void flush()} /></Field>
        <PickCover cover={coverOf(i)} onPick={(cover) => void run(act.editBook(i.id, { cover }))} />
        <Choice label="How are you reading it?" value={i.fields.form ?? ''} options={FORMS.map((x) => ({ value: x, label: x }))} onPick={(v) => void run(act.editBook(i.id, { form: v === i.fields.form ? '' : v }))} />
        <DayBack label="Started" value={f.from} onPick={(began) => void run(act.editBook(i.id, { began }))} />{log[0] && f.from === log[0].date && <p className="text-[15px] text-soft">Your first logged day, unless you started earlier.</p>}
        {done && <button className="btn btn-soft self-start" onClick={() => run(act.setBookState(i.id, 'now'))}>I’m still reading it</button>}{!done && i.state !== 'want' && <button className="btn btn-soft self-start" onClick={() => run(act.setBookState(i.id, 'want'))}>Move to up next</button>}
        <button className="btn-text -ml-2.5 self-start" onClick={() => { dirty.current = false; void run(act.removeItem(i.id)).then((ok) => { if (ok) open(null) }) }}>Delete this book</button>
      </Fold>
    </Dialog>
  )
}
/** On a reading habit: the book they are in, so one log does for both. */
export function FromBook({ date }: { date: string }) {
  const { snap, go } = useBloom(), read = readOn(snap, date).filter((r) => r.n !== null), now = booksOf(snap.items, 'now')[0]
  return <button className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-[15px]" onClick={() => go('life', 'reading')}><span className="min-w-0 break-words">{read.length ? `${read[0]!.book.title}: chapter ${read[0]!.n} logged` : now ? `Log a chapter of ${now.title}` : 'Log a book by chapter'}</span><Icon name="next" size={18} /></button>
}
