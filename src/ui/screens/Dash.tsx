'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import * as act from '../../core/actions.ts'
import { dosesOn } from '../../core/health.ts'
import { ticked } from '../../core/items.ts'
import { safe, show } from '../../core/money.ts'
import type { Role, Task } from '../../core/types.ts'
import { itemsOn } from '../../core/study.ts'
import { offersFor, ROLES, roleOf, targetsOf, weekOf } from '../../core/targets.ts'
import { lightAt } from '../../core/day.ts'
import { Icon } from '../art.tsx'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Dialog } from '../parts.tsx'
import { CloudPet } from '../Sky.tsx'
import { YearBuds } from './Year.tsx'
import { Sticker } from '../stickers.tsx'

/** Good morning, what is left in one line, and the bunny. */
export function Hero({ hello }: { hello: string }) {
  const { list: l, now, day } = useBloom(), left = l.all.length
  const line = day.survival ? 'Only the essentials today.' : left === 0 ? (l.done.length ? 'Your list is clear.' : 'Nothing is planned yet.') : left === 1 ? 'One thing is on your list.' : `${left} things are on your list.`
  return (
    <div className="flex items-center gap-1 short:hidden lg:gap-6">
      <div className="min-w-0 flex-1"><p className="font-title text-[clamp(23px,6.6vw,38px)] leading-[1.1]">{hello}</p><p className="mt-1.5">{line}</p></div>
      <div className="decor w-[46%] max-w-[230px] flex-none short:w-[36%]"><CloudPet asleep={lightAt(now) === 'night' || day.energy === 'low'} /></div>
    </div>
  )
}

const Tile = ({ name, tint, children, onClick }: { name: string; tint: string; children: ReactNode; onClick: () => void }) => <li className="w-[148px] flex-none lg:w-auto lg:flex-1"><button onClick={onClick} className="tile flex h-full min-h-[104px] w-full flex-col justify-between gap-2 rounded-[20px] p-3.5 text-left" style={{ '--tint': `var(--${tint})` } as React.CSSProperties}><span className="text-[15px] leading-tight text-soft">{name}</span>{children}</button></li>
const Big = ({ children }: { children: ReactNode }) => <span className="font-title text-xl leading-tight break-words">{children}</span>
/** The day in a few glances. Each tile opens the place it came from. One with nothing to say stays away, except My year, which is the way in. */
export function Glance() {
  const { snap, today, now, list: l, go, open, shape } = useBloom(), left = l.all.reduce((n, t) => n + t.minutes, 0), week = weekOf(snap.tasks, now), did = week.reduce((a, b) => a + b, 0), top = Math.max(1, ...week)
  const at = new Date(now), hm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, next = itemsOn(snap, today).filter((i) => i.kind === 'event' && i.event.start && i.event.start > hm).sort((a, b) => (a.kind === 'event' && b.kind === 'event' ? a.event.start!.localeCompare(b.event.start!) : 0))[0]
  const habits = snap.items.filter((i) => i.kind === 'habit' && i.state === 'on'), cash = shape.pages.some((p) => p.id === 'money') && !snap.prefs.money.hide ? safe(snap, today) : null, doses = dosesOn(snap, today)
  const tiles = [
    left > 0 && <Tile key="left" name="Planned for today" tint="lilac" onClick={() => open({ kind: 'adjust' })}><Big>{minutes(left)}</Big><span aria-hidden="true" className="flex h-2.5 gap-1">{l.all.slice(0, 8).map((t) => <i key={t.id} className="grow-in rounded-full bg-accent opacity-60" style={{ flexGrow: t.minutes }} />)}</span></Tile>,
    next?.kind === 'event' && <Tile key="next" name={`Next, at ${next.event.start}`} tint="sky" onClick={() => go('plan')}><span className="line-clamp-2 leading-tight font-extrabold break-words">{next.title}</span></Tile>,
    habits.length > 0 && <Tile key="habits" name="Habits today" tint="mint" onClick={() => go('life', 'habits')}><span className="sr-only">{habits.filter((i) => ticked(snap, i.id, today)).length} done</span><span aria-hidden="true" className="flex flex-wrap gap-1.5">{habits.slice(0, 6).map((i) => { const on = ticked(snap, i.id, today); return <i key={`${i.id}${on}`} className={`grid size-8 place-items-center rounded-full ${on ? 'pop bg-accent text-bg' : 'bg-card text-soft'}`}><Icon name="sprout" size={18} /></i> })}</span></Tile>,
    doses.length > 0 && <Tile key="meds" name="Medicine" tint="pink" onClick={() => go('life', 'body')}><Big>{doses.every((d) => d.taken) ? 'All ticked' : `${doses.filter((d) => !d.taken).length} waiting`}</Big></Tile>,
    cash && <Tile key="cash" name="Good to spend" tint="butter" onClick={() => go('life', 'money')}><Big>{show(Math.max(0, cash.amount), snap.prefs.money.currency)}</Big></Tile>,
    did > 0 && <Tile key="week" name="Done in 7 days" tint="peach" onClick={() => go('settings', 'help')}><span className="flex items-end justify-between gap-2"><Big>{did}</Big><span aria-hidden="true" className="flex h-9 items-end gap-1">{week.map((n, i) => <i key={i} className="rise w-2 rounded-full bg-accent" style={{ height: `${Math.max(14, (n / top) * 100)}%`, opacity: n ? .75 : .2, animationDelay: `${i * 50}ms` }} />)}</span></span></Tile>,
    <Tile key="year" name="My year" tint="lilac" onClick={() => go('life', 'year')}><YearBuds /></Tile>,
  ].filter(Boolean)
  return tiles.length ? <section aria-label="At a glance"><ul className="shelf -mx-5 px-5 lg:mx-0 lg:flex-wrap lg:px-0">{tiles}</ul></section> : null
}

/** A dream, a deadline and something that keeps life running. An empty place is an offer, never a gap to feel bad about. */
export function Targets() {
  const { snap, today, list: l, open } = useBloom(), due = snap.tasks.filter((t) => t.status === 'open' && t.due !== null && t.due <= today && !l.all.includes(t)), three = targetsOf([...l.all, ...due, ...l.done], snap.items)
  return (
    <section aria-label="Three targets" className="mt-5"><h3 className="text-lg">Three targets</h3>
      <ul className="mt-1.5 flex gap-2">{three.map(({ role, task: t }) => { const r = ROLES.find((x) => x.id === role)!, done = t?.status === 'done'; return (
        <li key={role} className="min-w-0 flex-1"><button aria-label={`${r.name}: ${t ? `${t.title}${done ? ', done' : ''}` : 'pick one'}`} onClick={() => open(t ? { kind: 'task', id: t.id } : { kind: 'target', role })} className={`flex h-full min-h-24 w-full flex-col items-center gap-1 rounded-[18px] px-1.5 py-2.5 text-center ${t ? 'note' : 'border-2 border-dashed border-line'}`} style={t ? { '--tint': `var(--${r.tint})` } as React.CSSProperties : undefined}>
          {done ? <Sticker name="star" size={30} className="pop" /> : <span className="grid size-[30px] place-items-center text-accent"><Icon name={t ? r.icon : 'plus'} size={24} /></span>}<span className="text-[15px] font-extrabold">{r.name}</span>{t && <span className={`line-clamp-2 max-w-full text-[15px] leading-tight break-words ${done ? 'line-through' : ''}`}>{t.title}</span>}</button></li>) })}</ul>
    </section>
  )
}
export function TargetSheet({ role }: { role: Role }) {
  const { snap, today, list: l, open } = useBloom(), r = ROLES.find((x) => x.id === role)!, list = offersFor(role, snap.tasks, snap.items, today, []).slice(0, 6)
  const pick = (id: string) => void run(act.aimToday(id, role)).then((ok) => { if (ok) open(null) })
  return (
    <Dialog title={r.ask} onClose={() => open(null)}>
      <p className="-mt-2 text-soft">{r.about}</p>
      <Capture label="Something new" placeholder="Something new" button="Add" onSaved={pick} />
      {list.length > 0 && <ul className="card divide-y divide-hair py-1">{list.map((t) => <li key={t.id}><button className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => pick(t.id)}><span className="min-w-0 break-words font-extrabold">{t.title}</span><span className="flex-none text-[15px] text-soft">{l.all.includes(t) ? 'On today' : minutes(t.minutes)}</span></button></li>)}</ul>}
    </Dialog>
  )
}

const papers = ['#f7d77b', '#f5a9bd', '#a9c8ee', '#b9dba9', '#cdb6ee', '#f7c19f'], tilts = [-4, 3, -2, 5, -5, 2]
const paperOf = (t: Task, role: Role | null) => (role === 'dream' ? 0 : role === 'deadline' ? 1 : role === 'upkeep' ? 2 : 3 + ((t.id.charCodeAt(0) + t.id.charCodeAt(t.id.length - 1)) % 3))
/** Today's other things as sticky notes. Ticking one sends it to the spike below. */
export function Note({ t, side, n }: { t: Task; side: string; n: number }) {
  const { snap, open } = useBloom(), role = roleOf(t, snap.items)
  return (
    <li className="note relative flex min-h-[124px] flex-col rounded-[6px_6px_22px_6px] p-1 pt-0" style={{ '--tint': papers[paperOf(t, role)], '--tilt': `${n % 2 ? .7 : -.7}deg` } as React.CSSProperties}>
      <button className="mb-2 flex min-h-16 flex-1 items-start px-2.5 pt-3 text-left leading-snug font-extrabold break-words" onClick={() => open({ kind: 'task', id: t.id })}>{t.title}</button>
      <div className="flex items-center justify-between pl-2.5"><span className="text-[15px] leading-tight">{side}</span><button className="grid size-11 flex-none place-items-center rounded-full" aria-label={`Finish ${t.title}`} onClick={() => run(act.complete(t.id))}><span className="size-[26px] rounded-[9px] border-2 border-[#6b4a63] bg-white/60" /></button></div>
    </li>
  )
}
/** The spike: every finished thing of today, stabbed through the middle. A new one drops on. */
export function Spike({ done }: { done: Task[] }) {
  const { snap, now } = useBloom(), seen = useRef<Set<string> | null>(null), stack = done.slice(-9), fresh = (t: Task) => seen.current !== null ? !seen.current.has(t.id) : now - (t.completedAt ?? 0) < 4000 && Date.now() - (t.completedAt ?? 0) < 4000
  const news = new Set(stack.filter(fresh).map((t) => t.id)); useEffect(() => { const s = setTimeout(() => { seen.current = new Set(done.map((t) => t.id)) }, 900); return () => clearTimeout(s) }, [done])
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true" className="decor block w-[104px] flex-none self-end overflow-visible">
      <ellipse cx="60" cy="140" rx="40" ry="8" fill="#b98aa4" /><ellipse cx="60" cy="137" rx="40" ry="8" fill="#dcb3c6" /><path d="M60 138V14" stroke="#9a8aa8" strokeWidth="3.500" strokeLinecap="round" />
      {stack.map((t, i) => <g key={t.id} transform={`translate(60 ${128 - i * 11}) rotate(${tilts[i % 6]})`}><g className={news.has(t.id) ? 'stab' : ''}><path d="M-40-7 34-9l7 12-74 5z" fill={papers[paperOf(t, roleOf(t, snap.items))]} /><path d="M-33 8l74-5-7 6-70 4z" fill="#43264a" opacity=".13" /></g></g>)}
      <path d={`M60 ${128 - stack.length * 11 + 6}V14`} stroke="#9a8aa8" strokeWidth="3.500" strokeLinecap="round" /><path d="M57.500 18 60 6l2.500 12z" fill="#9a8aa8" />
    </svg>
  )
}
/** Habits as plants to tap. */
export function HabitTaps() {
  const { snap, today } = useBloom(), habits = snap.items.filter((i) => i.kind === 'habit' && i.state === 'on').sort((a, b) => a.createdAt - b.createdAt)
  return <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">{habits.map((i) => { const on = ticked(snap, i.id, today); return <li key={i.id}><button aria-pressed={on} aria-label={`${i.title}: ${on ? 'done today' : 'I did it'}`} onClick={() => run(act.tick(i.id))} className={`card flex h-full min-h-24 w-full flex-col items-center gap-1 px-1.5 text-center ${on ? 'bg-deep!' : ''}`}><span key={String(on)} className={`grid size-11 place-items-center rounded-full ${on ? 'pop bg-accent text-bg' : 'bg-rest text-accent'}`}><Icon name={on ? 'check' : 'sprout'} size={24} bold={on} /></span><span className="line-clamp-2 max-w-full text-[15px] leading-tight break-words">{i.title}</span></button></li> })}</ul>
}
