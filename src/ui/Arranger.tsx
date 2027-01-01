'use client'
import { run } from './ctx.tsx'
import { useArrange } from './arrange.ts'

/** A plain list for putting things in order, with taps, keys, a finger or a mouse. Every list that can be dragged offers this too. */
export function Arranger({ list, what, save, usual, done }: { list: { id: string; name: string }[]; /** "book", "task". */ what: string; save: (ids: string[]) => Promise<unknown>; usual?: () => Promise<unknown>; done: () => void }) {
  const a = useArrange(list.map((x) => x.id), (ids) => run(save(ids))), by = new Map(list.map((x) => [x.id, x.name])), held = a.picked ? by.get(a.picked) : undefined
  return (
    <div className="mt-2 flex flex-col gap-2">
      <p role="status" className="rounded-[18px] bg-rest px-4 py-2.5">{held ? `Now tap the one whose place “${held}” should take.` : `Tap a ${what}, then tap where it should go. Or hold one and drag it.`}</p>
      <ol {...a.bind} className="movable card flex flex-col gap-2 py-3">{a.ids.flatMap((id) => { const name = by.get(id); return name === undefined ? [] : [<li key={id} data-move={id}><button type="button" aria-pressed={a.picked === id} aria-label={held === undefined ? `Move ${name}` : a.picked === id ? `${name}, leave it here` : `Put ${held} where ${name} is`} onClick={() => a.tap(id)} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl bg-rest px-3.5 py-2 text-left ${a.picked === id ? 'outline-3 outline-accent' : ''}`}><span aria-hidden="true" className="flex flex-none flex-col gap-1">{[0, 1, 2].map((n) => <span key={n} className="block h-0.5 w-4 rounded-full bg-soft" />)}</span><span className="min-w-0 break-words">{name}</span></button></li>] })}</ol>
      <div className="-my-1.5 flex flex-wrap justify-between gap-x-3"><button type="button" className="btn-text -ml-2.5" onClick={done}>Done moving</button>{usual && <button type="button" className="btn-text -mr-2.5" onClick={() => { a.drop(); void run(usual()) }}>Usual order</button>}</div>
    </div>
  )
}
