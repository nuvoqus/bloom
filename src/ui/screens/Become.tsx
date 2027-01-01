'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { grownFrom, habitsOf, linesOf, pictureOf, proofsOf, wishOf } from '../../core/become.ts'
import { dayWords } from '../../core/dates.ts'
import { faceOf } from '../../core/habits.ts'
import { ticked } from '../../core/items.ts'
import { areaOf, areasOf } from '../../core/wheel.ts'
import type { Item } from '../../core/types.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Capture, DayBack, Dialog, Field, Fold } from '../parts.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'
import { isPicture, nameOf, PartOfLife, Picture } from './Space.tsx'
import { shrink } from './Vision.tsx'

const MARKS: StickerName[] = ['flower', 'star', 'heart']
const TOO_BIG = 'That picture is larger than 15 MB. Try a smaller one.'
/** The latest few small proofs as stickers. The words beside them carry the meaning. */
const Row = ({ n, at }: { n: number; at: number }) => (n ? <span aria-hidden="true" className="decor flex flex-wrap">{Array.from({ length: Math.min(n, 10) }, (_, i) => <Sticker key={i} name={MARKS[(at + i) % 3]!} size={24} className="pop -mr-1" />)}</span> : null)
const howMany = (n: number) => (n === 0 ? 'The first small proof is waiting.' : n === 1 ? '1 small proof so far' : `${n} small proofs so far`)
/** One act, in one place: if it has grown into a habit, this ticks the habit. */
function DidIt({ i }: { i: Item }) {
  const { snap, today } = useBloom(), id = grownFrom(i, snap.items)?.id ?? i.id, on = ticked(snap, id, today)
  return <button className={`btn ${on ? 'btn-on' : 'btn-main'} self-start`} aria-pressed={on} aria-label={`I did this today: ${i.fields.day}`} onClick={() => void run(act.tick(id))}>{on && <Icon name="check" size={18} bold />}<span>I did this today</span></button>
}

/** One line on the board, with what shows it. */
export function LineCard({ i }: { i: Item }) {
  const { snap, open } = useBloom(), f = pictureOf(i, snap), p = proofsOf(i, snap)
  return (
    <div className="overflow-hidden rounded-[20px] bg-card">
      <button className="block w-full text-left" onClick={() => open({ kind: 'become', id: i.id })}>{f && <Picture id={f.id} name="" mime={f.mime} className="h-40 w-full object-cover" />}<span className="block px-4 pt-3.5"><span className="block text-[15px]">I’m becoming someone who</span><span className="block font-title text-2xl leading-tight break-words">{i.title}</span></span></button>
      <div className="flex flex-col gap-2.5 px-4 pt-2 pb-4">{i.fields.day && <p className="break-words"><span className="text-[15px]">On an ordinary day: </span>{i.fields.day}</p>}
        <div className="flex flex-wrap items-center gap-x-2"><Row n={p.length} at={0} /><span className="text-[15px]">{howMany(p.length)}</span></div>
        {i.fields.day ? <DidIt i={i} /> : <button className="btn btn-soft self-start" onClick={() => open({ kind: 'become', id: i.id })}>What would that look like today?</button>}</div></div>
  )
}

/** Two short answers and, if wanted, a picture. Only the first is needed. */
export function NewBecoming({ from, area: first }: { from?: string; area?: string }) {
  const { snap, open } = useBloom(), areas = areasOf(snap.prefs.wheel), [area, setArea] = useState(() => { const w = snap.items.find((i) => i.id === from); return first ?? (w && areaOf(w, areas)?.id) ?? '' }), here = areas.find((a) => a.id === area), [who, setWho] = useState(''), [day, setDay] = useState(''), [wish, setWish] = useState(from ?? null), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [said, say] = useState('')
  const taken = new Set(linesOf(snap.items).on.flatMap((l) => wishOf(l, snap.items)?.id ?? [])), start = snap.items.find((i) => i.id === from), shots = snap.items.filter((i) => i.kind === 'dream' && !taken.has(i.id)).flatMap((i) => { const f = snap.files.find((x) => x.itemId === i.id && isPicture(x.mime)); return f ? [{ i, f }] : [] }).sort((a, b) => Number(b.i.id === from) - Number(a.i.id === from) || b.i.createdAt - a.i.createdAt).slice(0, 12)
  const save = async () => {
    if (!who.trim() || busy) return
    if (!here) { say('Choose a part of your life first.'); return }
    setBusy(true); const pic = file ? await shrink(file) : null; setBusy(false)
    if (pic && pic.data.byteLength > act.FILE_MAX) { say(TOO_BIG); return }
    let id = ''; if (await run(act.addBecoming({ who, area, day, from: wish, pic }).then((i) => { id = i?.id ?? '' }))) open(id ? { kind: 'become', id } : null)
  }
  return (
    <Dialog title={first && here ? `Who I’m becoming: ${here.name}` : 'Who I’m becoming'} onClose={() => open(null)}>
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void save() }}>
        {start && <p>Picture yourself in <b className="font-extrabold">{nameOf(start)}</b>. What are you like there?</p>}
        {!first && <PartOfLife value={area} none={false} onPick={(v) => { say(''); setArea(v) }} />}
        <div><Field label="I’m becoming someone who…"><input className="field" required maxLength={200} placeholder="rests before it hurts" value={who} onChange={(e) => setWho(e.target.value)} /></Field>
          {!who && here && <ul aria-label="Ideas" className="mt-2 flex flex-wrap gap-2">{here.who.map((w) => <li key={w}><button type="button" className="min-h-11 rounded-full bg-card px-4" onClick={() => setWho(w)}>{w}</button></li>)}</ul>}</div>
        <div><Field label="What would they do on an ordinary day?"><input className="field" maxLength={200} placeholder="Sit down for ten minutes after lunch" value={day} onChange={(e) => setDay(e.target.value)} /></Field><p className="mt-1.5 text-[15px] text-soft">Small enough for a hard day. You can leave it for later.</p></div>
        <fieldset className="min-w-0"><legend className="mb-1.5 font-title text-lg">A picture, if you like</legend>
          {shots.length > 0 && <ul className="shelf -mx-5 px-5">{shots.map(({ i, f }) => { const on = wish === i.id && !file; return <li key={i.id} className="flex-none"><button type="button" aria-pressed={on} aria-label={`Use ${nameOf(i)}`} className={`relative block rounded-[18px] border-4 ${on ? 'border-accent' : 'border-transparent'}`} onClick={() => { setFile(null); setWish(on ? null : i.id) }}><Picture id={f.id} name="" mime={f.mime} className="size-24 rounded-[13px] object-cover" />{on && <span className="absolute right-1 bottom-1 grid size-7 place-items-center rounded-full bg-accent text-bg"><Icon name="check" size={18} bold /></span>}</button></li> })}</ul>}
          <label className="btn btn-soft mt-2 inline-flex max-w-full cursor-pointer items-center focus-within:outline-3 focus-within:outline-offset-2"><span className="truncate">{file ? file.name : 'Choose a picture'}</span><input type="file" accept="image/*" className="sr-only" onChange={(e) => { say(''); setFile(e.target.files?.[0] ?? null) }} /></label>
          <p role="status" className="mt-1.5 text-[15px] text-soft">{said || 'An ordinary moment works best. It stays on this device, and is not in backups.'}</p></fieldset>
        <button className="btn btn-go" disabled={busy}>{busy ? 'Adding…' : 'Put it on my board'}</button>
      </form>
    </Dialog>
  )
}

export function BecomeSheet({ id }: { id: string }) {
  const { snap, today, open } = useBloom(), i = snap.items.find((x) => x.id === id), [plan, setPlan] = useState<{ hard: string; then: string } | null>(null), [day, setDay] = useState(''), [past, setPast] = useState(false), [said, say] = useState('')
  if (!i) return null
  const f = pictureOf(i, snap), p = proofsOf(i, snap), mine = habitsOf(i, snap.items), grown = grownFrom(i, snap.items), others = snap.items.filter((x) => x.kind === 'habit' && x.state === 'on' && !mine.includes(x)), wish = wishOf(i, snap.items), edit = (fields: Record<string, string>) => act.editItem(i.id, { fields: { ...i.fields, ...fields } })
  const addPic = async (x?: File) => { if (!x) return; const pic = await shrink(x); if (pic.data.byteLength > act.FILE_MAX) say(TOO_BIG); else { say(''); await run(act.addFile(i.id, pic)) } }
  const line = (x: { key: string; date: string; text: string }) => <li key={x.key} className="flex items-baseline justify-between gap-3 py-2"><span className="min-w-0 break-words">{x.text}</span><span className="flex-none text-[15px] text-soft first-letter:uppercase">{dayWords(x.date, today).replace(/^on /, '')}</span></li>
  return (
    <Dialog title="Who I’m becoming" onClose={() => open(null)}>
      {f && <Picture id={f.id} name="" mime={f.mime} className="h-48 w-full flex-none rounded-[20px] object-cover" />}
      <div><p>I’m becoming someone who</p><p className="font-title text-2xl leading-tight break-words">{i.title}</p></div>
      {i.state !== 'on' && <p className="flex items-center justify-between gap-2"><span>{i.state === 'gone' ? 'Let go' : 'Resting'}</span><button className="btn btn-soft" onClick={() => void run(act.setBecoming(i.id, 'on'))}>Bring it back</button></p>}
      {i.fields.day ? <section aria-label="On an ordinary day" className="card flex flex-col gap-2.5"><p className="break-words"><span className="block text-[15px] text-soft">On an ordinary day</span>{i.fields.day}</p><div className="flex flex-wrap items-center gap-2"><DidIt i={i} /><button className="btn-text" aria-expanded={past} onClick={() => setPast(!past)}>On an earlier day</button></div>
          {past && <DayBack label="When was it?" from={1} value={null} onPick={(d) => { const to = grown?.id ?? i.id; setPast(false); if (!ticked(snap, to, d)) void run(act.tick(to, d)) }} />}
          {!grown && <button className="btn-text -ml-2.5 self-start" onClick={() => void run(act.growHabit(i.id))}>Grow it as a habit</button>}</section>
        : <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (day.trim()) void run(edit({ day: day.trim() })) }}><Field label="What would they do on an ordinary day?"><input className="field" maxLength={200} placeholder="Small enough for a hard day" value={day} onChange={(e) => setDay(e.target.value)} /></Field><button className="btn btn-main self-start">Save</button></form>}
      <section aria-labelledby="proof"><h3 id="proof" className="text-lg">What already shows it</h3><div className="my-1.5 flex flex-wrap items-center gap-x-2"><Row n={p.length} at={0} /><p className="text-[15px] text-soft">{howMany(p.length)}</p></div>
        {p.length > 0 && <ul className="card mb-2.5 divide-y divide-hair py-1">{p.slice(0, 5).map(line)}</ul>}{p.length > 5 && <div className="mb-2.5"><Fold title="Earlier"><ul className="divide-y divide-hair">{p.slice(5, 105).map(line)}</ul></Fold></div>}
        <Capture label="Something else I did that shows it" placeholder="Something else that shows it" button="Add" more={{ areaId: 'dreams', itemId: i.id, doneOn: today }} /></section>
      {plan ? <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(edit({ hard: plan.hard.trim(), then: plan.then.trim() })).then((ok) => { if (ok) setPlan(null) }) }}><Field label="What usually gets in the way?"><input className="field" maxLength={200} placeholder="I’m too tired to start" value={plan.hard} onChange={(e) => setPlan({ ...plan, hard: e.target.value })} /></Field><Field label="Then I’ll…"><input className="field" maxLength={200} placeholder="do two minutes and stop" value={plan.then} onChange={(e) => setPlan({ ...plan, then: e.target.value })} /></Field><div className="flex gap-2"><button className="btn btn-main">Save</button><button type="button" className="btn-text" onClick={() => setPlan(null)}>Never mind</button></div></form>
        : i.fields.hard || i.fields.then ? <section aria-label="When it’s hard" className="card"><p className="break-words"><span className="block text-[15px] text-soft">When it’s hard</span>{i.fields.hard && <>If this happens: <b className="font-extrabold">{i.fields.hard}</b>. </>}{i.fields.then && <>Then I’ll <b className="font-extrabold">{i.fields.then}</b>.</>}</p><button className="btn-text -ml-2.5" onClick={() => setPlan({ hard: i.fields.hard ?? '', then: i.fields.then ?? '' })}>Change the plan</button></section>
          : <button className="btn btn-soft self-start" onClick={() => setPlan({ hard: '', then: '' })}>Plan for a hard day</button>}
      {(mine.length > 0 || others.length > 0) && <Fold title="Habits that show it" open={mine.length > 0}><ul className="flex flex-wrap gap-2">{[...mine, ...others].map((h) => { const on = mine.includes(h); return <li key={h.id}><button aria-pressed={on} className={`btn ${on ? 'btn-on' : 'btn-soft'}`} onClick={() => void run(act.linkItems(i.id, h.id, !on))}><span aria-hidden="true" className="mr-1.5">{faceOf(h)}</span>{nameOf(h)}</button></li> })}</ul><p className="text-[15px] text-soft">Each day you do one counts here too.</p></Fold>}
      {!f && <div><label className="btn btn-soft inline-flex cursor-pointer items-center focus-within:outline-3 focus-within:outline-offset-2">Add a picture<input type="file" accept="image/*" className="sr-only" onChange={(e) => { void addPic(e.target.files?.[0]); e.target.value = '' }} /></label><p role="status" className="mt-1 text-[15px] text-soft">{said || 'It stays on this device, and is not in backups.'}</p></div>}
      {wish && <button className="btn-text -ml-2.5 self-start text-left" onClick={() => open({ kind: 'item', id: wish.id })}>From my wish: {nameOf(wish)}</button>}
      <div className="flex flex-wrap justify-between"><button className="btn-text -ml-2.5" onClick={() => open({ kind: 'item', id: i.id })}>Change the words</button>{i.state === 'on' && <button className="btn-text -mr-2.5" onClick={() => void run(act.setBecoming(i.id, 'rest')).then(() => open(null))}>Let it rest</button>}</div>
    </Dialog>
  )
}
