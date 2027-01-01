'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { linesOf } from '../../core/become.ts'
import { fromYmd } from '../../core/dates.ts'
import type { Item } from '../../core/types.ts'
import { asksSeason, bedsOf, bingo, bookedFor, nextOn, petalsOf, seasonOf, SLOTS, SPARKS, squaresOf, stepsOf, wakes, type SlotId } from '../../core/year.ts'
import { tinyStep } from '../../steps/tiny.ts'
import { Icon } from '../art.tsx'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Dialog, Field, Fold } from '../parts.tsx'
import { celebrate } from '../Sky.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'
import { TopBack } from '../Top.tsx'
import { nameOf } from './Space.tsx'
import { Vision } from './Vision.tsx'

const lookOf = (slot?: string) => SLOTS.find((s) => s.id === slot) ?? SLOTS[2]!
/** A goal as a flower: each finished step fills a petal. Says nothing that the words beside it do not. */
export function Flower({ slot, all, full, size = 'w-full', face = true }: { slot: string; all: number; full: number; size?: string; face?: boolean }) {
  const c = lookOf(slot), long = all > 8 ? 22 : 25
  return (
    <svg viewBox="0 0 120 168" aria-hidden="true" className={`decor sway block ${size}`}>
      <path d="M60 166C58 140 62 118 60 62" stroke="#8fb17f" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M60 142c-20 2-31-9-32-20 17-2 30 6 32 20z" fill="#a9cb98" /><path d="M60 126c18 1 28-9 28-19-15-1-27 6-28 19z" fill="#bcd8ab" />
      <g transform="translate(60 54)">{Array.from({ length: all }, (_, i) => <g key={i} transform={`rotate(${(360 / all) * i})`}><ellipse cx="0" cy={-long - 4} rx={all > 8 ? 9.5 : 12} ry={long * .8} fill="#fff" fillOpacity=".6" stroke={c.deep} strokeOpacity=".55" strokeWidth="1.600" strokeDasharray="3 3" />{i < full && <ellipse key="f" cx="0" cy={-long - 4} rx={all > 8 ? 9.5 : 12} ry={long * .8} fill={c.petal} stroke={c.deep} strokeWidth="1.600" className="petal" style={{ animationDelay: `${i * 50}ms` }} />}</g>)}
        <circle r="15" fill="#fbe2a0" stroke="#e3bd62" strokeWidth="1.600" />{face && <g stroke="#7a4b62" strokeWidth="2" strokeLinecap="round" fill="none"><path d="M-5.500-2v1M5.500-2v1M-4 4q4 4 8 0" /></g>}</g>
    </svg>
  )
}

const words = (done: number, all: number) => (all === 0 ? 'No steps yet' : done === all ? 'In full bloom' : done === 0 ? (all === 1 ? '1 step ahead' : `${all} steps ahead`) : `${done} of ${all} steps`)
/** The way in from My Life and Goals. */
export function YearCard() {
  const { snap } = useBloom(), { beds } = bedsOf(snap.items)
  return (
    <a href="#life/year" className="tile flex items-center gap-3 rounded-[24px] py-2 pr-4 pl-3" style={{ '--tint': 'var(--lilac)' } as React.CSSProperties}><span aria-hidden="true" className="decor flex flex-none">{beds.map((b) => { const p = b.goal ? petalsOf(stepsOf(b.goal, snap.tasks)) : { all: 6, full: 0 }; return <Flower key={b.slot} slot={b.slot} {...p} size="-mx-0.5 w-[38px]" face={false} /> })}</span>
      <span className="min-w-0 flex-1 py-2"><span className="block font-title text-lg leading-tight">My year</span><span className="block text-[15px]">Goals, bingo, wishes</span></span><Icon name="next" size={20} /></a>
  )
}

export function Year() {
  const { snap, now, open } = useBloom(), { beds, more } = bedsOf(snap.items), asked = [...linesOf(snap.items).on, ...beds.flatMap((b) => b.goal ?? [])].find((g) => asksSeason(g, now)), bloomed = snap.items.filter((i) => i.kind === 'goal' && i.state === 'done').sort((a, b) => b.updatedAt - a.updatedAt), rest = [...more, ...snap.items.filter((i) => i.kind === 'goal' && i.state === 'rest')]
  return (
    <>
      <TopBack title="My year" to="life" label="My Life" />
      {asked && <Season key={asked.id} g={asked} />}
      <a href="#life" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="star" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">My wheel of life<span className="block text-[15px] font-normal text-soft">Who I’m becoming, and everything in each part</span></span><Icon name="next" size={20} /></a>
      <section aria-labelledby="goals"><h2 id="goals" className="text-xl">Three goals</h2><p className="text-[15px] text-soft">Three at most. Each step you finish fills a petal.</p>
        <ul className="mt-2 flex gap-2.5">{beds.map(({ slot, goal: g }) => { const s = lookOf(slot), steps = g ? stepsOf(g, snap.tasks) : [], p = petalsOf(steps), done = steps.filter((t) => t.status === 'done').length; return (
          <li key={slot} className="min-w-0 flex-1"><button onClick={() => open(g ? { kind: 'goal', id: g.id } : { kind: 'plant', slot })} aria-label={g ? `${nameOf(g)}: ${words(done, steps.length)}` : `Plant a goal: ${s.name}`} className={`flex h-full w-full flex-col items-center gap-1 rounded-[24px] px-1.5 pt-2.5 pb-3 text-center lg:px-5 ${g ? 'tile' : 'border-2 border-dashed border-line'}`} style={{ '--tint': `color-mix(in srgb, ${s.petal} 30%, var(--card))` } as React.CSSProperties}>
            {g ? <Flower slot={slot} {...p} size="w-full max-w-[150px]" /> : <span className="decor grid w-full max-w-[150px] flex-1 place-items-center text-accent" style={{ aspectRatio: '120 / 168' }}><Icon name="sprout" size={44} /></span>}
            <span className="line-clamp-3 max-w-full text-[15px] leading-tight font-extrabold break-words">{g ? nameOf(g) : s.name}</span><span className="text-[15px] leading-tight text-soft">{g ? words(done, steps.length) : 'Plant one'}</span></button></li>) })}</ul></section>
      {beds.map(({ goal: g }) => { const t = g && g !== asked ? wakes(g, snap.tasks, now) : null; return g && t && <section key={g.id} aria-label={`Back to ${nameOf(g)}`} className="card flex flex-col gap-2"><p><b className="font-extrabold">{nameOf(g)}</b> has been resting. Its petals are all still there.</p><p className="text-soft">The smallest way back in: {tinyStep(t).step ?? t.title}</p><div><button className="btn btn-main" onClick={() => void run(act.aimToday(t.id, 'dream'))}>Put “{t.title.length > 34 ? `${t.title.slice(0, 32)}…` : t.title}” on today</button></div></section> })}
      <Bingo />
      <section aria-labelledby="wishes"><h2 id="wishes" className="mb-2 text-xl">Pictures and wishes</h2><Vision /></section>
      {bloomed.length > 0 && <section aria-label="Reached"><h2 className="text-xl">Reached</h2><ul className="mt-2 flex flex-wrap gap-2">{bloomed.map((g) => <li key={g.id}><button className="flex min-h-11 items-center gap-2 rounded-2xl bg-card py-1 pr-3.5 pl-2 text-left" onClick={() => open({ kind: 'goal', id: g.id })}><Sticker name="flower" size={30} /><span className="min-w-0 break-words">{nameOf(g)}</span></button></li>)}</ul></section>}
      {rest.length > 0 && <Fold title={`Waiting their turn (${rest.length})`}><ul className="divide-y divide-hair">{rest.map((g) => <li key={g.id}><button className="min-h-12 w-full text-left break-words" onClick={() => open({ kind: 'goal', id: g.id })}>{nameOf(g)}</button></li>)}</ul></Fold>}
    </>
  )
}

/** A new season: one question for one goal at a time. */
function Season({ g }: { g: Item }) {
  const { now, open } = useBloom(), s = seasonOf(now)
  return <section aria-label="A new season" className="card pop-in flex flex-col gap-2"><h2 className="text-xl">A new season</h2><p>{g.kind === 'become' ? <>Is this still who you’re becoming: someone who <b className="font-extrabold">{g.title}</b>?</> : <>Do you still want <b className="font-extrabold">{nameOf(g)}</b>?</>} Any answer is a good one.</p><div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => void run(act.answerSeason(g.id, s, true))}>Keep it</button><button className="btn btn-soft" onClick={() => void run(act.answerSeason(g.id, s, true)).then((ok) => { if (ok) open({ kind: 'item', id: g.id }) })}>Change it</button><button className="btn btn-soft" onClick={() => void run(act.answerSeason(g.id, s, false))}>Let it go</button></div></section>
}

export function PlantSheet({ slot }: { slot: SlotId }) {
  const { open } = useBloom(), s = lookOf(slot), [title, setTitle] = useState(''), [first, setFirst] = useState('')
  const plant = () => { if (!title.trim()) return; let made: Item | null = null; void run(act.plantGoal(slot, title, first).then((i) => { made = i ?? null })).then((ok) => { if (ok) open(made ? { kind: 'goal', id: (made as Item).id } : null) }) }
  return (
    <Dialog title={s.name} onClose={() => open(null)}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); plant() }}>
        <div className="mx-auto w-[104px]"><Flower slot={slot} all={6} full={title.trim() ? 1 : 0} /></div>
        <Field label="What would you like this year?"><input className="field" required maxLength={200} placeholder={s.hint} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="One tiny first step"><input className="field" maxLength={200} placeholder="Two minutes is enough" value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
        <button className="btn btn-go">Plant it</button><p className="text-center text-[15px] text-soft">You can change it, rest it or let it go whenever you like.</p>
      </form>
    </Dialog>
  )
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export function GoalSheet({ id }: { id: string }) {
  const { snap, now, today, list: l, open } = useBloom(), g = snap.items.find((i) => i.id === id), steps = g ? stepsOf(g, snap.tasks) : [], done = steps.filter((t) => t.status === 'done').length, was = useRef(done), [booking, book] = useState(false), [day, setDay] = useState(new Date(now).getDay()), [at, setAt] = useState('18:00')
  const whole = steps.length > 0 && done === steps.length
  useEffect(() => { if (done > was.current && whole) celebrate(true); was.current = done }, [done, whole])
  if (!g) return null
  const slot = bedsOf(snap.items).beds.find((b) => b.goal === g)?.slot ?? g.fields.slot ?? 'life', next = steps.find((t) => t.status === 'open' && !l.all.includes(t)), has = bookedFor(g, snap.events, today)
  const save = () => { const [h = 0, m = 0] = at.split(':').map(Number), end = Math.min(h * 60 + m + 30, 23 * 60 + 59); void run(act.saveEvent(null, { title: g.title, date: nextOn(day, now), start: at, end: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`, weekly: true, until: null, courseId: null, note: 'Time for a goal' })).then((ok) => { if (ok) book(false) }) }
  return (
    <Dialog title={nameOf(g)} onClose={() => open(null)}>
      <div className="flex items-center gap-4"><div className="w-[38%] max-w-[170px] flex-none"><Flower slot={slot} {...petalsOf(steps)} /></div><div className="min-w-0 flex-1"><p className="font-title text-lg">{words(done, steps.length)}</p>{g.fields.why && <p className="mt-1 break-words">{g.fields.why}</p>}{whole && g.state === 'on' && <button className="btn btn-main mt-2" onClick={() => { celebrate(true); void run(act.setGoalState(g.id, 'done')) }}>I reached it</button>}</div></div>
      {g.state !== 'on' && <p className="flex items-center justify-between gap-2"><span>{g.state === 'done' ? 'Reached' : g.state === 'gone' ? 'Let go' : 'Resting'}</span><button className="btn btn-soft" onClick={() => void run(act.setGoalState(g.id, 'on'))}>Bring it back</button></p>}
      {next && g.state === 'on' && <button className="btn btn-go" onClick={() => void run(act.aimToday(next.id, 'dream'))}>Put “{next.title.length > 30 ? `${next.title.slice(0, 28)}…` : next.title}” on today</button>}
      <section aria-label="Steps">{steps.length > 0 && <ul className="card mb-2.5 divide-y divide-hair py-1">{steps.map((t) => { const on = t.status === 'done'; return <li key={t.id} className="flex items-center gap-1"><button className="-ml-2 grid size-12 flex-none place-items-center rounded-full" aria-pressed={on} aria-label={on ? `${t.title} is done` : `Finish ${t.title}`} onClick={() => void run(on ? act.reopen(t.id) : act.complete(t.id))}>{on ? <span className="pop grid size-7 place-items-center rounded-full" style={{ background: lookOf(slot).petal, color: '#43264a' }}><Icon name="check" size={18} bold /></span> : <span className="size-[26px] rounded-full border-2 border-line" />}</button><button className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left" onClick={() => open({ kind: 'task', id: t.id })}><span className={`min-w-0 break-words ${on ? 'text-soft line-through' : ''}`}>{t.title}</span><span className="flex-none text-[15px] text-soft">{on ? '' : l.all.includes(t) ? 'Today' : minutes(t.minutes)}</span></button></li> })}</ul>}
        <Capture label="Add a small step" placeholder={steps.length ? 'Add a small step' : 'What’s the tiniest first step?'} button="Add" more={{ areaId: 'goals', itemId: g.id }} /></section>
      {g.state === 'on' && (has ? <p className="flex items-center gap-2"><Icon name="clock" size={20} /><span>Time for this: {DAYS[fromYmd(has.date).getDay()]}s{has.start ? ` at ${has.start}` : ''}</span><button className="btn-text ml-auto" onClick={() => open({ kind: 'event', id: has.id })}>Change</button></p>
        : booking ? <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save() }}><div className="flex gap-3"><div className="min-w-0 flex-1"><Field label="Day"><select className="field" value={day} onChange={(e) => setDay(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</select></Field></div><div className="min-w-0 flex-1"><Field label="Time"><input type="time" required className="field" value={at} onChange={(e) => setAt(e.target.value)} /></Field></div></div><div className="flex gap-2"><button className="btn btn-main">Book it every week</button><button type="button" className="btn-text" onClick={() => book(false)}>Never mind</button></div></form>
          : <button className="btn btn-soft" onClick={() => book(true)}>Book 30 minutes a week</button>)}
      <div className="flex flex-wrap justify-between"><button className="btn-text -ml-2.5" onClick={() => open({ kind: 'item', id: g.id })}>Change details</button>{g.state === 'on' && <button className="btn-text -mr-2.5" onClick={() => void run(act.setGoalState(g.id, 'rest')).then(() => open(null))}>Let it rest</button>}</div>
    </Dialog>
  )
}

const PRIZES: StickerName[] = ['star', 'flower', 'heart', 'sun', 'cloud', 'book', 'bowl'], INKS = ['butter', 'pink', 'mint', 'lilac', 'sky', 'peach']
/** Sixteen small joys. A finished square turns over, and a full line rains petals. */
function Bingo() {
  const { snap, now } = useBloom(), card = String(new Date(now).getFullYear()), squares = squaresOf(snap.items, card), b = bingo(squares), was = useRef(b.lines), [edit, setEdit] = useState(false), any = squares.some((s) => s.item), done = squares.filter((s) => s.item?.state === 'done').length
  useEffect(() => { if (b.lines > was.current) celebrate(true); was.current = b.lines }, [b.lines])
  const ideas = () => { const used = new Set(squares.map((s) => s.item?.title)), pool = SPARKS.filter((x) => !used.has(x)).sort(() => Math.random() - .5); void run(act.writeSquares(card, squares.filter((s) => !s.item).map((s, n) => ({ at: s.at, text: pool[n] ?? '' })))) }
  const old = [...new Set(snap.items.filter((i) => i.kind === 'square' && i.fields.card && i.fields.card < card).map((i) => i.fields.card!))].sort().reverse()
  return (
    <section aria-labelledby="bingo" className="flex flex-col gap-2.5"><div className="flex items-baseline justify-between gap-2"><h2 id="bingo" className="text-xl">Goal bingo {card}</h2>{any && <p role="status" className="text-[15px]">{b.lines ? `${b.lines} ${b.lines === 1 ? 'bingo' : 'bingos'}` : done ? `${done} turned over` : ''}</p>}</div>
      {!any && !edit ? <div className="card flex flex-col gap-3 text-center"><p>Sixteen small joys for the year. Tap one when it happens.</p><div className="flex flex-wrap justify-center gap-2"><button className="btn btn-main" onClick={ideas}>Fill it with ideas</button><button className="btn btn-soft" onClick={() => setEdit(true)}>Write my own</button></div></div>
        : edit ? <div className="card flex flex-col gap-2"><p className="text-[15px] text-soft">Small and likely is best. Empty ones are fine.</p>{squares.map((s) => <input key={`${s.at}${s.item?.title ?? ''}`} className="field" aria-label={`Square ${s.at + 1}`} placeholder={`Square ${s.at + 1}`} maxLength={60} defaultValue={s.item?.title ?? ''} onBlur={(e) => { const text = e.target.value.trim(); if (text !== (s.item?.title ?? '')) void run(act.writeSquares(card, [{ at: s.at, text }])) }} />)}<div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => setEdit(false)}>Finished</button>{squares.some((s) => !s.item) && <button className="btn btn-soft" onClick={ideas}>Fill the empty ones</button>}</div></div>
          : <><ul className="grid grid-cols-4 gap-1.5 sm:gap-2.5 lg:max-w-[620px]">{squares.map(({ at, item: i }) => { const on = i?.state === 'done'; return <li key={at} className="aspect-square min-w-0">{i ? <button aria-pressed={on} aria-label={i.title} onClick={() => void run(act.flipSquare(i.id))} className={`flip block size-full rounded-[16px] ${on ? 'on' : ''} ${b.on.has(at) ? 'won' : ''}`}><span className="face tile"  style={{ '--tint': 'var(--card)' } as React.CSSProperties}><span className="line-clamp-4 max-w-full break-words hyphens-auto max-[359px]:line-clamp-3">{i.title}</span></span><span className="face back tile" style={{ '--tint': `var(--${INKS[at % 6]})` } as React.CSSProperties}><span className="absolute -top-1.5 -right-1"><Sticker name={PRIZES[(at * 3) % 7]!} size={30} tilt={8} /></span><span className="line-clamp-4 max-w-full break-words hyphens-auto max-[359px]:line-clamp-3">{i.title}</span></span></button> : <button aria-label={`Write square ${at + 1}`} onClick={() => setEdit(true)} className="grid size-full place-items-center rounded-[16px] border-2 border-dashed border-line text-accent"><Icon name="plus" size={20} /></button>}</li> })}</ul>
            {b.near?.item && <p className="text-center">So close: <b className="font-extrabold">{b.near.item.title}</b> makes a line.</p>}
            <button className="btn-text self-center" onClick={() => setEdit(true)}>Change the squares</button></>}
      {old.length > 0 && <Fold plain title="Earlier cards"><ul>{old.map((y) => { const s = squaresOf(snap.items, y), d = s.filter((x) => x.item?.state === 'done'); return <li key={y} className="py-1"><b className="font-extrabold">{y}</b>: {d.length ? d.map((x) => x.item!.title).join(', ') : 'a year of its own'}</li> })}</ul></Fold>}
    </section>
  )
}
/** Small flowers for the tile on Today. */
export const YearBuds = () => { const { snap } = useBloom(); return <span aria-hidden="true" className="flex">{bedsOf(snap.items).beds.map((b) => <Flower key={b.slot} slot={b.slot} {...(b.goal ? petalsOf(stepsOf(b.goal, snap.tasks)) : { all: 6, full: 0 })} size="-mx-px w-9" face={false} />)}</span> }
