'use client'
import { useEffect, useMemo, useState } from 'react'
import * as act from '../../core/actions.ts'
import { dayWords } from '../../core/dates.ts'
import { setDevice } from '../../core/device.ts'
import { contents, type Drop, dropsOf, firsts, inMonth, LOOKS, monthBefore, monthFacts, monthOf, pile, ROOM, shaken } from '../../core/jar.ts'
import { areasOf } from '../../core/wheel.ts'
import { Icon } from '../art.tsx'
import { minutes, run, useBloom, useDevice } from '../ctx.tsx'
import { TopBack } from '../Top.tsx'

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const nameOf = (month: string) => LONG[Number(month.slice(5)) - 1]!
const things = (n: number) => (n === 1 ? '1 thing' : `${n} things`)
/** The jar itself. `falls` are the ones that drop in. */
function Glass({ drops, lid = false, falls, className = '' }: { drops: Drop[]; lid?: boolean; falls?: Set<string>; className?: string }) {
  const list = pile(drops); let nth = 0
  return (
    <svg viewBox="0 0 220 268" className={`jar ${className}`} aria-hidden="true">
      <path d="M42 46Q14 62 14 96V226Q14 254 42 254H178Q206 254 206 226V96Q206 62 178 46Z" fill="var(--card)" fillOpacity=".62" />
      <g transform="translate(22 50)">{list.map((p) => { const fall = falls?.has(p.key); return <g key={p.key} className={fall ? 'jar-falls' : undefined} style={fall ? { animationDelay: `${Math.min(nth++, 14) * 90}ms` } : undefined}><text x={p.x} y={p.y} fontSize={p.size * .96} textAnchor="middle" dominantBaseline="central" transform={`rotate(${p.turn} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>{p.face}</text></g> })}</g>
      <path d="M42 46Q14 62 14 96V226Q14 254 42 254H178Q206 254 206 226V96Q206 62 178 46" fill="none" stroke="var(--line)" strokeWidth="4" strokeLinecap="round" /><path d="M30 100V190" stroke="#fff" strokeOpacity=".75" strokeWidth="7" strokeLinecap="round" />
      <rect x="36" y="34" width="148" height="14" rx="7" fill="var(--card)" stroke="var(--line)" strokeWidth="4" />
      {lid && <g><rect x="28" y="10" width="164" height="30" rx="11" fill="var(--pink)" stroke="var(--line)" strokeWidth="4" /><path d="M52 18V32M78 18V32M104 18V32M130 18V32M156 18V32" stroke="var(--line)" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" /></g>}
    </svg>
  )
}
export function useDrops() { const { snap } = useBloom(), { items, tasks, ticks, courses } = snap; return useMemo(() => dropsOf({ items, tasks, ticks, courses }), [items, tasks, ticks, courses]) }
/** What came in since this was first on the screen, so that it can be seen to fall. */
function useNew(drops: Drop[]) { const [here] = useState(() => new Set(drops.map((d) => d.key))); return useMemo(() => new Set(drops.filter((d) => !here.has(d.key)).map((d) => d.key)), [drops, here]) }
/** The small jar beside what is done today. */
export function JarChip() {
  const { today } = useBloom(), month = monthOf(today), all = useDrops(), drops = useMemo(() => inMonth(all, month), [all, month]), falls = useNew(drops)
  return drops.length ? <a href="#life/jar" aria-label={`${nameOf(month)}’s jar, ${things(drops.length)} in it`} className="flex min-h-11 flex-none items-center gap-1.5 font-extrabold text-accent"><Glass drops={drops} falls={falls} className="h-14 w-auto" />Jar</a> : null
}
/** Where nothing else is done today yet, but something went into the jar, such as a habit. */
export function JarAlone() { const { today } = useBloom(), all = useDrops(); return all.some((d) => d.date === today) ? <div className="mt-4"><JarChip /><FirstToday /></div> : null }
/** A first, on the day it happens. Never announced and never listed ahead. */
export function FirstToday() {
  const { today } = useBloom(), all = useDrops(), got = useMemo(() => firsts(all), [all]).filter((f) => f.date === today).at(-1)
  return got ? <p className="mt-2 flex min-h-11 items-center gap-2.5 rounded-2xl px-3.5 py-2" style={{ background: 'var(--butter)' }}><span aria-hidden="true" className="pop text-2xl leading-none">{got.face}</span><span className="min-w-0 font-extrabold">{got.text}</span></p> : null
}
/** In the first week of a month: the last jar has its lid on. Once. */
export function LidOn() {
  const { today } = useBloom(), d = useDevice(), last = monthBefore(monthOf(today)), all = useDrops(), drops = useMemo(() => inMonth(all, last), [all, last]), shut = () => setDevice({ lidSeen: last })
  if (Number(today.slice(8)) > 7 || d.lidSeen === last || !drops.length) return null
  return <section aria-label={`${nameOf(last)}’s jar`} className="card flex items-center gap-3"><Glass drops={drops} lid className="h-24 w-auto flex-none" /><div className="min-w-0 flex-1"><p className="font-title text-lg leading-tight">{nameOf(last)}’s jar has its lid on</p><p className="text-[15px] text-soft">{things(drops.length)} you did, kept.</p><div className="-mb-1.5 flex flex-wrap gap-x-3"><a className="btn-text -ml-2.5 inline-flex items-center" href={`#life/jar-${last}`} onClick={shut}>Look inside</a><button className="btn-text" onClick={shut}>Not now</button></div></div></section>
}
export function JarCard() {
  const { today } = useBloom(), month = monthOf(today), all = useDrops(), n = inMonth(all, month).length
  return <a href="#life/jar" className="card flex min-h-14 items-center gap-3 py-2"><span aria-hidden="true" className="w-6 text-center text-xl leading-none">🫙</span><span className="min-w-0 flex-1 font-extrabold">{nameOf(month)}’s jar</span><span className="text-[15px] text-soft">{n ? `${things(n)} in it` : 'Ready to fill'}</span><Icon name="next" size={20} /></a>
}

function Proud({ month }: { month: string }) {
  const { snap } = useBloom(), kept = snap.prefs.proud?.[month] ?? '', [text, set] = useState(kept), save = () => { if (text.trim() !== kept) void run(act.setProud(month, text)) }
  return <section className="card"><label className="flex flex-col gap-1.5"><span className="font-title text-lg">What am I proud of?</span><textarea rows={2} maxLength={500} className="field [field-sizing:content]" placeholder="One line is plenty" value={text} onChange={(e) => set(e.target.value)} onBlur={save} /></label>{text.trim() !== kept && <button className="btn btn-main mt-2.5" onClick={save}>Keep it</button>}</section>
}
function Month({ month, all }: { month: string; all: Drop[] }) {
  const { snap, today, open } = useBloom(), here = month === monthOf(today), drops = useMemo(() => inMonth(all, month), [all, month]), [got, show] = useState<Drop | null>(null), [shakes, shake] = useState(0), { minutes: time, grew } = useMemo(() => monthFacts(snap, areasOf(snap.prefs.wheel), month), [snap, month]), inside = contents(drops), first = firsts(all).filter((f) => f.date.startsWith(month)), falls = useMemo(() => new Set((here ? drops : []).slice(-12).map((d) => d.key)), [here, drops]), out = got && drops.some((d) => d.key === got.key) ? got : null
  return (
    <>
      <section aria-label={`${nameOf(month)}’s jar`} className="flex flex-col items-center gap-3">
        <div key={shakes} className={shakes ? 'jar-shakes' : ''} role="img" aria-label={drops.length ? `A jar with ${things(drops.length)} in it` : 'An empty jar'}><Glass drops={drops} lid={!here} falls={shakes ? undefined : falls} className="w-[min(64vw,260px)]" /></div>
        {drops.length ? <button className="btn btn-main" onClick={() => { shake(shakes + 1); show(shaken(drops, got?.key ?? null, Math.random())) }}>{shakes ? 'Shake it again' : 'Shake the jar'}</button> : <p className="text-center">{here ? 'Whatever you log drops in here: a finished thing, a small step, a habit, a chapter.' : 'This one stayed empty, and that is fine.'}</p>}
        <div role="status" className="w-full">{out && <button key={shakes} className="pop card flex w-full items-center gap-3 text-left" onClick={() => open(out.open)}><span aria-hidden="true" className="text-4xl leading-none">{out.face ?? LOOKS[out.kind].face}</span><span className="min-w-0 flex-1"><span className="block text-[15px] text-soft">You did this {dayWords(out.date, today)}</span><b className="font-title text-lg leading-tight break-words">{out.text}</b></span><Icon name="next" size={20} /></button>}</div>
      </section>
      {inside.length > 0 && <section aria-labelledby="inside" className="card"><h2 id="inside" className="text-xl">What’s in it</h2><ul className="mt-2 flex flex-col gap-1.5">{inside.map((c) => <li key={c.kind} className="flex items-center gap-3"><span aria-hidden="true" className="w-7 text-center text-xl leading-none">{c.face}</span><span><b className="font-title text-lg">{c.n}</b> {c.words}</span></li>)}{time > 0 && <li className="flex items-center gap-3"><span aria-hidden="true" className="w-7 text-center text-xl leading-none">⏰</span><span><b className="font-title text-lg">{minutes(time)}</b> on the clock</span></li>}</ul>{grew && <p className="mt-3 border-t border-hair pt-3"><span aria-hidden="true">{grew.emoji}</span> <b className="font-extrabold">{grew.name}</b> grew the most {here ? 'so far' : 'this month'}.</p>}</section>}
      {first.length > 0 && <section aria-labelledby="firsts" className="card" style={{ background: 'var(--butter)' }}><h2 id="firsts" className="text-xl">{first.length === 1 ? 'A first' : 'Firsts'}</h2><ul className="mt-2 flex flex-col gap-1.5">{first.map((f) => <li key={f.id} className="flex items-center gap-3"><span aria-hidden="true" className="w-7 flex-none text-center text-xl leading-none">{f.face}</span><span className="min-w-0">{f.text}</span></li>)}</ul></section>}
      <Proud month={month} />
    </>
  )
}
/** `part` is jar, or jar-2027-01 for one month. */
export function Jar({ part }: { part: string }) {
  const { today } = useBloom(), here = monthOf(today), all = useDrops(), asked = /^jar-([12]\d{3}-(?:0[1-9]|1[0-2]))$/.exec(part)?.[1], month = asked && asked <= here ? asked : here, years = [...new Set([...all.map((d) => d.date.slice(0, 4)).filter((y) => y <= here.slice(0, 4)), month.slice(0, 4), here.slice(0, 4)])].sort(), year = month.slice(0, 4), at = years.indexOf(year), to = (m: string) => `#life/${m === here ? 'jar' : `jar-${m}`}`
  useEffect(() => { if (asked) scrollTo({ top: 0 }) }, [asked])
  const yearLink = (y: string) => to(y === here.slice(0, 4) ? here : `${y}-12`)
  return (
    <>
      <TopBack title={`${nameOf(month)}’s jar`} to="life" label="My Life" />
      <Month key={month} month={month} all={all} />
      <section aria-labelledby="shelf"><div className="flex items-center justify-between"><h2 id="shelf" className="text-xl">My jars of {year}</h2>{years.length > 1 && <span className="flex">{at > 0 && <a className="btn-text inline-flex items-center" href={yearLink(years[at - 1]!)}>{years[at - 1]}</a>}{at < years.length - 1 && <a className="btn-text inline-flex items-center" href={yearLink(years[at + 1]!)}>{years[at + 1]}</a>}</span>}</div>
        <ul className="mt-2 grid grid-cols-4 gap-y-4">{LONG.map((name, n) => { const m = `${year}-${String(n + 1).padStart(2, '0')}`, drops = inMonth(all, m), ready = m === here || (m < here && drops.length > 0), look = <><Glass drops={drops} lid={m < here && drops.length > 0} className={`mx-auto h-20 w-auto ${ready ? '' : 'opacity-35'}`} /><span aria-hidden="true" className="block h-2.5 bg-[#d9a066]" /><span className={`block pt-1 text-center text-[15px] ${m === month ? 'font-extrabold' : ''}`}>{name.slice(0, 3)}</span></>
          return <li key={m}>{ready ? <a href={to(m)} aria-current={m === month ? 'page' : undefined} aria-label={`${name}, ${drops.length ? `${things(drops.length)} in it` : 'ready to fill'}`} className="block">{look}</a> : <span aria-hidden="true" className="block">{look}</span>}</li> })}</ul></section>
    </>
  )
}
