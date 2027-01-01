'use client'
import { useRef, useState, type ReactNode } from 'react'
import { brandName } from '../../calendar/types.ts'
import * as act from '../../core/actions.ts'
import { exportAll, importAll } from '../../core/backup.ts'
import { BLOCKS } from '../../core/compose.ts'
import { ymd } from '../../core/dates.ts'
import { MODULES, moduleById, type ModuleDef } from '../../core/modules.ts'
import { lockedFile, seal, unseal } from '../../core/seal.ts'
import { isOpen, noticed } from '../../core/shape.ts'
import { BACK, EVERY } from '../../core/still.ts'
import { setDevice } from '../../core/device.ts'
import { chime, readySound } from '../chime.ts'
import { run, useBloom, useDevice } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Music } from '../Music.tsx'
import { Choice, Switch } from '../parts.tsx'
import { Sticker, type StickerName } from '../stickers.tsx'
import { SmartExtras } from '../Voice.tsx'
import { CalendarPage } from './CalendarLink.tsx'
import { EraseAll } from './Reset.tsx'

interface Group { id: string; name: string; about: string; sticker: StickerName; page: () => ReactNode }
const groups: Group[] = [
  { id: 'look', name: 'Appearance', about: 'Colour, dark mode, font, text size', sticker: 'flower', page: Look },
  { id: 'today', name: 'Edit Today', about: 'What shows on Today', sticker: 'sun', page: EditToday },
  { id: 'spaces', name: 'Spaces', about: 'Which parts of life have a space', sticker: 'home', page: Spaces },
  { id: 'timer', name: 'Timer and sounds', about: 'Usual length, “Still there?” check-ins', sticker: 'star', page: Timer },
  { id: 'calendar', name: 'Calendar', about: 'Link Google, Apple or Outlook', sticker: 'calendar', page: CalendarPage },
  { id: 'music', name: 'Music', about: 'Spotify and saved links', sticker: 'heart', page: MusicPage },
  { id: 'help', name: 'Suggestions', about: 'Typing help and changes Bloom may offer', sticker: 'cloud', page: Suggestions },
  { id: 'data', name: 'Backup and data', about: 'Save a copy, restore, erase', sticker: 'book', page: Data },
  { id: 'about', name: 'About Bloom', about: 'Privacy and version', sticker: 'case', page: About },
]
const names: Record<string, string> = { today: 'Today', now: 'Now', plan: 'Plan', life: 'My Life' }

export function Settings() {
  const { part, from } = useBloom(), g = groups.find((x) => x.id === part)
  const Page = g?.page
  return (
    <>
      <header><a href={g ? '#settings' : `#${from}`} className="btn-text -ml-2.5 inline-flex items-center">‹ {g ? 'Settings' : names[from]}</a><h1 className="text-[clamp(24px,8vw,32px)]">{g ? g.name : 'Settings'}</h1></header>
      {Page ? <Page /> : (
        <ul className="card divide-y divide-hair py-1">{groups.map((x) => (
          <li key={x.id}><a href={`#settings/${x.id}`} className="flex min-h-16 items-center gap-3 py-2"><Sticker name={x.sticker} size={40} /><span className="min-w-0 flex-1"><span className="block font-extrabold">{x.name}</span><span className="block text-[15px] text-soft">{x.about}</span></span><span aria-hidden="true" className="text-2xl text-soft">›</span></a></li>
        ))}</ul>
      )}
    </>
  )
}

function Look() {
  const { snap: { prefs: p } } = useBloom()
  return <>
    <Choice label="Colour" value={p.theme} options={[{ value: 'cream', label: 'Cream' }, { value: 'lilac', label: 'Lilac' }, { value: 'blossom', label: 'Rose' }, { value: 'mint', label: 'Sage' }, { value: 'sky', label: 'Powder blue' }, { value: 'quiet', label: 'Quiet' }]} onPick={(v) => run(act.setLook({ theme: v }))} />
    {p.theme === 'quiet' && <p className="-mt-2 text-soft">Soft greys, no pictures and nothing that moves. Everything else stays the same.</p>}
    <Choice label="Light or dark" value={p.mode} options={[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onPick={(v) => run(act.setLook({ mode: v }))} />
    <Choice label="Font" value={p.letters} options={[{ value: 'airy', label: 'Airy' }, { value: 'story', label: 'Storybook' }, { value: 'clear', label: 'Clear' }]} onPick={(v) => run(act.setLook({ letters: v }))} />
    <Choice label="Text size" value={p.size} options={[{ value: 'normal', label: 'Usual' }, { value: 'large', label: 'Larger' }]} onPick={(v) => run(act.setLook({ size: v }))} />
    <ul className="card py-1"><Switch name="Fewer pictures" about="Hides the sky, the bunny and everything else that is only for show" on={p.calm} onClick={() => run(act.setLook({ calm: !p.calm }))} />{!p.calm && p.theme !== 'quiet' && <Switch name="Moving sky" about="Clouds drift and finished things burst into confetti. It also stops when your phone asks for less movement" on={p.moving !== false} onClick={() => run(act.setLook({ moving: p.moving === false }))} />}</ul>
  </>
}

function EditToday() {
  const { snap, shape, go } = useBloom(), p = snap.prefs, locked = !!p.lockedLayout
  return <>
    <p>Your next task always comes first, then anything booked or due and medicines waiting. Switch on what else you’d like to see every day.</p>
    <ul className="card divide-y divide-hair py-1">{BLOCKS.filter((b) => b.canPin && (b.id !== 'garden' || snap.items.some((i) => i.kind === 'habit'))).map((b) => <Switch key={b.id} name={b.name} about={b.about} on={p.pins.includes(b.id)} onClick={() => run(act.togglePin(b.id))} />)}</ul>
    <ul className="card divide-y divide-hair py-1"><Switch name="At a glance" about="Small tiles at the top: time planned, what’s next, habits" on={p.glance !== false} onClick={() => run(act.setLook({ glance: p.glance === false }))} /><Switch name="Three targets" about="A dream, a deadline and something that keeps life running" on={p.targets !== false} onClick={() => run(act.setLook({ targets: p.targets === false }))} /><Switch name="Bookshelf" about="This month’s books, filling with colour as you read" on={p.shelf !== false} onClick={() => run(act.setLook({ shelf: p.shelf === false }))} /><Switch name="Ask how I am first" about="The weather question before the day’s list. You can always skip it" on={p.askFirst !== false} onClick={() => run(act.setAsk(p.askFirst === false))} /><Switch name="Waiting mode" about="When something is booked in the next three hours, Today keeps the time for you" on={p.waiting !== false} onClick={() => run(act.setWaiting(p.waiting === false))} /></ul>
    <Choice label="Show my tasks" value={p.anchorView} options={[{ value: 'auto', label: 'Automatic' }, { value: 'cards', label: 'Next one, then a list' }, { value: 'single', label: 'Only the next one' }, { value: 'clock', label: 'With times' }]} onPick={(v) => run(act.setAnchorView(v))} />
    <ul className="card py-1"><Switch name="Lock this layout" about="Today stops changing with your day. Survival mode still works" on={locked} onClick={() => run(act.lockLayout(locked ? null : shape.workspace.blocks))} /></ul>
    <button className="btn btn-main" onClick={() => go('today')}>See Today</button>
    <button className="btn-text self-center" onClick={() => run(act.resetShape())}>Reset the layout</button>
  </>
}

function Spaces() {
  const { snap, shape } = useBloom()
  const [edit, setEdit] = useState(false), all = [...shape.pages, ...shape.waiting].filter((m) => m.id !== 'journal'), order = MODULES.map((m) => m.id)
  const row = (m: ModuleDef) => { const on = shape.pages.includes(m), busy = shape.busy.includes(m.id); return edit ? <Rename key={m.id} m={m} /> : <Switch key={m.id} name={m.name} about={busy ? 'Holds something of yours, so it stays' : m.about} on={on} disabled={busy} onClick={() => run(act.setModule(m.id, !isOpen(snap, m)))} /> }
  return <><p>Switch on a space when you need it. Hiding one deletes nothing.</p><ul className="card divide-y divide-hair py-1">{all.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(row)}</ul><button className="btn btn-soft" onClick={() => setEdit(!edit)}>{edit ? 'Finish renaming' : 'Rename spaces'}</button></>
}
/** The person's own word for a part of life. Left empty, Bloom's name comes back. */
function Rename({ m }: { m: ModuleDef }) {
  const own = moduleById(m.id)!.name, save = (v: string) => { if (v.trim() !== m.name) void run(act.renameSpace(m.id, v)) }
  return <li className="py-2"><label className="flex items-center gap-3"><span className="w-24 flex-none text-[15px] break-words text-soft">{own}</span><input className="field" aria-label={`Name for ${own}`} maxLength={30} defaultValue={m.name} placeholder={own} onBlur={(e) => save(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label></li>
}

function Tool({ id, name, about }: { id: string; name?: string; about?: string }) {
  const { snap } = useBloom(), m = moduleById(id)!, on = isOpen(snap, m)
  return <Switch name={name ?? m.name} about={about ?? m.about} on={on} onClick={() => run(act.setModule(id, !on))} />
}
function Timer() {
  const { snap: { prefs: p } } = useBloom(), s = p.still, usual = p.timerByHand ? p.timerMin : 15, [said, say] = useState(''), awake = !!useDevice().awake
  const sizes = [...new Set([5, 10, 15, 25, 45, usual])].sort((a, b) => a - b)
  return <>
    <Choice label="New tasks take" value={usual} options={sizes.map((v) => ({ value: v, label: `${v} min` }))} onPick={(v) => run(act.setTimerMin(v))} />
    <section><h2 className="text-xl">“Still there?”</h2><p className="mt-1 text-soft">Asks now and then while a timer runs: still on it, finished, or moved to something else? It asks less often when you’re on a roll. It also asks when a pause or a break runs long.</p>
      <ul className="card mt-2 divide-y divide-hair py-1"><Switch name="Check in with me" on={s.on} onClick={() => run(act.setStill({ on: !s.on }))} />
        {s.on && <Switch name="Play a soft sound" on={s.sound} onClick={() => run(act.setStill({ sound: !s.sound }))} />}{s.on && s.sound && <Switch name="No sound at night" about="From 22:00 to 7:00" on={s.nightQuiet} onClick={() => run(act.setStill({ nightQuiet: !s.nightQuiet }))} />}</ul></section>
    {s.on && <Choice label="How often?" value={s.every} options={EVERY.map((v) => ({ value: v, label: v ? `After ${v} min` : 'Only when time’s up' }))} onPick={(v) => run(act.setStill({ every: v }))} />}
    {s.on && <Choice label="When a pause or a break runs long" about="A break also asks once its time is up." value={s.back ?? 10} options={BACK.map((v) => ({ value: v, label: v ? `After ${v} min` : 'Don’t ask' }))} onPick={(v) => run(act.setStill({ back: v }))} />}
    <ul className="card py-1"><Switch name="Keep the screen on" about="While a clock or a break runs, on this device. Uses more battery." on={awake} onClick={() => setDevice({ awake: !awake })} /></ul>
    {s.on && s.sound && <div><button className="btn btn-soft" onClick={() => { readySound(); void chime().then((ok) => say(ok ? 'That’s the sound. If you heard nothing, check the volume and the silent switch.' : 'This device would not play it.')) }}>Play the sound</button><p role="status" className="mt-1">{said}</p></div>}
    <p className="text-[15px] text-soft">Questions and sounds come while Bloom is open on the screen. A phone pauses Bloom when you lock it or switch apps, so the question waits for you instead. The clock itself never stops, and keeping the screen on lets the sound through.</p>
    <ul className="card py-1"><Tool id="catcher" about="A place on Now to park a stray thought" /></ul>
  </>
}
function MusicPage() { return <><ul className="card py-1"><Tool id="music" name="Show music on Now" about="Spotify and your saved links" /></ul><Music /></> }

function Suggestions() {
  const { snap, now } = useBloom(), seen = noticed(snap, now), yes = snap.offers.filter((o) => o.yes)
  return <>
    <ul className="card py-1"><Tool id="typing" about="Offers to finish your words. Nothing leaves this device" /></ul>
    <Choice label="Offer me changes to the layout" value={snap.prefs.offers} options={[{ value: 'normal', label: 'Now and then' }, { value: 'seldom', label: 'Rarely' }, { value: 'off', label: 'Never' }]} onPick={(v) => run(act.setLook({ offers: v }))} />
    <p className="-mt-2 text-[15px] text-soft">Bloom looks at what you save here and may offer one small change. It always asks first.</p>
    <section aria-label="What Bloom has noticed"><h2 className="text-xl">What Bloom has noticed</h2>{seen.length ? <ul className="card mt-2 divide-y divide-hair py-1">{seen.map((x) => <li key={x} className="py-2.5">{x}</li>)}</ul> : <p className="mt-1 text-soft">Not enough to go on yet. It needs about two weeks of finished things.</p>}<p className="mt-2 text-[15px] text-soft">Counts from your tasks and timers, on this device. They say what happened, not why, and nothing about you as a person.</p></section>
    {yes.length > 0 && <section><h2 className="text-xl">Changes you said yes to</h2><ul className="card mt-2 divide-y divide-hair py-1">{yes.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2"><span>{o.id === 'timer' ? `New tasks take ${o.value} minutes` : o.id === 'ask' ? 'Bloom stopped asking about your weather' : o.id === 'pin-garden' ? 'Your habits are on Today' : o.id === 'rhythm' ? 'A line in How I work best' : `${moduleById(o.id.slice(5))?.name} is hidden`}</span><button className="btn btn-soft flex-none" onClick={() => run(act.takeBack(o.id))}>Change back</button></li>)}</ul></section>}
    {snap.history.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">What has changed</summary><ul className="card mt-2 divide-y divide-hair py-1">{snap.history.map((h) => <li key={h.id} className="py-2"><span className="block text-[15px] text-soft">{new Date(h.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</span>{h.text}</li>)}</ul></details>}
    <SmartExtras />
  </>
}

function Data() {
  const { snap } = useBloom(), [said, say] = useState(''), file = useRef<HTMLInputElement>(null)
  const [pass, setPass] = useState(''), [shut, setShut] = useState<string | null>(null), [open2, setOpen2] = useState('')
  const save = async () => { const text = await exportAll(); if (await handOver(`bloom-backup-${ymd()}${pass ? '-locked' : ''}.json`, pass ? await seal(text, pass) : text, 'application/json')) { setPass(''); say(pass ? 'Locked backup made. Keep the password somewhere safe: nobody can open the file without it.' : 'Backup file made.'); await run(act.backedUp()) } }
  const take = async (text: string) => { const n = await importAll(text); say(n ? `Brought in ${n} ${n === 1 ? 'thing' : 'things'}.` : 'Everything in that file is here.') }
  const bring = async (f: File | undefined) => { if (!f) return; try { if (f.size > 50_000_000) throw new Error('That file is too large.'); const t = await f.text(); if (lockedFile(t)) { setShut(t); setOpen2(''); say('') } else await take(t) } catch (e) { say((e as Error).message) } }
  const unlock = async () => { try { await take(await unseal(lockedFile(shut!)!, open2)); setShut(null) } catch (e) { say((e as Error).message) } }
  return <>
    <p>Everything lives in this browser, on this device only. Clearing the browser’s data erases it, so save a backup now and then.</p>
    <section className="card" aria-labelledby="save"><h2 id="save" className="text-xl">Save a backup</h2>
      <p className="mt-1 text-[15px] text-soft">{snap.prefs.backupOn ? `Last one from this device: ${new Date(`${snap.prefs.backupOn}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : 'None from this device yet.'} Recordings and linked accounts are not in the file.</p>
      <label className="mt-3 flex flex-col gap-1.5"><span className="font-extrabold">Lock it with a password, if you like</span><input type="password" autoComplete="new-password" className="field" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
      <button className="btn btn-main mt-3" onClick={() => void save()}>{pass ? 'Save a locked backup' : 'Save a backup'}</button></section>
    <section className="card" aria-labelledby="restore"><h2 id="restore" className="text-xl">Restore a backup</h2><p className="mt-1 text-[15px] text-soft">Adds what is in the file to what is here. FirstStep backups work too.</p>
      <button className="btn btn-soft mt-3" onClick={() => file.current?.click()}>Choose a file</button><input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = '' }} />
      {shut && <form className="mt-3" onSubmit={(e) => { e.preventDefault(); void unlock() }}><label className="flex flex-col gap-1.5"><span className="font-extrabold">This backup is locked. What is its password?</span><input type="password" autoComplete="off" className="field" value={open2} onChange={(e) => setOpen2(e.target.value)} /></label><div className="mt-2 flex gap-2.5"><button className="btn btn-main">Open it</button><button type="button" className="btn btn-soft" onClick={() => setShut(null)}>Never mind</button></div></form>}</section>
    <p role="status">{said}</p>
    <section aria-labelledby="erase" className="mt-6 border-t-2 border-rest pt-5"><h2 id="erase" className="text-xl">Erase everything</h2><p className="mt-1 text-soft">Empties Bloom on this device, as if you had just opened it for the first time. It asks once more before it does.</p><EraseAll label="Erase everything" /></section>
  </>
}

function About() {
  const d = useDevice()
  return <>
    <p>Bloom is a small planner for your whole life. Grow at your own pace.</p>
    <section className="card"><h2 className="text-xl">Privacy</h2><p className="mt-1">What you write stays on this device. There is no account, no tracking and no advertising. Music you play, and any extra you switch on yourself, connect to other companies.{d.spotify ? ' Spotify is linked on this device.' : ''}{d.calendar ? ` ${brandName(d.calendar.brand)} is linked: the events in Plan are kept in both.` : ''}</p></section>
    <section className="card"><h2 className="text-xl">Not medical care</h2><p className="mt-1">Bloom helps with planning. It doesn’t diagnose or treat anything, and it can’t replace a doctor, a pharmacist or a therapist.</p></section>
    <p className="text-soft">Version {process.env.VERSION}</p>
  </>
}
