'use client'
import { useEffect, useRef, useState } from 'react'
import * as act from '../../core/actions.ts'
import { linesOf, pictureOf, sayWho, wishOf } from '../../core/become.ts'
import type { FileRow, Item } from '../../core/types.ts'
import { bedsOf, petalsOf, SLOTS, stepsOf } from '../../core/year.ts'
import { Icon } from '../art.tsx'
import { run, useBloom } from '../ctx.tsx'
import { still } from '../Sky.tsx'
import { isPicture, nameOf, Picture } from './Space.tsx'
import { Flower } from './Year.tsx'

const TINTS = ['lilac', 'butter', 'pink', 'mint', 'sky', 'peach'], TILT = [-1.6, 1.2, 1.8, -1.1, .8, -1.8]
/** Phone photos are far larger than a board needs. A smaller copy keeps the board quick; if that fails, the original is used. */
export async function shrink(f: File): Promise<{ name: string; mime: string; data: ArrayBuffer }> {
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', .86)); if (out) return { name: f.name.replace(/\.\w+$/, '.jpg'), mime: 'image/jpeg', data: await out.arrayBuffer() }
  } catch { /* the original will do */ }
  return { name: f.name, mime: f.type || 'application/octet-stream', data: await f.arrayBuffer() }
}
const byHash = (seed: number) => (a: Item, b: Item) => { const h = (i: Item) => [...i.id].reduce((n, c) => (n * 31 + c.charCodeAt(0) + seed * 7919) % 99991, seed); return h(a) - h(b) }

export function Vision() {
  const { snap, open } = useBloom(), [mix, setMix] = useState(0), [adding, setAdding] = useState(false), [playing, play] = useState(false)
  const { on: lines } = linesOf(snap.items), used = new Set(lines.flatMap((l) => wishOf(l, snap.items)?.id ?? [])), dreams = snap.items.filter((i) => i.kind === 'dream' && !used.has(i.id)).sort(mix ? byHash(mix) : (a, b) => b.createdAt - a.createdAt), picOf = (i: Item) => snap.files.find((f) => f.itemId === i.id && isPicture(f.mime))
  return (
    <div className="flex flex-col gap-3">
      {dreams.length > 0 ? <ul key={mix} className="columns-2 gap-3 sm:columns-3" aria-label="Pictures and wishes">{dreams.slice(0, 40).map((i, n) => { const f = picOf(i); return (
        <li key={i.id} className="pin mb-3 break-inside-avoid" style={{ '--tilt': `${TILT[n % 6]}deg`, animationDelay: `${Math.min(n, 12) * 45}ms` } as React.CSSProperties}><button className="tile w-full rounded-[20px] p-2 text-left" style={{ '--tint': f ? 'var(--card)' : `var(--${TINTS[n % 6]})` } as React.CSSProperties} onClick={() => open({ kind: 'item', id: i.id })}>{f && <Picture id={f.id} name="" mime={f.mime} className="min-h-20 w-full rounded-[14px] object-cover" />}<span className={`block px-1 break-words ${f ? 'mt-1 font-extrabold' : 'grid min-h-24 place-items-center text-center font-title text-xl'}`}>{nameOf(i)}</span></button></li>) })}</ul>
        : !adding && <p className="text-soft">Places, people and moments you’d like around you. Nothing here is a task.</p>}
      {adding ? <AddDream onDone={() => setAdding(false)} /> : <div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => setAdding(true)}>Add a picture or wish</button>{dreams.length + lines.length > 1 && <button className="btn btn-soft" onClick={() => play(true)}>Play my year</button>}{dreams.length > 2 && <button className="btn btn-soft" onClick={() => setMix((n) => n + 1)}>Shuffle</button>}</div>}
      {playing && <Show lines={lines} dreams={dreams} picOf={picOf} onClose={() => play(false)} />}
    </div>
  )
}
export function AddDream({ onDone, area }: { onDone: () => void; area?: string }) {
  const [name, setName] = useState(''), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [said, say] = useState('')
  const save = async () => { if (!name.trim() || busy) return; setBusy(true); const pic = file ? await shrink(file) : null; setBusy(false); if (pic && pic.data.byteLength > act.FILE_MAX) { say('That picture is larger than 15 MB. Try a smaller one, or add the words alone.'); return } if (await run(act.addDream(name, pic, undefined, area))) onDone() }
  return (
    <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">What is it?</span><input className="field" required maxLength={120} placeholder="A week by the sea" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="btn btn-soft inline-flex cursor-pointer items-center self-start focus-within:outline-3 focus-within:outline-offset-2"><span className="max-w-60 truncate">{file ? file.name : 'Choose a picture'}</span><input type="file" accept="image/*" className="sr-only" onChange={(e) => { say(''); setFile(e.target.files?.[0] ?? null) }} /></label>
      <p role="status" className="text-[15px] text-soft">{said || 'A picture is optional. It stays on this device, and is not in backups.'}</p>
      <div className="flex gap-2"><button className="btn btn-main" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button><button type="button" className="btn-text" onClick={onDone}>Never mind</button></div>
    </form>
  )
}

/** The year as a slow show, one picture at a time. It waits for a tap when less movement is wanted, and can always be paused. */
function Show({ lines, dreams, picOf, onClose }: { lines: Item[]; dreams: Item[]; picOf: (i: Item) => FileRow | undefined; onClose: () => void }) {
  const { snap } = useBloom(), ref = useRef<HTMLDialogElement>(null), [at, go] = useState(0), [on, set] = useState(() => !still()), goals = bedsOf(snap.items).beds.flatMap((b) => (b.goal ? [{ i: b.goal, slot: b.slot as string }] : [])), all: { i: Item; slot?: string }[] = [...lines.map((i) => ({ i })), ...goals, ...dreams.map((i) => ({ i }))], x = all[at % all.length]!, f = x.i.kind === 'become' ? pictureOf(x.i, snap) : picOf(x.i), say = x.i.kind === 'become' ? sayWho(x.i) : nameOf(x.i), look = SLOTS.find((s) => s.id === x.slot)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close() }, [])
  useEffect(() => { if (!on) return; const t = setTimeout(() => go((n) => n + 1), 5000); return () => clearTimeout(t) }, [on, at])
  const step = (n: number) => { set(false); go((a) => (a + n + all.length) % all.length) }, dark = 'grid size-12 place-items-center rounded-full bg-[#2b2438]/75 text-white'
  return (
    <dialog ref={ref} aria-label="My year" onCancel={(e) => { e.preventDefault(); onClose() }} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#e9dcf7] text-[#43264a]">
      <div key={at} className="show absolute inset-0 grid place-items-center" style={{ background: f ? '#2b2438' : `linear-gradient(#efe4fb, ${look?.petal ?? '#fbdce8'})` }}>{f ? <Picture id={f.id} name="" mime={f.mime} className="slow size-full object-cover" /> : x.slot ? <div className="-mt-24 w-[min(56vw,300px)]"><Flower slot={x.slot} {...petalsOf(stepsOf(x.i, snap.tasks))} /></div> : null}</div>
      <p aria-live="polite" className={`absolute inset-x-5 text-center font-title text-[clamp(26px,8vw,52px)] leading-tight break-words ${f || x.slot ? 'bottom-[calc(108px+env(safe-area-inset-bottom))]' : 'top-1/2 -translate-y-1/2'}`}>{f ? <span className="rounded-2xl bg-[#2b2438]/75 box-decoration-clone px-4 py-1 text-white">{say}</span> : say}</p>
      <div className="absolute inset-x-0 bottom-[calc(28px+env(safe-area-inset-bottom))] flex items-center justify-center gap-4"><button className={dark} aria-label="Back" onClick={() => step(-1)}><Icon name="back" size={26} /></button><button className={dark} aria-label={on ? 'Pause' : 'Play'} onClick={() => set(!on)}><Icon name={on ? 'pause' : 'play'} size={26} /></button><button className={dark} aria-label="Next" onClick={() => step(1)}><Icon name="next" size={26} /></button></div>
      <button className="absolute top-[calc(14px+env(safe-area-inset-top))] right-4 min-h-12 rounded-full bg-[#2b2438]/75 px-5 font-extrabold text-white" onClick={onClose}>Close</button>
    </dialog>
  )
}
