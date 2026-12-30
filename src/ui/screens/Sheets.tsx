'use client'
import { useEffect, useRef, useState } from 'react'
import type { Task } from '../../core/types.ts'
import * as act from '../../core/actions.ts'
import { deleteAll, exportAll, importAll } from '../../core/backup.ts'
import { ymd } from '../../core/dates.ts'
import { lockedFile, seal, unseal } from '../../core/seal.ts'
import { handOver } from '../files.ts'
import { isOpen } from '../../core/shape.ts'
import { BLOCKS } from '../../core/compose.ts'
import { anchorsOn, NOTE_MAX, splitAnchors, suggest } from '../../core/day.ts'
import { MODULES, moduleById } from '../../core/modules.ts'
import { shrink } from '../../steps/shrink.ts'
import { support } from '../../safety/index.ts'
import { minutes, run, useBloom } from '../ctx.tsx'
import { Capture, Choice, Dialog } from '../parts.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'
import { SmartExtras } from '../Voice.tsx'
import { MoneySpace } from './Money.tsx'
import { HealthSpace } from './Health.tsx'
import { StudySpace } from './Study.tsx'
import { PageTile, TaskRow } from './Vault.tsx'

export function PickSheet({ to }: { to: 'today' | 'now' }) {
  const { snap, today, now, open, go } = useBloom(), [all, setAll] = useState(false)
  const mine = to === 'now' ? anchorsOn(snap.tasks, today).filter((t) => t.status === 'open').map((task) => ({ task, reason: 'You picked this for today' })) : []
  const list = [...mine, ...suggest(snap.tasks, today, now)], shown = all ? list : list.slice(0, 3)
  const pick = (id: string) => run(to === 'today' ? act.setAnchor(id) : act.chooseNow(id)).then(() => { open(null); if (to === 'now') go('now') })
  return (
    <Dialog title={to === 'today' ? 'Pick an anchor' : 'Pick one thing'} onClose={() => open(null)}>
      <Capture label="Something new" placeholder="Something new" button="Add" more={to === 'today' ? { anchorDate: today } : {}} onSaved={(id) => { if (to === 'now') void pick(id); else open(null) }} />
      {shown.length > 0 && <ul className="flex flex-col gap-2">{shown.map(({ task, reason }) => <li key={task.id}><button className="card w-full text-left" onClick={() => pick(task.id)}><span className="block font-extrabold break-words">{task.title}</span><span className="block text-[15px] text-soft">{reason}</span></button></li>)}</ul>}
      {!all && list.length > 3 && <button className="btn-text self-start" onClick={() => setAll(true)}>Show everything</button>}
    </Dialog>
  )
}

export function TaskSheet({ id }: { id: string }) {
  const { snap, today, open, go } = useBloom(), t = snap.tasks.find((x) => x.id === id)
  const [title, setTitle] = useState(t?.title ?? ''), [step, setStep] = useState(t?.step ?? ''), [note, setNote] = useState(t?.note ?? '')
  if (!t) return null
  const save = () => { const p: act.TaskEdit = {}; if (title.trim() && title !== t.title) p.title = title; if (step !== (t.step ?? '')) p.step = step; if (note !== t.note) p.note = note; return Object.keys(p).length ? run(act.editTask(id, p)) : Promise.resolve(true) }
  const then = (fn: () => Promise<unknown>) => async () => { if (await save() && await run(fn())) open(null) }
  const sizes = [5, 15, 30, 60]; if (!sizes.includes(t.minutes)) sizes.push(t.minutes)
  return (
    <Dialog title={t.status === 'done' ? 'Finished' : 'This task'} onClose={() => void save().then(() => open(null))}>
      {t.assessmentId && snap.assessments.some((a) => a.id === t.assessmentId) && <button className="btn-text -mt-3 -ml-2.5 self-start text-left" onClick={() => void save().then(() => open({ kind: 'assessment', id: t.assessmentId }))}>A step of {snap.assessments.find((a) => a.id === t.assessmentId)!.title}</button>}
      {t.leftOff && <p className="rounded-2xl bg-rest px-3 py-2 break-words"><span className="block text-[15px] text-soft">Where you left off</span>{t.leftOff}</p>}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">What is it?</span><input className="field" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2.5">
        {t.status === 'open' ? <>
          <button className="btn btn-main" onClick={() => void then(() => act.chooseNow(id))().then(() => go('now'))}>Start this</button>
          {t.anchorDate === today ? <button className="btn btn-soft" onClick={then(() => act.letWait(id))}>Let it wait</button> : <button className="btn btn-soft" onClick={then(() => act.setAnchor(id))}>Anchor for today</button>}
          <button className="btn btn-soft" onClick={then(() => act.complete(id))}>Done</button><button className="btn-text" onClick={then(() => act.drop(id))}>Let it go</button>
        </> : <button className="btn btn-soft" onClick={then(() => act.reopen(id))}>Open it again</button>}
      </div>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">First tiny step</span><input className="field" value={step} maxLength={200} placeholder="Put one cup in the sink" onChange={(e) => setStep(e.target.value)} /></label>
      <Choice label="About how long?" value={t.minutes} options={sizes.sort((a, b) => a - b).map((v) => ({ value: v, label: minutes(v) }))} onPick={(v) => run(act.editTask(id, { minutes: v }))} />
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Must it be done by a day?</span><input type="date" className="field" value={t.due ?? ''} onChange={(e) => run(act.editTask(id, { due: e.target.value || null }))} /></label>
      {t.assessmentId ? <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Hoping to do it on</span><input type="date" className="field" value={t.aim ?? ''} onChange={(e) => run(act.editTask(id, { aim: e.target.value || null }))} /></label> :
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Which page?</span><select className="field" value={t.areaId ?? ''} onChange={(e) => run(act.editTask(id, { areaId: e.target.value || null }))}><option value="">Inbox</option>{MODULES.filter((m) => m.kind === 'page').map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Notes</span><textarea className="field" rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} /></label>
    </Dialog>
  )
}

export function PageSheet({ id }: { id: string }) {
  const { snap, shape, open } = useBloom(), m = moduleById(id)!, all = snap.tasks.filter((t) => t.areaId === id && !t.assessmentId), here = all.filter((t) => t.status === 'open').sort((a, b) => a.minutes - b.minutes || a.createdAt - b.createdAt)
  const done = all.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 20)
  return (
    <Dialog title={m.name} lead={<Sticker name={m.sticker} size={56} />} onClose={() => open(null)}>
      {id === 'study' && <StudySpace />}
      {id === 'body' && <HealthSpace />}
      {id === 'money' && <MoneySpace />}
      {id === 'money' && <h3 className="text-xl">Money tasks</h3>}
      {id === 'body' && <h3 className="text-xl">Health tasks</h3>}
      {id === 'study' && <h3 className="text-xl">Other study tasks</h3>}
      <Capture label={`Add to ${m.name}`} placeholder={`Add to ${m.name}`} button="Add" more={{ areaId: id }} />
      {here.length ? <ul className="card divide-y divide-rest py-1">{here.map((t) => <TaskRow key={t.id} t={t} />)}</ul> : <p className="text-soft">{m.about}. Nothing here yet.</p>}
      {done.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Finished lately</summary><ul className="card mt-2 divide-y divide-rest py-1">{done.map((t) => <TaskRow key={t.id} t={t} />)}</ul></details>}
      {!here.length && !shape.busy.includes(id) && <button className="btn-text -ml-2.5 self-start" onClick={() => run(act.setModule(id, false)).then(() => open(null))}>Tuck this page away</button>}
    </Dialog>
  )
}

type Why = 'where' | 'many' | 'tired' | 'afraid' | 'dull'
const whys: { id: Why; label: string; sticker: StickerName }[] = [
  { id: 'where', label: 'I don’t know where to start', sticker: 'cloud' }, { id: 'many', label: 'There’s too much to choose from', sticker: 'star' }, { id: 'tired', label: 'I have no energy', sticker: 'mist' },
  { id: 'afraid', label: 'I’m afraid of getting it wrong', sticker: 'heart' }, { id: 'dull', label: 'It’s boring', sticker: 'flower' },
]
const spice = ['Put on one song and stop when it ends.', 'Take it to a different room or chair.', 'Get a drink you like, then begin.', 'Race it: how much fits in five minutes?', 'Sit near someone, or call a friend while you do it.']
/** Always ends in one small thing to do. Nothing chosen here is stored. */
export function StuckSheet() {
  const { snap, today, now, nowTask, open, go } = useBloom(), [why, setWhy] = useState<Why | null>(null), [n, setN] = useState(0), [step, setStep] = useState<string | null>(null)
  const pool: Task[] = [...splitAnchors(anchorsOn(snap.tasks, today), 3).active.filter((t) => t.status === 'open'), ...suggest(snap.tasks, today, now).map((x) => x.task)]
  const t = why === 'many' ? pool[n % Math.max(1, pool.length)] : nowTask ?? pool[0]
  const first = t && !step ? shrink(t.title, 'normal') : null
  const shown = step ?? t?.step ?? (first?.result === 'step' ? first.step : null), medical = first?.result === 'medical'
  const begin = (withStep: string | null) => async () => {
    if (!t) return
    if (await run((async () => { if (withStep && withStep !== t.step) await act.editTask(t.id, { step: withStep }); await act.startTimer(t.id, why === 'tired' ? 2 : 5) })())) { open(null); go('now') }
  }
  const smaller = () => { if (!t || !shown) return; const r = shrink(t.title, 'smaller', shown); if (r.result === 'step') setStep(r.step) }
  const stepCard = t && (shown ? <div className="card"><p className="text-soft">{t.title}</p><p className="mt-1 font-title text-2xl break-words">{shown}</p></div> : <div className="card"><p className="font-extrabold break-words">{t.title}</p><p className="mt-1">{medical ? 'Changes to medicine are best made with a doctor or pharmacist, so there’s no step here.' : 'What is the very first thing your hands would do? Do only that.'}</p></div>)
  const go5 = <button className="btn btn-main" onClick={begin(shown)}>Start {why === 'tired' ? 2 : 5} minutes</button>
  const back = <button className="btn-text -ml-2.5 self-start" onClick={() => { setWhy(null); setStep(null); setN(0) }}>It’s something else</button>
  return (
    <Dialog title={why ? { where: 'Just this first', many: 'I’ll pick one for you', tired: 'Then we go gently', afraid: 'Make a bad first version', dull: 'Add something nice to it' }[why] : 'What’s it like right now?'} onClose={() => open(null)}>
      {!why ? <ul className="flex flex-col gap-2.5">{whys.map((w) => <li key={w.id}><button className="card flex w-full items-center gap-3 text-left font-extrabold" onClick={() => setWhy(w.id)}><Sticker name={w.sticker} size={48} />{w.label}</button></li>)}</ul>
        : why === 'tired' ? <><p>You can do less today. That’s allowed.</p><div className="flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => run(act.setSurvival(true)).then(() => { open(null); go('today') })}>Only the essentials today</button><button className="btn btn-soft" onClick={() => run(act.setEnergy('low')).then(() => { open(null); go('today') })}>Make it a Misty day</button></div>{t && !medical && <><p className="text-soft">Or two minutes, then stop:</p>{stepCard}<button className="btn btn-soft self-start" onClick={begin(shown)}>Start 2 minutes</button></>}{back}</>
        : !t ? <><p>Nothing is saved yet. What is taking up space in your head?</p><Capture label="What’s on your mind?" placeholder="What’s on your mind?" button="Save" />{back}</>
        : <>
          {why === 'afraid' && <p>Nobody sees it but you. Five messy minutes, and you can throw it away afterwards.</p>}
          {why === 'dull' && <p className="font-extrabold">{spice[n % spice.length]}</p>}
          {stepCard}
          <div className="flex flex-wrap gap-2.5">{go5}
            {why === 'many' && pool.length > 1 && <button className="btn btn-soft" onClick={() => { setStep(null); setN(n + 1) }}>Not that one</button>}
            {why === 'dull' && <button className="btn btn-soft" onClick={() => setN(n + 1)}>Another idea</button>}
            {(why === 'where' || why === 'afraid') && shown && <button className="btn btn-soft" onClick={smaller}>Smaller</button>}
          </div>{back}
        </>}
    </Dialog>
  )
}

function Switch({ name, about, on, words, onClick }: { name: string; about: string; on: boolean; words: [string, string]; onClick: () => void }) {
  return <li className="flex items-center justify-between gap-3 py-2"><span><span className="block font-extrabold">{name}</span><span className="block text-[15px] text-soft">{about}</span></span><button role="switch" aria-checked={on} aria-label={name} className={`btn flex-none ${on ? 'btn-on' : 'btn-soft'}`} onClick={onClick}>{on ? words[0] : words[1]}</button></li>
}
export function FitsSheet() {
  const { snap, shape, open } = useBloom(), [ask, setAsk] = useState(false), [said, say] = useState(''), file = useRef<HTMLInputElement>(null)
  const yes = snap.offers.filter((o) => o.yes)
  const [pass, setPass] = useState(''), [shut, setShut] = useState<string | null>(null), [open2, setOpen2] = useState('')
  const save = async () => { const text = await exportAll(); if (await handOver(`bloom-backup-${ymd()}${pass ? '-locked' : ''}.json`, pass ? await seal(text, pass) : text, 'application/json')) { setPass(''); say(pass ? 'Locked backup made. Keep the password somewhere safe: nobody can open the file without it.' : 'Backup file made.'); await run(act.backedUp()) } }
  const take = async (text: string) => { const n = await importAll(text); say(n ? `Brought in ${n} ${n === 1 ? 'thing' : 'things'}.` : 'Everything in that file is already here.') }
  const bring = async (f: File | undefined) => { if (!f) return; try { if (f.size > 50_000_000) throw new Error('That file is too large.'); const t = await f.text(); if (lockedFile(t)) { setShut(t); setOpen2(''); say('') } else await take(t) } catch (e) { say((e as Error).message) } }
  const unlock = async () => { try { await take(await unseal(lockedFile(shut!)!, open2)); setShut(null) } catch (e) { say((e as Error).message) } }
  return (
    <Dialog title="How Bloom fits you" onClose={() => open(null)}>
      <p>Bloom looks at what you save here and may offer a change. It asks first, one at a time. Your planner stays on this device. Music you play, and any extra you switch on yourself, connect to other companies.</p>
      <section><h3 className="text-xl">Changes you said yes to</h3>
        {yes.length ? <ul className="card mt-2 divide-y divide-rest py-1">{yes.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2"><span>{o.id === 'timer' ? `Timers start at ${o.value} minutes` : `${moduleById(o.id.slice(5))?.name} tucked away`}</span><button className="btn btn-soft flex-none" onClick={() => run(act.takeBack(o.id))}>Change back</button></li>)}</ul> : <p className="mt-1 text-soft">None yet. The first offers come after a few weeks of use.</p>}
      </section>
      <section><h3 className="text-xl">Today’s layout</h3>
        <div className="mt-2 flex flex-col gap-4">
          <Choice label="Show anchors" value={snap.prefs.anchorView} options={[{ value: 'auto', label: 'As it fits' }, { value: 'cards', label: 'All as cards' }, { value: 'single', label: 'One at a time' }, { value: 'clock', label: 'Along the clock' }]} onPick={(v) => run(act.setAnchorView(v))} />
          <fieldset><legend className="font-title text-lg">Always keep on Today</legend><ul className="card mt-1.5 divide-y divide-rest py-1">{BLOCKS.filter((b) => b.canPin).map((b) => { const on = snap.prefs.pins.includes(b.id); return <Switch key={b.id} name={b.name} about={b.about} on={on} words={['Pinned', 'Pin']} onClick={() => run(act.togglePin(b.id))} /> })}</ul></fieldset>
          <ul className="card py-1"><Switch name="Lock this layout" about="Nothing rearranges. Survival mode still works" on={!!snap.prefs.lockedLayout} words={['Locked', 'Lock']} onClick={() => run(act.lockLayout(snap.prefs.lockedLayout ? null : shape.workspace.blocks))} /></ul>
          <Choice label="Offer me changes" value={snap.prefs.offers} options={[{ value: 'normal', label: 'Now and then' }, { value: 'seldom', label: 'Rarely' }, { value: 'off', label: 'Never' }]} onPick={(v) => run(act.setLook({ offers: v }))} />
        </div>
      </section>
      <section><h3 className="text-xl">How it looks</h3>
        <div className="mt-2 flex flex-col gap-4">
          <Choice label="Letters" value={snap.prefs.letters} options={[{ value: 'airy', label: 'Airy' }, { value: 'story', label: 'Storybook' }, { value: 'clear', label: 'Clear' }]} onPick={(v) => run(act.setLook({ letters: v }))} />
          <Choice label="Size of words" value={snap.prefs.size} options={[{ value: 'normal', label: 'Usual' }, { value: 'large', label: 'Larger' }]} onPick={(v) => run(act.setLook({ size: v }))} />
          <Choice label="Colour" value={snap.prefs.theme} options={[{ value: 'cream', label: 'Cream' }, { value: 'lilac', label: 'Lilac' }, { value: 'blossom', label: 'Rose' }, { value: 'mint', label: 'Sage' }, { value: 'sky', label: 'Powder blue' }]} onPick={(v) => run(act.setLook({ theme: v }))} />
          <Choice label="Light or dark" value={snap.prefs.mode} options={[{ value: 'auto', label: 'Same as device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onPick={(v) => run(act.setLook({ mode: v }))} />
          <ul className="card py-1"><Switch name="Fewer stickers" about="Hides the ones that are only for show" on={snap.prefs.calm} words={['On', 'Off']} onClick={() => run(act.setLook({ calm: !snap.prefs.calm }))} /></ul>
        </div>
      </section>
      <section><h3 className="text-xl">Extras</h3><ul className="card mt-2 divide-y divide-rest py-1">{MODULES.filter((m) => m.kind === 'tool').map((m) => { const on = isOpen(snap, m); return <Switch key={m.id} name={m.name} about={m.about} on={on} words={['On', 'Off']} onClick={() => run(act.setModule(m.id, !on))} /> })}</ul></section>
      <SmartExtras />
      <section><h3 className="text-xl">Your open pages</h3><p className="mt-1">{shape.pages.map((m) => m.name).join(', ')}</p><button className="btn-text -ml-2.5" onClick={() => run(act.resetShape())}>Put everything back to how it came</button></section>
      {snap.history.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">What has changed</summary><ul className="card mt-2 divide-y divide-rest py-1">{snap.history.map((h) => <li key={h.id} className="py-2"><span className="block text-[15px] text-soft">{new Date(h.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</span>{h.text}</li>)}</ul></details>}
      <section><h3 className="text-xl">Your data</h3><p className="mt-1">It lives in this browser only. Clearing the browser’s data erases it, so save a backup now and then. Recordings and linked accounts are not in the file.</p>
        <p className="mt-1 text-[15px] text-soft">{snap.prefs.backupOn ? `Last backup on this device: ${new Date(`${snap.prefs.backupOn}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : 'No backup from this device yet.'}</p>
        <label className="mt-2 flex flex-col gap-1.5"><span className="font-extrabold">Lock it with a password, if you like</span><input type="password" autoComplete="new-password" className="field" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
        <div className="mt-2 flex flex-wrap gap-2.5"><button className="btn btn-soft" onClick={() => void save()}>{pass ? 'Save a locked backup' : 'Save a backup'}</button><button className="btn btn-soft" onClick={() => file.current?.click()}>Bring in a backup</button><input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = '' }} /></div>
        {shut && <form className="card mt-2" onSubmit={(e) => { e.preventDefault(); void unlock() }}><label className="flex flex-col gap-1.5"><span className="font-extrabold">This backup is locked. What is its password?</span><input type="password" autoComplete="off" className="field" value={open2} onChange={(e) => setOpen2(e.target.value)} /></label><div className="mt-2 flex gap-2.5"><button className="btn btn-main">Open it</button><button type="button" className="btn btn-soft" onClick={() => setShut(null)}>Never mind</button></div></form>}
        <p className="mt-2 text-[15px] text-soft">FirstStep backups work too. Their open tasks come across.</p><p role="status">{said}</p>
        {ask ? <div className="card mt-2"><p>Everything in Bloom on this device will be gone. This can’t be undone.</p><div className="mt-2 flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => void deleteAll().then(() => open(null))}>Delete everything</button><button className="btn btn-soft" onClick={() => setAsk(false)}>Keep it</button></div></div> : <button className="btn-text -ml-2.5" onClick={() => setAsk(true)}>Delete everything</button>}
      </section>
    </Dialog>
  )
}

export function SupportSheet({ onClose, onOther }: { onClose: () => void; onOther: () => void }) {
  return (
    <Dialog title={support.title} onClose={onClose}>
      {support.body.map((p) => <p key={p}>{p}</p>)}
      <a className="btn btn-main" href={support.link.url} target="_blank" rel="noreferrer">{support.link.label}</a><p className="text-soft">{support.privacy}</p><button className="btn btn-soft" onClick={onOther}>{support.notCrisis}</button>
    </Dialog>
  )
}

export function Welcome() {
  const [busy, setBusy] = useState(false), done = (id: string | null) => { setBusy(true); void run(act.finishWelcome(id)).then(() => setBusy(false)) }
  useEffect(() => { void navigator.storage?.persist?.() }, [])
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 pt-8 pb-10" inert={busy}>
      <Sticker name="flower" size={130} tilt={-4} className="self-center" /><h1 className="text-center text-[34px]">Hello. I’m Bloom.</h1><p className="text-center text-soft">Grow at your own pace.</p>
      <p className="text-center">A small planner for your whole life. It starts with two pages, Home and Me, and grows when you need more.</p>
      <h2 className="text-xl">What else is on your mind these days?</h2>
      <div className="grid grid-cols-2 gap-2.5">{MODULES.filter((m) => m.kind === 'page' && m.starts === 'tucked').map((m) => <PageTile key={m.id} m={m} onClick={() => done(m.id)} />)}</div>
      <button className="btn btn-soft" onClick={() => done(null)}>Not sure yet</button><p className="text-center text-[15px] text-soft">You can open or tuck away any page later. What you write stays on this device.</p>
    </main>
  )
}
