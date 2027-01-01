'use client'
import { useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { removeItem } from '../../core/actions.ts'
import { fromYmd } from '../../core/dates.ts'
import { asleep } from '../../core/day.ts'
import { CHORES, grouped, inBasket, lastDone, packLines, platesOn, sameThing, shoppingIn, thingsIn, toBuy, USUAL_PACK, usualBuys, weekNeeds, weekOf } from '../../core/meals.ts'
import type { Task } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { shareWords } from '../files.ts'
import { Dialog } from '../parts.tsx'

const BOX = 'grid size-7 flex-none place-items-center rounded-lg border-2 border-line', HEAD = 'text-xl', CHIP = 'min-h-11 rounded-full bg-card px-4 text-left shadow-sm'
/** A row with a tick box. The whole row is the button. */
function Tick({ on, name, side, tap, label }: { on: boolean; name: string; side?: string; tap: () => void; label?: string }) {
  return <button className="flex min-h-12 w-full min-w-0 items-center gap-3 py-1.5 text-left" role="checkbox" aria-checked={on} aria-label={label ?? name} onClick={tap}><span className={`${BOX} ${on ? 'border-accent bg-accent text-card' : ''}`} aria-hidden="true">{on ? '✓' : ''}</span><span className={`min-w-0 flex-1 break-words ${on ? 'text-soft line-through' : ''}`}>{name}{side && <span className="block text-[15px] text-soft">{side}</span>}</span></button>
}
/** One box that takes one thing or a whole list. */
function AddBox({ label, hint, save }: { label: string; hint: string; save: (text: string) => Promise<unknown> }) {
  const [text, set] = useState(''), busy = useRef(false)
  const go = async () => { if (!text.trim() || busy.current) return; busy.current = true; try { if (await run(save(text))) set('') } finally { busy.current = false } }
  return <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void go() }}><input className="field" aria-label={label} placeholder={hint} maxLength={2000} enterKeyHint="done" value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-main flex-none">Add</button></form>
}

export function Shopping() {
  const { snap } = useBloom(), need = toBuy(snap.items), got = inBasket(snap.items), again = usualBuys(snap.items), [edit, setEdit] = useState(false), [all, setAll] = useState(false), [said, say] = useState('')
  const typed = snap.tasks.filter((t) => shoppingIn(t, snap.items)), names = [...new Set(typed.flatMap((t) => shoppingIn(t, snap.items)!))]
  return (
    <section aria-label="Shopping list" className="flex flex-col gap-3">
      <h2 className={HEAD}>Shopping list</h2>
      <AddBox label="Add to the shopping list" hint="Milk, eggs, bread" save={(x) => act.addBuys(thingsIn(x))} />
      {typed.length > 0 && <div className="tile flex flex-col gap-2.5 rounded-[24px] p-4" style={{ '--tint': 'var(--butter)' } as React.CSSProperties}><p>You typed {names.length === 1 ? 'this' : 'these'} as {typed.length === 1 ? 'a task' : 'tasks'}: <b className="font-extrabold">{names.slice(0, 6).join(', ')}{names.length > 6 ? ` and ${names.length - 6} more` : ''}</b></p><button className="btn btn-main self-start" onClick={() => run(act.tasksToShopping(typed.map((t) => t.id)))}>Move to the shopping list</button></div>}
      {need.length + got.length === 0 && <p className="text-soft">Nothing to buy. Add one thing, or a few with commas between.</p>}
      {grouped(need).map(([name, list]) => list.length > 0 && <div key={name}>{name && <h3 className="mb-1 text-[17px]">{name}</h3>}<ul className="card divide-y divide-hair py-1">{list.map((i) => <li key={i.id} className="flex items-center gap-2"><Tick on={false} name={i.title} tap={() => void run(act.tickBuy(i.id))} />{edit && <button className="btn-text flex-none" aria-label={`Take ${i.title} off`} onClick={() => void run(removeItem(i.id))}>Take off</button>}</li>)}</ul></div>)}
      {need.length > 0 && <div className="-my-1.5 flex flex-wrap items-center justify-between gap-x-3"><button className="btn-text -ml-2.5" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button><button className="btn-text -mr-2.5" onClick={() => void shareWords(need.map((i) => i.title).join('\n')).then((x) => say(x && (x.startsWith('Copied') ? 'Copied' : x)))}>Share the list</button></div>}
      <p role="status" className="empty:hidden text-[15px] text-soft">{said}</p>
      {got.length > 0 && <section aria-label="In the basket"><h3 className="mb-1 text-[17px]">In the basket</h3><ul className="card divide-y divide-hair py-1">{got.map((i) => <li key={i.id}><Tick on name={i.title} tap={() => void run(act.tickBuy(i.id))} /></li>)}</ul><button className="btn btn-main mt-3" onClick={() => void run(act.doneShopping())}>Done shopping</button></section>}
      {again.length > 0 && <section aria-label="Buy again"><h3 className="text-[17px]">Buy again</h3><ul className="mt-2 flex flex-wrap gap-2">{again.slice(0, all ? 60 : 10).map((i) => <li key={i.id}><button className={CHIP} aria-label={`Buy ${i.title} again`} onClick={() => void run(act.addBuys([i.title]))}>+ {i.title}</button></li>)}</ul>{again.length > 10 && !all && <button className="btn-text -ml-2.5" onClick={() => setAll(true)}>Show more</button>}</section>}
    </section>
  )
}

const dayName = (d: string, today: string) => (d === today ? 'Today' : fromYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }))
export function Week() {
  const { snap, today } = useBloom(), [on, choose] = useState<string | null>(null), need = weekNeeds(snap.items, today)
  return (
    <section aria-label="Meals this week"><h2 className={HEAD}>This week</h2><p className="text-[15px] text-soft">Only the days you want. Empty is fine.</p>
      <ul className="card mt-2 divide-y divide-hair py-1">{weekOf(today).map((d) => { const list = platesOn(snap.items, d); return <li key={d} className="flex items-center gap-3 py-1"><span className={`w-16 flex-none ${d === today ? 'font-extrabold' : ''}`}>{dayName(d, today)}</span><span className="flex min-w-0 flex-1 flex-wrap gap-1.5">{list.map((p) => <span key={p.id} className="flex min-w-0 items-center rounded-2xl bg-[var(--mint)] pl-3"><span className="min-w-0 break-words">{p.title}</span><button className="grid size-11 flex-none place-items-center" aria-label={`Take ${p.title} off ${dayName(d, today)}`} onClick={() => void run(removeItem(p.id))}>×</button></span>)}</span><button className="grid size-11 flex-none place-items-center text-2xl text-accent" aria-label={`Choose a meal for ${dayName(d, today)}`} onClick={() => choose(d)}>+</button></li> })}</ul>
      {need.length > 0 && <button className="btn btn-main mt-3" onClick={() => void run(act.addBuys(need))}>Put {need.length === 1 ? '1 missing thing' : `${need.length} missing things`} on the shopping list</button>}
      {on && <PickMeal date={on} title={dayName(on, today)} onClose={() => choose(null)} />}
    </section>
  )
}
function PickMeal({ date, title, onClose }: { date: string; title: string; onClose: () => void }) {
  const { snap } = useBloom(), meals = snap.items.filter((i) => i.kind === 'meal' && i.title).sort((a, b) => a.title.localeCompare(b.title)), take = (name: string, id: string | null) => act.planMeal(date, name, id)
  const typed = async (x: string) => { const m = meals.find((i) => sameThing(i.title, x)); await take(x, m?.id ?? null); onClose() }
  return (
    <Dialog title={`A meal for ${title === 'Today' ? 'today' : title}`} onClose={onClose}>
      {meals.length > 0 && <ul className="card divide-y divide-hair py-1">{meals.map((i) => <li key={i.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => void run(take(i.title, i.id)).then((ok) => { if (ok) onClose() })}><span className="min-w-0 break-words">{i.title}</span>{i.fields.effort && <span className="flex-none text-[15px] text-soft">{i.fields.effort}</span>}</button></li>)}</ul>}
      <div className="flex flex-wrap gap-2">{['Leftovers', 'Eating out', 'Something easy'].map((x) => <button key={x} className="btn btn-soft" onClick={() => void run(take(x, null)).then((ok) => { if (ok) onClose() })}>{x}</button>)}</div>
      <AddBox label="Something else" hint="Something else" save={typed} />
    </Dialog>
  )
}

/** What to take, with a tick for what is in the bag. */
export function Packing({ fields, put }: { fields: Record<string, string>; put: (p: Record<string, string>) => void }) {
  const [edit, setEdit] = useState(false), list = [...new Set(packLines(fields.pack))], on = new Set(packLines(fields.packed)), left = USUAL_PACK.filter((x) => !list.some((l) => sameThing(l, x))), add = (l: string[]) => put({ pack: [...list, ...l.filter((x) => !list.some((y) => sameThing(x, y)))].join('\n') })
  const flip = (x: string) => { const n = new Set(on); if (!n.delete(x)) n.add(x); put({ packed: list.filter((l) => n.has(l)).join('\n') }) }
  return (
    <section aria-label="Packing list" className="flex flex-col gap-2"><h3 className="text-lg">Packing list{list.length > 0 && <span className="font-body text-[15px] font-normal text-soft"> {list.filter((x) => on.has(x)).length} of {list.length} packed</span>}</h3>
      {list.length > 0 && <ul className="card divide-y divide-hair py-1">{list.map((x) => <li key={x} className="flex items-center gap-2"><Tick on={on.has(x)} name={x} tap={() => flip(x)} />{edit && <button className="btn-text flex-none" aria-label={`Take ${x} off`} onClick={() => put({ pack: list.filter((l) => l !== x).join('\n'), packed: [...on].filter((l) => l !== x).join('\n') })}>Take off</button>}</li>)}</ul>}
      <AddBox label="Add to the packing list" hint="Charger, swimsuit" save={async (x) => add(thingsIn(x))} />
      <div className="flex flex-wrap gap-x-4">{left.length > 2 && <button className="btn-text -ml-2.5" onClick={() => add(left)}>Add the usual things</button>}{list.length > 0 && <button className="btn-text -ml-2.5" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button>}</div>
    </section>
  )
}

const EVERY: Record<string, string> = { day: 'Every day', week: 'Every week', fortnight: 'Every two weeks', month: 'Every month', quarter: 'Every three months', year: 'Every year' }, short = (d: number | string) => (typeof d === 'number' ? new Date(d) : fromYmd(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
export const isChore = (t: Task) => t.areaId === 'home' && !!t.repeat && t.status === 'open'
/** What comes round by itself. Nothing is ever late here: it says when it was last done, and that is all. */
export function Chores() {
  const { snap, today, open } = useBloom(), list = snap.tasks.filter(isChore).sort((a, b) => Number(asleep(a, today)) - Number(asleep(b, today)) || (a.wakes ?? '').localeCompare(b.wakes ?? '') || a.createdAt - b.createdAt), ideas = CHORES.filter(([n]) => !list.some((t) => sameThing(t.title, n))), [more, show] = useState(false)
  return (
    <section aria-label="Comes round" className="flex flex-col gap-2"><h2 className={HEAD}>Comes round</h2>
      {list.length > 0 ? <ul className="card divide-y divide-hair py-1">{list.map((t) => { const last = lastDone(t, snap.tasks), rest = asleep(t, today); return <li key={t.id} className="flex items-center gap-3"><button className={BOX + ' my-2'} aria-label={`Done: ${t.title}`} onClick={() => void run(act.complete(t.id))} /><button className={`min-h-12 min-w-0 flex-1 py-1.5 text-left break-words ${rest ? 'text-soft' : ''}`} onClick={() => open({ kind: 'task', id: t.id })}>{t.title}<span className="block text-[15px] text-soft">{EVERY[t.repeat!]}{last ? `, last done ${short(last)}` : ''}{rest ? `, back ${short(t.wakes!)}` : ''}</span></button></li> })}</ul>
        : <p className="text-soft">Chores that come back by themselves, so you don’t have to remember them.</p>}
      {ideas.length > 0 && (list.length === 0 || more ? <ul className="flex flex-wrap gap-2">{ideas.slice(0, more ? 20 : 4).map(([n, r]) => <li key={n}><button className={CHIP} onClick={() => void run(act.addChore(n, r))}>+ {n}<span className="text-[15px] text-soft">, {EVERY[r]!.toLowerCase()}</span></button></li>)}</ul> : <button className="btn-text -ml-2.5 self-start" onClick={() => show(true)}>Add a chore</button>)}
    </section>
  )
}
