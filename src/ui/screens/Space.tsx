'use client'
import { Passes } from './Papers.tsx'
import { BookSheet } from './Reading.tsx'
import { areaOf, areasOf } from '../../core/wheel.ts'
import { isImage } from '../../core/become.ts'
import { useEffect, useRef, useState } from 'react'
import { countOf } from '../../core/habits.ts'
import { Counter, HabitSetup, PhoneAlarms } from './Habits.tsx'
import * as act from '../../core/actions.ts'
import { asSource, cite, inText, missing, STYLES, type Style } from '../../core/cite.ts'
import { daysBetween, ymd } from '../../core/dates.ts'
import { db } from '../../core/db.ts'
import { dueText } from '../../core/day.ts'
import { calls, countWords, lately, linked, over, pageOf, ticked, toMarkdown } from '../../core/items.ts'
import { kindById, type FieldDef, type KindDef } from '../../core/kinds.ts'
import type { Item } from '../../core/types.ts'
import { daysOf, readMoment } from '../../core/people.ts'
import { AsEvent, PersonDays } from './People.tsx'
import { needsSupport } from '../../safety/index.ts'
import { run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Capture, Choice, Dialog, Field, Fold } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'
import { Packing } from './Meals.tsx'
import { shortDay } from './Study.tsx'
import { TaskRow } from './Life.tsx'

const Summary = ({ children }: { children: React.ReactNode }) => <summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">{children}</summary>
const stateName = (i: Item) => kindById(i.kind)?.states?.find(([s]) => s === i.state)?.[1]
export const nameOf = (i: Item) => i.title || i.body.slice(0, 60) || 'Untitled'
/** A web address that is safe to open. Anything else stays plain text. */
const web = (v: string) => { try { const u = new URL(/^[a-z]+:/i.test(v) ? v : `https://${v}`); return /^https?:$/.test(u.protocol) ? u.href : null } catch { return null } }

const inDays = (d: string, today: string) => { const n = daysBetween(today, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days` }
function side(i: Item, today: string, items: Item[]): string {
  if (i.kind === 'person') { const d = daysOf(i, items, today)[0]; return d?.next ? `${d.what}, ${d.next === today ? 'today' : shortDay(d.next)}` : '' }
  const k = kindById(i.kind)!, when = calls(i, today), w = k.date?.when
  if (when && w === 'expires') return when < today ? `Ran out ${shortDay(when)}` : `Until ${shortDay(when)}`
  if (when && w === 'by') return dueText(when, today)
  if (when && w === 'day' && when >= today) return `${shortDay(when)}, ${inDays(when, today)}`
  return stateName(i) ?? (i.date ? shortDay(i.date) : i.fields.year ?? '')
}
export function SpaceRow({ i }: { i: Item }) {
  const { open, today, snap } = useBloom(), habit = i.kind === 'habit' && i.state === 'on', on = habit && ticked(snap, i.id, today), n = habit ? lately(snap, i.id, today) : 0
  return (
    <li className="flex items-center gap-2">
      {habit && <button aria-label={`${nameOf(i)} today`} aria-pressed={on} onClick={() => run(countOf(i) ? act.addCount(i.id, 1) : act.tick(i.id))} className={`grid h-11 w-11 flex-none place-items-center rounded-full ${on ? '' : 'border-2 border-dashed border-line'}`}>{on && <Sticker name="flower" size={42} className="pop" />}</button>}
      <button className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left" onClick={() => open({ kind: 'item', id: i.id })}><span className="min-w-0 break-words">{nameOf(i)}</span><span className="max-w-[45%] flex-none text-right text-[15px] text-soft">{habit && n ? `${n} ${n === 1 ? 'time' : 'times'} lately` : side(i, today, snap.items)}</span></button>
    </li>
  )
}

/** Everything of one kind, with room to add more. Finished and resting things fold away. */
export function Shelf({ k, page, open: lone, title = k.many, add: room = true }: { k: KindDef; page: string; open: boolean; title?: string; /** Off where the page already has its own way to add. */ add?: boolean }) {
  const { snap, today, open } = useBloom(), [text, set] = useState(''), [q, find] = useState(''), [most, more] = useState(12)
  const all = snap.items.filter((i) => i.kind === k.id && pageOf(i) === page), dated = k.date && k.date.when !== 'plain', soon = (i: Item) => (i.kind === 'person' ? daysOf(i, snap.items, today)[0]?.next : calls(i, today)) ?? '9999'
  const hits = all.filter((i) => { const s = `${i.title} ${i.fields.authors ?? ''} ${i.tags.join(' ')} ${stateName(i) ?? ''}`.toLowerCase(); return q.toLowerCase().split(/\s+/).every((w) => s.includes(w)) })
    .sort((a, b) => (dated ? soon(a).localeCompare(soon(b)) : (b.date ?? '').localeCompare(a.date ?? '')) || b.updatedAt - a.updatedAt)
  const now = hits.filter((i) => !over(i)), past = hits.filter(over)
  const add = async () => { const title = text.trim(); if (!title) return; let got: Item | null = null; if (await run(act.newItem(k.id, { title, ...(k.date?.when === 'plain' && k.id !== 'degree' && { date: today }) }, null, undefined, page).then((i) => { got = i })) && got) { set(''); open({ kind: 'item', id: (got as Item).id }) } }
  const list = (l: Item[]) => <ul className="divide-y divide-hair">{l.slice(0, most).map((i) => <SpaceRow key={i.id} i={i} />)}</ul>
  return (
    <Fold title={`${title}${all.length ? ` (${all.length})` : ''}`} open={lone}>
      {!all.length && <p className="text-soft">{k.about}.</p>}
      {room && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add() }}><input className="field" aria-label={`Add to ${k.many}`} placeholder={k.name} maxLength={500} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-soft flex-none">Add</button></form>}
      {all.length > 8 && <input type="search" className="field" aria-label={`Find in ${k.many}`} placeholder="Find" value={q} onChange={(e) => { find(e.target.value); more(12) }} />}
      {now.length > 0 && list(now)}
      {now.length > most && <button className="btn-text self-start" onClick={() => more(most + 40)}>Show more</button>}
      {past.length > 0 && <details><Summary>{k.id === 'application' ? 'Sent and closed' : 'Finished or resting'} ({past.length})</Summary>{list(past)}</details>}
    </Fold>
  )
}
/** Shows a picture kept on this device. */
export function usePicture(id: string | undefined, mime = '') {
  const [url, set] = useState<string | null>(null)
  useEffect(() => { let made: string | null = null, gone = false; if (!id) { set(null); return } void db.blobs.get(id).then((b) => { if (b && !gone) { made = URL.createObjectURL(new Blob([b.data], { type: mime })); set(made) } }); return () => { gone = true; if (made) URL.revokeObjectURL(made) } }, [id, mime])
  return url
}
export function Picture({ id, name, mime, className }: { id: string; name: string; mime: string; className: string }) {
  const url = usePicture(id, mime)
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={name} className={className} /> : <span className={`${className} block bg-rest`} />
}
export const isPicture = isImage
function Files({ i }: { i: Item }) {
  const { snap } = useBloom(), mine = snap.files.filter((f) => f.itemId === i.id), [said, say] = useState('')
  const add = async (list: FileList | null) => { say(''); for (const f of list ?? []) { if (f.size > act.FILE_MAX) { say(`${f.name} is larger than 15 MB, so it was not added.`); continue } await run(f.arrayBuffer().then((data) => act.addFile(i.id, { name: f.name, mime: f.type || 'application/octet-stream', data }))) } }
  const give = async (id: string, name: string, mime: string) => { const b = await db.blobs.get(id); if (b) await handOver(name, new Blob([b.data]), mime); else say('That file is not on this device. Backups hold its name, not its contents.') }
  return (
    <section aria-label="Files"><h3 className="text-lg">Files</h3>
      {mine.length > 0 && <ul className="mt-1.5 flex flex-col gap-2">{mine.map((f) => <li key={f.id} className="card flex items-center gap-3">{isPicture(f.mime) && <Picture id={f.id} name="" mime={f.mime} className="h-14 w-14 flex-none rounded-xl object-cover" />}<button className="min-h-11 min-w-0 flex-1 text-left break-words underline underline-offset-4" onClick={() => void give(f.id, f.name, f.mime)}>{f.name}</button><button className="btn-text flex-none" aria-label={`Delete ${f.name}`} onClick={() => run(act.removeFile(f.id))}>Delete</button></li>)}</ul>}
      <label className="btn btn-soft mt-2 inline-flex cursor-pointer items-center focus-within:outline-3 focus-within:outline-offset-2">Add a file<input type="file" multiple className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = '' }} /></label>
      <p role="status" className="mt-1 text-[15px] text-soft">{said || 'Up to 15 MB each. Files stay on this device and are not in backups.'}</p>
    </section>
  )
}

function Links({ i }: { i: Item }) {
  const { snap, open } = useBloom(), near = linked(i, snap.items), [q, find] = useState(''), w = q.toLowerCase().trim()
  const list = w ? snap.items.filter((x) => x.id !== i.id && x.kind !== 'moment' && !near.includes(x) && `${nameOf(x)} ${x.fields.authors ?? ''}`.toLowerCase().includes(w)).slice(0, 6) : []
  return (
    <section aria-label="Linked to"><h3 className="text-lg">Linked to</h3>
      {near.length > 0 && <ul className="card mt-1.5 divide-y divide-hair py-1">{near.map((x) => <li key={x.id} className="flex items-center justify-between gap-2"><button className="min-h-12 min-w-0 flex-1 py-1 text-left break-words" onClick={() => open({ kind: 'item', id: x.id })}>{nameOf(x)}<span className="block text-[15px] text-soft">{kindById(x.kind)!.one}</span></button><button className="btn-text flex-none" aria-label={`Unlink ${nameOf(x)}`} onClick={() => run(act.linkItems(i.id, x.id, false))}>Unlink</button></li>)}</ul>}
      <input type="search" className="field mt-1.5" aria-label="Find something to link" placeholder="Find something to link" value={q} onChange={(e) => find(e.target.value)} />
      {list.length > 0 && <ul className="card mt-1.5 divide-y divide-hair py-1">{list.map((x) => <li key={x.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-1 text-left" onClick={() => run(act.linkItems(i.id, x.id, true)).then(() => find(''))}><span className="min-w-0 break-words">{nameOf(x)}</span><span className="flex-none text-[15px] text-soft">{kindById(x.kind)!.one}</span></button></li>)}</ul>}
      {w && !list.length && <p className="mt-1 text-soft">Nothing with those words.</p>}
    </section>
  )
}

function Reference({ i }: { i: Item }) {
  const [style, set] = useState<Style>('APA 7'), [said, say] = useState(''), s = asSource(i), gone = missing(s), copy = (t: string) => void navigator.clipboard.writeText(t).then(() => say('Copied'), () => say('Copying did not work. Select the words and copy them.'))
  return (
    <section aria-label="Reference" className="card"><Choice label="Reference" value={style} options={STYLES.map((x) => ({ value: x, label: x }))} onPick={set} />
      <p className="mt-2 break-words select-text">{cite(s, style)}</p>{style !== 'IEEE' && <p className="mt-1 text-soft select-text">In the text: {inText(s, style)}</p>}
      {gone.length > 0 && <p className="mt-1">Not filled in: {gone.join(', ')}.</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2"><button className="btn btn-soft" onClick={() => copy(cite(s, style))}>Copy</button><span role="status">{said}</span></div>
      <p className="mt-1 text-[15px] text-soft">Check it against your university’s guide. Italics are left to you.</p></section>
  )
}

function Writing({ i, body }: { i: Item; body: string }) {
  const { snap } = useBloom(), words = countWords(body), aim = Number(i.fields.words) || 0, kept = snap.drafts.filter((d) => d.itemId === i.id).sort((a, b) => b.createdAt - a.createdAt)
  return (
    <section aria-label="Words"><p>{words.toLocaleString('en-GB')} {words === 1 ? 'word' : 'words'}{aim ? ` of about ${aim.toLocaleString('en-GB')}` : ''}</p>
      {aim > 0 && <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded-full bg-rest"><div className="h-full rounded-full bg-[#a3c0ea]" style={{ width: `${Math.min(100, (words / aim) * 100)}%` }} /></div>}
      <button className="btn btn-soft mt-2" disabled={!body.trim()} onClick={() => run(act.editItem(i.id, { body }).then(() => act.keepDraft(i.id)))}>Keep a copy of this draft</button>
      {kept.length > 0 && <details><Summary>Kept copies ({kept.length})</Summary><ul className="card divide-y divide-hair py-1">{kept.map((d) => <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-1"><span>{new Date(d.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}<span className="block text-[15px] text-soft">{d.words} words</span></span><span><button className="btn-text" onClick={() => run(act.restoreDraft(d.id))}>Bring back</button><button className="btn-text" onClick={() => run(act.removeDraft(d.id))}>Delete</button></span></li>)}</ul></details>}
    </section>
  )
}

/** One part at a time, bigger, with the rest out of sight. Reading aloud uses a voice already on the device, never one that sends the words away. */
function OnePart({ text }: { text: string }) {
  const parts = text.split(/\n+/).map((x) => x.trim()).filter(Boolean), [at, set] = useState(0), [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null), now = Math.min(at, parts.length - 1)
  useEffect(() => { const s = window.speechSynthesis; if (!s) return; const pick = () => { const l = s.getVoices().filter((v) => v.localService); setVoice(l.find((v) => v.lang.startsWith(navigator.language.slice(0, 2))) ?? l[0] ?? null) }; pick(); s.addEventListener?.('voiceschanged', pick); return () => { s.removeEventListener?.('voiceschanged', pick); s.cancel() } }, [])
  if (!parts.length) return null
  const say = () => { const s = window.speechSynthesis; s.cancel(); const u = new SpeechSynthesisUtterance(parts[now]); u.voice = voice; s.speak(u) }
  return (
    <details><Summary>Read it one part at a time</Summary>
      <div className="card"><p className="text-xl leading-relaxed break-words whitespace-pre-wrap" aria-live="polite">{parts[now]}</p><p className="mt-2 text-[15px] text-soft">{now + 1} of {parts.length}</p>
        <div className="mt-2 flex flex-wrap gap-2"><button className="btn btn-soft" disabled={now === 0} onClick={() => set(now - 1)}>Back</button><button className="btn btn-main" disabled={now === parts.length - 1} onClick={() => set(now + 1)}>Next</button>{voice && <button className="btn btn-soft" onClick={say}>Read aloud</button>}</div></div>
    </details>
  )
}

/** Which slice of the wheel it belongs to. */
export function PartOfLife({ value, onPick, none = true }: { value: string; onPick: (v: string) => void; none?: boolean }) {
  const areas = areasOf(useBloom().snap.prefs.wheel)
  return <Field label="Part of my life"><select className="field" value={areas.some((a) => a.id === value) ? value : ''} onChange={(e) => onPick(e.target.value)}>{(none || !value) && <option value="">None</option>}{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
}

const lines = (t: string) => t.split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean)
function Extras({ i, body, fields, put }: { i: Item; body: string; fields: Record<string, string>; put: (p: Record<string, string>) => void }) {
  const { snap, today, open } = useBloom(), on = ticked(snap, i.id, today), n = lately(snap, i.id, today), list = lines(i.kind === 'meal' ? fields.buy ?? '' : body)
  if (i.kind === 'habit' && countOf(i)) return <><Counter i={i} /><PhoneAlarms i={i} /></>
  if (i.kind === 'habit') return <div className="card flex items-center gap-3"><button aria-label="I did it today" aria-pressed={on} onClick={() => run(act.tick(i.id))} className={`grid h-14 w-14 flex-none place-items-center rounded-full ${on ? '' : 'border-2 border-dashed border-line'}`}>{on && <Sticker name="flower" size={54} className="pop" />}</button><p>{on ? 'Done today.' : 'Tap when you’ve done it.'}<span className="block text-[15px] text-soft">{n ? `${n} ${n === 1 ? 'time' : 'times'} in the last four weeks. A gap takes nothing away.` : 'Any day is a good day to start.'}</span></p></div>
  if (i.kind === 'dream') { const line = linked(i, snap.items).find((x) => x.kind === 'become'); return line ? <button className="btn btn-soft self-start" onClick={() => open({ kind: 'become', id: line.id })}>Open who I’m becoming</button> : <button className="btn btn-main self-start" onClick={() => open({ kind: 'becoming', from: i.id })}>Who would I be there?</button> }
  if (i.kind === 'reading') return <button className="btn btn-soft self-start" onClick={() => run(act.makeBook(i.id))}>It’s a book: log chapters</button>
  if (i.kind === 'become') return <button className="btn btn-soft self-start" onClick={() => open({ kind: 'become', id: i.id })}>See what shows it</button>
  if (i.kind === 'person') { const last = snap.ticks.filter((t) => t.itemId === i.id).map((t) => t.date).sort().at(-1); return <div className="flex flex-wrap items-center gap-3"><button className={`btn ${on ? 'btn-on' : 'btn-soft'}`} aria-pressed={on} onClick={() => run(act.tick(i.id))}>We were in touch today</button>{last && <span className="text-soft">Last: {last === today ? 'today' : shortDay(last)}</span>}</div> }
  if (i.kind === 'trip') return <Packing fields={fields} put={put} />
  if (i.kind === 'meal' && list.length) return <button className="btn btn-main self-start" onClick={() => run(act.addBuys(list))}>Put what it needs on the shopping list</button>
  if (i.kind === 'routine' && list.length) return <button className="btn btn-main self-start" onClick={() => run(act.linesToTasks(i.id, list))}>Make these steps tasks</button>
  return null
}

function OneField({ f, value, set, save }: { f: FieldDef; value: string; set: (v: string) => void; save: (v: string) => void }) {
  if (f.type === 'choice') return <Choice label={f.label} value={value} options={f.options!.map((o) => ({ value: o, label: o }))} onPick={(v) => save(v === value ? '' : v)} />
  const url = f.type === 'link' && value ? web(value) : null
  return (
    <div><Field label={f.label}>{f.type === 'text' ? <textarea className="field max-h-80 [field-sizing:content]" rows={2} maxLength={50_000} value={value} placeholder={f.hint} onChange={(e) => set(e.target.value)} /> : <input className="field" inputMode={f.type === 'number' ? 'decimal' : f.type === 'link' ? 'url' : undefined} maxLength={2000} value={value} placeholder={f.hint} onChange={(e) => set(e.target.value)} />}</Field>
      {url && <a className="btn-text -ml-2.5 inline-flex items-center" href={url} target="_blank" rel="noreferrer">Open the link</a>}</div>
  )
}

/** Any one thing from a life space. It saves while you write, and nothing but a name is ever needed. */
export function ItemSheet({ id }: { id: string }) {
  // An event is shown with its person.
  const all = useBloom().snap.items, at = all.find((x) => x.id === id), who = useRef<string | undefined>(undefined)
  if (at?.kind === 'moment') who.current = at.fields.who
  const i = all.find((x) => x.id === who.current) ?? at
  return i ? (i.kind === 'book' ? <BookSheet key={i.id} i={i} /> : <Open key={i.id} i={i} />) : null
}
function Open({ i }: { i: Item }) {
  const { snap, open } = useBloom(), k = kindById(i.kind)!, [f, setF] = useState({ title: i.title, body: i.body, fields: i.fields, tags: i.tags.join(', ') }), form = useRef(f), dirty = useRef(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const edit = () => { const x = form.current; return { ...(x.title.trim() || x.body.trim() ? { title: x.title } : {}), body: x.body, fields: x.fields, tags: x.tags.split(',') } }
  const flush = async () => { clearTimeout(timer.current); if (!dirty.current) return true; dirty.current = false; const ok = await run(act.editItem(i.id, edit())); if (!ok) dirty.current = true; return ok }
  const set = (p: Partial<typeof f>) => {
    form.current = { ...form.current, ...p }; setF(form.current); dirty.current = true; clearTimeout(timer.current)
    // Wording that may need support waits until the person has finished writing, so nothing interrupts a sentence.
    timer.current = setTimeout(() => { const x = form.current; if (![x.title, x.body, ...Object.values(x.fields)].some(needsSupport)) void flush() }, 700)
  }
  const leave = useRef(flush); leave.current = flush
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') void leave.current() }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); void leave.current() } }, [])
  // A kept copy brought back, or an Undo, replaces what is on screen.
  useEffect(() => { if (!dirty.current && i.body !== form.current.body) { form.current = { ...form.current, body: i.body }; setF(form.current) } }, [i.body])
  const tasks = snap.tasks.filter((t) => t.itemId === i.id && t.status !== 'dropped'), todo = tasks.filter((t) => t.status === 'open'), done = tasks.length - todo.length
  const field = (d: FieldDef) => <OneField key={d.id} f={d} value={f.fields[d.id] ?? ''} set={(v) => set({ fields: { ...form.current.fields, [d.id]: v } })} save={(v) => { set({ fields: { ...form.current.fields, [d.id]: v } }); void flush() }} />
  const own = k.fields.filter((d) => !d.quiet), filled = own.filter((d) => f.fields[d.id] || d.type === 'choice'), folded = i.kind === 'paper' ? own : i.kind === 'degree' ? own.slice(2).filter((d) => !filled.includes(d)) : own.length > 4 ? own.filter((d) => !filled.includes(d)) : [], shown = own.filter((d) => !folded.includes(d))
  const [first] = useState({ folded, shown })
  const save = async () => { if (await flush()) await handOver(`${nameOf(i).replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 60).trim() || 'note'}.md`, toMarkdown({ ...i, title: f.title, body: f.body, fields: f.fields }, snap.items), 'text/markdown') }
  return (
    <Dialog title={k.one} onClose={() => void flush().then((ok) => ok && open(null))}>
      <Field label={k.name}><textarea rows={1} className="field [field-sizing:content] resize-none" maxLength={500} value={f.title} onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })} /></Field>
      {k.states && <Choice label="Where it is" value={i.state} options={k.states.map(([value, label]) => ({ value, label }))} onPick={(state) => run(act.editItem(i.id, { state }))} />}
      {i.kind === 'paper' && <Passes i={i} fields={f.fields} set={(p) => set({ fields: { ...form.current.fields, ...p } })} flush={() => void flush()} />}
      {i.kind === 'person' && <AsEvent i={i} title={f.title} first={flush} then={(to) => { if (to !== i.id) open({ kind: 'item', id: to }); else { const title = readMoment(form.current.title)?.name; if (title) { form.current = { ...form.current, title }; setF(form.current) } } }} />}
      <Extras i={i} body={f.body} fields={f.fields} put={(p) => { set({ fields: { ...form.current.fields, ...p } }); void flush() }} />
      {i.kind === 'person' && <PersonDays i={i} />}
      {k.date && i.kind !== 'person' && <Field label={k.date.label}><input type="date" className="field" value={i.date ?? ''} onChange={(e) => { if (!e.target.value || /^\d{4}/.test(e.target.value)) void run(act.editItem(i.id, { date: e.target.value || null })) }} /></Field>}
      {k.body && <Field label={k.body}><textarea className="field max-h-[60vh] [field-sizing:content]" rows={i.kind === 'chapter' || i.kind === 'entry' ? 8 : 4} maxLength={400_000} value={f.body} onChange={(e) => set({ body: e.target.value })} /></Field>}
      {i.kind === 'chapter' && <Writing i={i} body={f.body} />}
      {(i.kind === 'lecture' || i.kind === 'note' || i.kind === 'chapter') && f.body.length > 300 && <OnePart text={f.body} />}
      {i.kind === 'habit' && <HabitSetup title={f.title} fields={f.fields} set={(p) => set({ fields: { ...form.current.fields, ...p } })} />}
      {['dream', 'goal', 'habit', 'become'].includes(i.kind) && <PartOfLife value={f.fields.area ?? areaOf(i, areasOf(snap.prefs.wheel), snap.items)?.id ?? ''} onPick={(v) => { set({ fields: { ...form.current.fields, area: v } }); void flush() }} />}
      {first.shown.map(field)}
      {first.folded.length > 0 && <details><Summary>{i.kind === 'paper' ? 'Details and appraisal' : 'More details'}</Summary><div className="mt-1 flex flex-col gap-4">{first.folded.map(field)}</div></details>}
      {i.kind === 'paper' && <Reference i={{ ...i, title: f.title, fields: f.fields }} />}
      {i.kind === 'paper' && f.fields.abstract && f.fields.abstract.length > 300 && <OnePart text={f.fields.abstract.replace(/(?<=[.?!])\s+(?=\p{Lu})/gu, '\n')} />}
      {i.kind === 'lecture' && snap.courses.length > 0 && <Field label="Which course?"><select className="field" value={i.courseId ?? ''} onChange={(e) => run(act.editItem(i.id, { courseId: e.target.value || null }))}><option value="">None</option>{snap.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
      {k.tasks && <section aria-label="Tasks"><h3 className="text-lg">Things to do</h3>{todo.length > 0 && <ul className="card my-2 divide-y divide-hair py-1">{todo.map((t) => <TaskRow key={t.id} t={t} />)}</ul>}{done > 0 && <p className="mb-2 text-[15px] text-soft">{done} finished</p>}<Capture label="Add something to do" placeholder="Add something to do" button="Add" more={{ areaId: pageOf(i), itemId: i.id }} /></section>}
      {k.files && <Files i={i} />}
      <details><Summary>Links and tags</Summary><div className="mt-1 flex flex-col gap-4"><Links i={i} /><Field label="Tags"><input className="field" placeholder="thesis, reading" maxLength={500} value={f.tags} onChange={(e) => set({ tags: e.target.value })} /></Field></div></details>
      <div className="flex flex-wrap items-center gap-2"><button className="btn btn-soft" onClick={() => void save()}>Save as a file</button><button className="btn-text" onClick={() => { dirty.current = false; clearTimeout(timer.current); void run(act.removeItem(i.id)).then(() => open(null)) }}>Delete</button></div>
      <p className="text-[15px] text-soft">Saved as you write. Last change {ymd(i.updatedAt) === ymd() ? 'today' : shortDay(ymd(i.updatedAt))}.</p>
    </Dialog>
  )
}
