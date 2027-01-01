'use client'
import { useId, useState } from 'react'
import * as act from '../../core/actions.ts'
import { linesOf, pictureOf } from '../../core/become.ts'
import type { FileRow } from '../../core/types.ts'
import { allAreas, areaOf, AREAS_MAX, crowded, FOCUS_MAX, homeless, lineIn, NAME_MAX, scores, season, slice, validWheel, type Area } from '../../core/wheel.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { Dialog, Fold } from '../parts.tsx'
import { Sticker } from '../stickers.tsx'
import { isPicture, usePicture } from './Space.tsx'

const reach = (score: number) => 52 + score * 12.4, at3 = (r: number, t: number) => `${(180 + r * Math.cos(t)).toFixed(1)} ${(180 + r * Math.sin(t)).toFixed(1)}`
/** A slice fills outwards with its score, and the picture of that part comes clear as it does. Three of them flow in to the middle; the rest are fed from it. */
function Slice({ a, n, of, f, score, feeds, pick }: { a: Area; n: number; of: number; f: FileRow | null; score: number; feeds: boolean; pick: () => void }) {
  const url = usePicture(f?.id, f?.mime), id = useId(), full = slice(n, of, 176), d = slice(n, of, reach(score)), mid = ((n + .5) / of) * 2 * Math.PI - Math.PI / 2, pic = (clip: string, opacity: number) => <image href={url!} x={180 + 92 * Math.cos(mid) - 92} y={180 + 92 * Math.sin(mid) - 92} width="184" height="184" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} opacity={opacity} />
  return <g onClick={pick} className="cursor-pointer"><path d={full} fill={`color-mix(in srgb, var(--${a.tint}) 46%, var(--card))`} />{url && <><clipPath id={`${id}f`}><path d={full} /></clipPath>{pic(`${id}f`, .28)}</>}<path d={d} fill={`var(--${a.tint})`} />{url && <><clipPath id={id}><path d={d} /></clipPath>{pic(id, 1)}</>}
    <path d={full} fill="none" stroke="var(--card)" strokeWidth="3" />{feeds && <path d={a.focus ? `M${at3(88, mid)}L${at3(34, mid)}` : `M${at3(34, mid)}L${at3(74, mid)}`} className="flow" stroke={a.focus ? 'var(--accent)' : 'var(--line)'} strokeWidth={a.focus ? 4 : 2.5} strokeDasharray="1 9" strokeLinecap="round" />}</g>
}

const named = (l: Area[]) => l.map((a) => a.name).join(', ').replace(/, ([^,]*)$/, ' and $1')
/** The wheel at the front of My Life. Every part is a way in to what belongs to it. */
export function Board() {
  const { snap, today, now, open, go, areas } = useBloom(), { on: lines, rest } = linesOf(snap.items), s = season(now), { by } = scores(snap, areas, s.from, s.to), three = areas.filter((a) => a.focus), into = (id: string) => go('life', `part-${id}`)
  const c = crowded(snap, areas, today), lost = lines.filter((i) => !areaOf(i, areas)), before = season(now, 1), old = scores(snap, areas, before.from, before.to).by, none = homeless(snap, areas, now, today), n = none.goals.length + none.tasks.length
  const pic = (a: Area) => { const l = lineIn(a, snap, areas); return (l && pictureOf(l, snap)) ?? snap.items.filter((i) => i.kind === 'dream' && areaOf(i, areas)?.id === a.id).sort((x, y) => y.createdAt - x.createdAt).map((i) => snap.files.find((x) => x.itemId === i.id && isPicture(x.mime))).find(Boolean) ?? null }
  return (
    <section aria-labelledby="wheel" className="flex flex-col gap-3"><div><h2 id="wheel" className="text-xl">My wheel of life</h2><p className="text-[15px] text-soft">{s.name}. Tap a part to see everything in it.</p></div>
      <div className="relative mx-auto aspect-square w-full max-w-[420px]">
        <svg viewBox="0 0 360 360" aria-hidden="true" className="absolute inset-0 size-full">{areas.map((a, k) => <Slice key={a.id} a={a} n={k} of={areas.length} f={pic(a)} score={by.get(a.id)!.score} feeds={three.length > 0} pick={() => into(a.id)} />)}<circle cx="180" cy="180" r="29" fill="var(--card)" /></svg>
        <span aria-hidden="true" className="decor pointer-events-none absolute inset-0 grid place-items-center"><Sticker name="flower" size={44} /></span>
        <ul aria-label="Parts of my life">{areas.map((a, k) => { const t = ((k + .5) / areas.length) * 2 * Math.PI - Math.PI / 2, n = by.get(a.id)!.score; return <li key={a.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${50 + 34 * Math.cos(t)}%`, top: `${50 + 34 * Math.sin(t)}%` }}><button aria-label={`${a.name}: ${n} of 10${a.focus ? ', one of my three' : ''}`} onClick={() => into(a.id)} className={`flex min-h-12 min-w-14 flex-col items-center justify-center rounded-2xl px-1.5 leading-tight ${pic(a) ? 'bg-card' : ''}`}><span className="flex items-center gap-1 font-title text-lg leading-none"><span aria-hidden="true">{a.emoji}</span>{n}{a.focus && <span aria-hidden="true" className="text-base text-accent">★</span>}</span><span className={`max-w-[88px] truncate text-[15px] max-[359px]:max-w-[70px] ${a.focus ? 'font-extrabold' : ''}`}>{a.name}</span></button></li> })}</ul>
      </div>
      {three.length ? <p className="flex items-center justify-between gap-3"><span><b className="font-extrabold">{named(three)}</b> {three.length === 1 ? 'feeds' : 'feed'} the rest.</span><button className="btn-text flex-none" onClick={() => open({ kind: 'wheel' })}>Change</button></p> : <button className="btn btn-main self-center" onClick={() => open({ kind: 'wheel' })}>Choose the three that feed the rest</button>}
      {n > 0 && <a href="#life/sort" className="card flex min-h-14 items-center gap-3 py-2"><span className="text-accent"><Icon name="palette" size={24} /></span><span className="min-w-0 flex-1 font-extrabold">Give things a part of life<span className="block text-[15px] font-normal text-soft">{n === 1 ? '1 thing has' : `${n} things have`} none yet. One tap each.</span></span><Icon name="next" size={20} /></a>}
      {c && <section aria-label="Making room" className="card pop-in flex flex-col gap-2"><p>Most of what you logged lately was <b className="font-extrabold">{c.big.name}</b>. <b className="font-extrabold">{c.small.name}</b> is one of your three.</p><button className="btn btn-main self-start" onClick={() => into(c.small.id)}>Find one small thing for {c.small.name}</button></section>}
      <Fold title="How the numbers work"><p>Every part starts the season at 1. Each habit day, each thing you finish and each half hour you log fills it a little. Tiny steps count too: a task counts once for each day you move it forward. A goal or wish that comes true counts as five.</p><p>The first few lift it fastest. A day without takes nothing away, and nobody needs ten everywhere.</p><p>A new season starts a fresh wheel.</p>
        {[...old.values()].some((x) => x.points) && <div><h3 className="text-lg">{before.name}</h3><p>{areas.filter((a) => old.get(a.id)!.points).map((a) => `${a.name} ${old.get(a.id)!.score}`).join(', ')}</p></div>}</Fold>
      {lost.length > 0 && <Fold title="Not on the wheel now"><Names list={lost} /></Fold>}
      {rest.length > 0 && <Fold title={`Resting lines (${rest.length})`}><Names list={rest} /></Fold>}
    </section>
  )
}
const Names = ({ list }: { list: { id: string; title: string }[] }) => { const { open } = useBloom(); return <ul className="divide-y divide-hair">{list.map((i) => <li key={i.id}><button className="min-h-12 w-full text-left break-words" onClick={() => open({ kind: 'become', id: i.id })}>Someone who {i.title}</button></li>)}</ul> }

/** The three that feed the rest. Rename, leave out or add parts. Leaving one out deletes nothing. */
export function WheelSheet() {
  const { snap, open } = useBloom(), all = allAreas(snap.prefs.wheel), on = all.filter((a) => !a.off).length, three = all.filter((a) => a.focus && !a.off).length, set = validWheel(snap.prefs.wheel), [name, setName] = useState('')
  const put = (id: string, p: { name?: string; off?: boolean }) => void run(act.setWheel([...set.filter((x) => x.id !== id), { ...set.find((x) => x.id === id), id, ...p }]))
  const add = () => { if (!name.trim() || on >= AREAS_MAX) return; void run(act.setWheel([...set, { id: `own-${crypto.randomUUID()}`, name }])).then((ok) => { if (ok) setName('') }) }
  return (
    <Dialog title="Parts of my life" onClose={() => open(null)}>
      <fieldset className="min-w-0"><legend className="font-title text-lg">Which three feed the rest?</legend><p className="mb-2 text-[15px] text-soft">When these go well, the others get easier. Bloom keeps them in sight.</p><div className="flex flex-wrap gap-2">{all.filter((a) => !a.off).map((a) => <button key={a.id} type="button" aria-pressed={a.focus} disabled={!a.focus && three >= FOCUS_MAX} className={`btn ${a.focus ? 'btn-on' : 'btn-soft'}`} onClick={() => void run(act.setFocus(a.id, !a.focus))}><span aria-hidden="true" className="mr-1.5">{a.emoji}</span>{a.name}</button>)}</div></fieldset>
      <Fold title="Change the parts"><p className="text-soft">Three to eight. Leaving one out keeps everything in it.</p>
      <ul className="flex flex-col gap-2">{all.map((a) => <li key={a.id} className="flex items-center gap-2"><span aria-hidden="true" className="w-8 flex-none text-center text-2xl">{a.emoji}</span><input key={a.name} className="field min-w-0 flex-1" aria-label={`Name of ${a.name}`} maxLength={NAME_MAX} defaultValue={a.name} onBlur={(e) => { const v = e.target.value.trim(); if (!v) e.target.value = a.name; else if (v !== a.name) put(a.id, { name: v }) }} /><button className={`btn flex-none ${a.off ? 'btn-soft' : 'btn-on'}`} aria-pressed={!a.off} aria-label={`Show ${a.name}`} disabled={a.off ? on >= AREAS_MAX : on <= 3} onClick={() => put(a.id, { off: !a.off })}>{a.off ? 'Show' : 'Shown'}</button></li>)}</ul>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); add() }}><input className="field min-w-0 flex-1" aria-label="Add a part" placeholder="Faith, a project, a pet" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn btn-main flex-none" disabled={on >= AREAS_MAX}>Add</button></form>
      {on >= AREAS_MAX && <p className="text-[15px] text-soft">The wheel is full. Leave one out to add another.</p>}</Fold>
    </Dialog>
  )
}
