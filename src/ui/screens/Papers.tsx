'use client'
import { useRef, useState } from 'react'
import { useArrange } from '../arrange.ts'
import { Arranger } from '../Arranger.tsx'
import * as act from '../../core/actions.ts'
import { cleanDoi } from '../../core/cite.ts'
import { dayWords } from '../../core/dates.ts'
import { hopedFor, isRead, papersNow, papersRead, type Pass, passDay, PASSES, passOf, upNext } from '../../core/papers.ts'
import type { Item } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Choice, DayBack, Field, Fold } from '../parts.tsx'
import { celebrate } from '../Sky.tsx'
import { TopBack } from '../Top.tsx'
import { BooksOrPapers, monthName, PickMonth, Rising } from './Reading.tsx'
import { lookUp } from './Research.tsx'

/** First family name and year, as people say it. */
const who = (i: Item) => { const all = (i.fields.authors ?? '').split(';').map((x) => x.split(',')[0]!.trim()).filter(Boolean); return [all[0] && (all.length > 2 ? `${all[0]} and others` : all.join(' and ')), i.fields.year].filter(Boolean).join(', ') }
const dayOf = (d: string, today: string) => dayWords(d, today).replace(/^on /, '')
const log = (i: Item, pass: number | null, date?: string) => void run(act.logPass(i.id, pass, date)).then((ok) => { if (ok && pass === 3) celebrate() })
const Look = ({ p }: { p: Pass }) => <ul className="list-disc pl-5 text-[15px] marker:text-accent">{p.look.map((x) => <li key={x}>{x}</li>)}</ul>

function NowCard({ i, first }: { i: Item; first: boolean }) {
  const { snap, today, open } = useBloom(), done = passOf(snap.ticks, i.id), p = PASSES[done], show = () => open({ kind: 'item', id: i.id }), some = snap.ticks.some((t) => t.itemId === i.id && t.date === today)
  return (
    <li className="card flex flex-col gap-3.5">
      <div className="flex items-start gap-3.5"><Rising i={i} words={false} className="h-28 w-[76px]" /><div className="flex min-w-0 flex-1 flex-col gap-1.5"><button className="flex min-h-11 w-full items-center justify-between gap-2 text-left" onClick={show}><span className="min-w-0"><span className="line-clamp-4 font-title text-lg leading-tight break-words">{i.title}</span>{who(i) && <span className="block text-[15px] text-soft">{who(i)}</span>}</span><Icon name="next" size={20} /></button><p className="text-[15px]">{done === 0 ? 'Three small passes' : `${done} of 3 passes done`}</p></div></div>
      {p ? <><div className="flex flex-col gap-1.5"><p className="font-title text-lg">{p.name}<span className="block font-body text-[15px] font-normal text-soft">{p.time}</span></p>{first && <Look p={p} />}</div>
        <div className="flex flex-wrap gap-2"><button className="btn btn-main" aria-label={`${p.did} ${i.title}`} onClick={() => log(i, p.n)}>{p.n === 1 ? 'I’ve skimmed it' : p.n === 2 ? 'I’ve read it' : 'I’ve dug in'}</button><button className={`btn ${some ? 'btn-on' : 'btn-soft'}`} aria-label={some ? `Some of ${i.title} is logged today` : `Read some of ${i.title} today`} onClick={() => (some ? show() : log(i, null))}>{some ? 'Logged today' : 'Some of it, today'}</button></div></> : null}
      <div className="-my-1.5 flex flex-wrap justify-between"><button className="btn-text -ml-2.5" aria-label={`Notes on ${i.title}`} onClick={show}>{done ? 'Short notes' : 'Notes and details'}</button>{done > 0 && <button className="btn-text -mr-2.5" aria-label={`That’s enough of ${i.title}`} onClick={() => run(act.paperRead(i.id))}>That’s enough</button>}</div>
    </li>
  )
}
/** One box takes a title, a DOI or a doi.org link. */
function NewPaper({ onDone }: { onDone: () => void }) {
  const { open } = useBloom(), [text, set] = useState(''), [state, setState] = useState<'now' | 'toread'>('now'), [plan, setPlan] = useState(''), [said, say] = useState(''), [wait, setWait] = useState(false), busy = useRef(false), doi = cleanDoi(text)
  const save = async () => {
    if (!text.trim() || busy.current) return; busy.current = true; setWait(true); say(doi ? 'Looking it up' : '')
    try {
      const s = doi ? await lookUp(text) : { title: text, fields: {} }; if (typeof s === 'string') { say(s); return }
      let got: { item: Item; had: boolean } | null = null; const ok = await run(act.addPaper(s, state, state === 'toread' ? plan : '').then((r) => { got = r })); say(''); if (ok && got) { const r = got as { item: Item; had: boolean }; onDone(); if (r.had) open({ kind: 'item', id: r.item.id }) }
    } finally { busy.current = false; setWait(false) }
  }
  return (
    <form aria-label="Add a paper" className="card flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <div><Field label="Which paper?"><input className="field" required autoFocus maxLength={500} placeholder="Title or DOI" autoCapitalize="off" value={text} onChange={(e) => { set(e.target.value); say('') }} /></Field>
        <p role="status" className="mt-1.5 text-[15px] text-soft">{said || (doi ? 'Bloom sends only this DOI to Crossref, a free public library service, and fills in the rest.' : 'With a DOI, Bloom can fill in the title, authors and year.')}</p></div>
      <Choice label="When?" value={state} options={[{ value: 'now', label: 'Reading now' }, { value: 'toread', label: 'Up next' }]} onPick={setState} />
      {state === 'toread' && <PickMonth value={plan} onPick={setPlan} />}
      <div className="flex gap-2"><button className="btn btn-main" disabled={!text.trim() || wait}>{doi ? 'Look it up and add' : 'Add the paper'}</button><button type="button" className="btn-text" onClick={onDone}>Never mind</button></div>
    </form>
  )
}

export function Papers() {
  const { snap, today, open } = useBloom(), here = today.slice(0, 4), now = papersNow(snap.items), next = upNext(snap.items, today), read = papersRead(snap), year = read.filter((r) => r.day?.startsWith(here)).length, [adding, setAdding] = useState(false), [more, setMore] = useState(8), [past, setPast] = useState(8), show = (id: string) => open({ kind: 'item', id }), [moving, setMoving] = useState(false), seen = next.slice(0, more), a = useArrange(seen.map((x) => x.i.id), (ids) => run(act.orderItems([...ids, ...next.slice(more).map((x) => x.i.id)]))), waits = new Map(seen.map((x) => [x.i.id, x]))
  return (
    <>
      <TopBack title="Research papers" to="life" label="My Life" />
      <BooksOrPapers at="read-papers" />
      {!now.length && !next.length && !read.length && !adding && <p className="text-center">A paper is easier in small passes: skim it, read it, and dig in only if it matters. Each pass counts.</p>}
      {now.length > 0 && <section aria-labelledby="papers-now"><h2 id="papers-now" className="text-xl">Reading now</h2><ul className="mt-2 flex flex-col gap-3">{now.map((i, n) => <NowCard key={i.id} i={i} first={!n} />)}</ul></section>}
      {adding ? <NewPaper onDone={() => setAdding(false)} /> : <button className={`btn ${now.length ? 'btn-soft' : 'btn-main'}`} onClick={() => setAdding(true)}>Add a paper</button>}
      {next.length > 0 && <section aria-labelledby="papers-next"><h2 id="papers-next" className="text-xl">Up next</h2>{moving && next.length > 1 ? <Arranger what="paper" list={next.map(({ i }) => ({ id: i.id, name: i.title }))} save={act.orderItems} usual={next.some(({ i }) => i.fields.rank) ? () => act.orderItems(next.map(({ i }) => i.id), true) : undefined} done={() => setMoving(false)} /> : <><ul {...a.bind} className="movable card mt-2 divide-y divide-hair py-1">{a.ids.flatMap((id) => waits.get(id) ?? []).map(({ i, month }) => <li key={i.id} data-move={i.id} className="flex items-center gap-3 py-2"><button className="min-h-12 min-w-0 flex-1 text-left" onClick={() => show(i.id)}><span className="line-clamp-3 font-extrabold break-words">{i.title}</span>{(month || who(i)) && <span className="block text-[15px] text-soft">{[month && `For ${monthName(month, here)}`, who(i)].filter(Boolean).join('. ')}</span>}</button><button className="btn btn-soft flex-none" aria-label={`Start ${i.title}`} onClick={() => run(act.editItem(i.id, { state: 'now' }))}>Start</button></li>)}</ul>{next.length > more && <button className="btn-text -ml-2.5" onClick={() => setMore(more + 40)}>Show more of {next.length}</button>}{next.length > 1 && <button className="btn-text -ml-2.5" onClick={() => setMoving(true)}>Change the order</button>}</>}</section>}
      {read.length > 0 && <section aria-labelledby="papers-read"><div className="flex items-baseline justify-between gap-3"><h2 id="papers-read" className="text-xl">Read</h2>{year > 0 && <p className="text-[15px] text-soft">{year} in {here}</p>}</div><ul className="card mt-2 divide-y divide-hair py-1">{read.slice(0, past).map(({ i, day }) => <li key={i.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => show(i.id)}><span className="min-w-0"><span className="line-clamp-2 break-words">{i.title}</span>{i.fields.finding && <span className="line-clamp-2 text-[15px] break-words text-soft">{i.fields.finding}</span>}</span>{day && <span className="flex-none text-[15px] text-soft">{dayOf(day, today)}</span>}</button></li>)}</ul>{read.length > past && <button className="btn-text -ml-2.5" onClick={() => setPast(past + 40)}>Show more of {read.length}</button>}</section>}
      {(now.length > 0 || next.length > 0 || read.length > 0) && <a href="#life/research" className="btn btn-soft flex items-center justify-center">Compare them, and make a reference list</a>}
      <Fold title="Why three passes?"><p>It is how one researcher, S. Keshav, describes reading papers in “How to Read a Paper”. It hasn’t been tested in a study, and it may not suit every field.</p><p>Bloom uses it because each pass has an end, and stopping after the first is a good result: most papers only need a skim.</p></Fold>
    </>
  )
}
/** In the paper itself: the passes, on any day, each with its short questions. What is written goes into the comparison table. */
export function Passes({ i, fields, set, flush }: { i: Item; fields: Record<string, string>; set: (p: Record<string, string>) => void; flush: () => void }) {
  const { snap, today } = useBloom(), done = passOf(snap.ticks, i.id), [at, look] = useState(Math.min(3, done + 1)), [date, setDate] = useState(today), wait = i.state === 'new' || i.state === 'toread', some = snap.ticks.find((t) => t.itemId === i.id && t.date === date)
  return (
    <section aria-label="Passes" className="flex flex-col gap-4">
      {wait && <PickMonth value={hopedFor(fields.plan, today) ?? ''} onPick={(plan) => { set({ plan }); flush() }} />}
      <div><h3 className="text-lg">Read it in passes</h3><ul className="card mt-1.5 divide-y divide-hair py-1">{PASSES.map((p) => { const on = done >= p.n, day = passDay(snap.ticks, i.id, p.n); return <li key={p.n}>
        <div className="flex items-center gap-1"><button type="button" className="-ml-2.5 grid size-12 flex-none place-items-center rounded-full" aria-pressed={on} aria-label={on ? `${p.name}: done` : `Done: ${p.name}`} onClick={() => (on ? void run(act.undoPass(i.id, p.n)) : (log(i, p.n, date), look(p.n)))}>{on ? <span className="pop grid size-7 place-items-center rounded-[9px] bg-accent text-bg"><Icon name="check" size={18} bold /></span> : <span className="size-[26px] rounded-[9px] border-2 border-line" />}</button>
          <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left" aria-expanded={at === p.n} onClick={() => look(at === p.n ? 0 : p.n)}><span className="min-w-0"><b className="font-extrabold">{p.name}</b><span className="block text-[15px] text-soft">{day ? `Done ${dayWords(day, today)}` : p.time}</span></span><span aria-hidden="true" className={`flex-none transition-transform ${at === p.n ? 'rotate-90' : ''}`}><Icon name="next" size={18} /></span></button></div>
        {at === p.n && <div className="flex flex-col gap-3 pb-3.5">{!on && <Look p={p} />}{p.ask.map((a) => <Field key={a.field} label={a.q}><textarea rows={1} className="field max-h-60 [field-sizing:content]" maxLength={50_000} placeholder={a.hint} value={fields[a.field] ?? ''} onChange={(e) => set({ [a.field]: e.target.value })} onBlur={flush} /></Field>)}{p.n === 3 && <Choice label="How much do you trust it?" value={fields.trust ?? ''} options={['High', 'Some', 'Low'].map((x) => ({ value: x, label: x }))} onPick={(v) => { set({ trust: v === fields.trust ? '' : v }); flush() }} />}</div>}</li> })}</ul></div>
      {done < 3 && !isRead(i) && <div className="flex flex-col gap-3"><DayBack label="Which day are you logging?" value={date} onPick={setDate} /><div className="flex flex-wrap gap-2">{!some?.n && <button type="button" aria-pressed={!!some} className={`btn ${some ? 'btn-on' : 'btn-soft'}`} onClick={() => (some ? void run(act.dropLog(i.id, date)) : log(i, null, date))}>I read some of it {dayOf(date, today)}</button>}{!wait && <button type="button" className="btn btn-soft" onClick={() => run(act.paperRead(i.id, date))}>That’s enough, it’s read</button>}</div></div>}
    </section>
  )
}
