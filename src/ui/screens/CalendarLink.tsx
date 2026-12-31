'use client'
import { useEffect, useState } from 'react'
import { linkApple, ready, showOthers, signIn, sync, unlinkCalendar, type Ready } from '../../calendar/link.ts'
import { BRANDS, brandName, CalendarError, type Brand } from '../../calendar/types.ts'
import { clock, useDevice } from '../ctx.tsx'
import { Switch } from '../parts.tsx'

export function CalendarPage() {
  const c = useDevice().calendar, [can, setCan] = useState<Ready | 'offline' | null>(null), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { if (!c) void ready().then(setCan, () => setCan('offline')) }, [c])
  const now = async () => { setBusy(true); await sync(); setBusy(false) }
  if (c) return <>
    <section className="card"><h2 className="text-xl">{brandName(c.brand)}</h2>
      <p role="status" className="mt-1">{busy ? 'Looking now' : c.trouble ? new CalendarError(c.trouble).message : c.syncedAt ? `In step since ${clock(c.syncedAt)}.` : 'Getting your events'}</p>
      <div className="mt-3 flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={busy} onClick={() => void now()}>Sync now</button><button className="btn btn-soft" onClick={unlinkCalendar}>{c.trouble === 'link' || c.trouble === 'password' ? 'Link again' : 'Unlink'}</button></div></section>
    <ul className="card py-1"><Switch name="Show my other events in Bloom" about="Everything in that calendar, in Plan and Today" on={c.others} onClick={() => showOthers(!c.others)} /></ul>
    <section><h2 className="text-xl">What goes where</h2>
      <p className="mt-1">Events you add in Plan are kept in both. Change or remove one in either place and the other follows.</p>
      <p className="mt-2">Tasks, assignments, bills, health and everything else stay only in Bloom.</p>
      <p className="mt-2 text-[15px] text-soft">Unlinking deletes nothing. To use another calendar, unlink this one first.</p></section>
  </>
  const open = (b: Brand) => (can && can !== 'offline' ? can[b] : false)
  const pick = (b: Brand) => { if (b === 'apple') setAsk(!ask); else void signIn(b, (can as Ready)[b]!) }
  return <>
    <p>Meetings, appointments and events can live in Bloom and in your own calendar at the same time. Tasks stay in Bloom.</p>
    <h2 className="text-xl">Which calendar do you use?</h2>
    <ul className="card divide-y divide-hair py-1">{BRANDS.map((b) => <li key={b.id}><button className="flex min-h-16 w-full flex-col justify-center py-2 text-left disabled:opacity-100" disabled={!open(b.id)} aria-expanded={b.id === 'apple' ? ask : undefined} onClick={() => pick(b.id)}><span className="font-extrabold">{b.name}</span><span className="text-[15px] text-soft">{!can ? 'Checking' : can === 'offline' || open(b.id) ? b.about : 'Not set up on this copy of Bloom yet'}</span></button></li>)}</ul>
    {can === 'offline' && <p role="status">Linking needs the internet. Try again when you’re connected.</p>}
    {ask && <AppleForm />}
    <p className="text-[15px] text-soft">The names, times and notes of your events in Plan are sent to the calendar you choose. The link is kept on this device only and is never in a backup.</p>
  </>
}
function AppleForm() {
  const [user, setUser] = useState(''), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [said, say] = useState('')
  const go = async () => { setBusy(true); say(''); try { await linkApple(user, pass) } catch (e) { say(e instanceof CalendarError ? e.message : 'That did not work. Please try again.'); setBusy(false) } }
  return (
    <form className="card flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!busy) void go() }}>
      <h2 className="text-xl">Link Apple Calendar</h2>
      <p>Apple asks for a separate password for each app. Open <a className="underline" href="https://account.apple.com/account/manage" target="_blank" rel="noreferrer">your Apple account</a>, choose App-Specific Passwords, make one called Bloom, and paste it here. Never use your usual Apple password.</p>
      <label className="flex flex-col gap-1.5"><span className="font-extrabold">Apple account email</span><input className="field" type="email" required autoComplete="off" autoCapitalize="none" value={user} onChange={(e) => setUser(e.target.value)} /></label>
      <label className="flex flex-col gap-1.5"><span className="font-extrabold">Password made for Bloom</span><input className="field" type="password" required autoComplete="off" placeholder="xxxx-xxxx-xxxx-xxxx" pattern="\s*[A-Za-z]{4}-?[A-Za-z]{4}-?[A-Za-z]{4}-?[A-Za-z]{4}\s*" title="Four groups of four letters, from Apple" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
      <p className="text-[15px] text-soft">It is kept on this device and passes through Bloom’s server to reach Apple. The server does not keep it. You can cancel it in your Apple account at any time.</p>
      <p role="status">{busy ? 'Asking Apple' : said}</p>
      <button className="btn btn-main self-start" disabled={busy}>Link it</button>
    </form>
  )
}
