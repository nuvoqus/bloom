'use client'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { AiError, connect, disconnect, toText } from '../ai/client.ts'
import { removeVoice, saveVoice, voiceUsed } from '../core/actions.ts'
import { say } from '../core/change.ts'
import { device, setDevice } from '../core/device.ts'
import { db } from '../core/db.ts'
import type { VoiceRow } from '../core/types.ts'
import { browserCanWrite, canRecord, isApple, record, type Recorder } from '../voice/record.ts'
import { run, useBloom, useDevice } from './ctx.tsx'
import { Capture, Choice, Dialog } from './parts.tsx'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
const Mic = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>

/** Saves the recording, then turns it into text for the box beside it. */
export function VoiceButton({ onText }: { onText: (t: string) => void }) {
  const [state, setState] = useState<'idle' | 'asking' | 'starting' | 'on' | 'working'>('idle'), rec = useRef<Recorder | null>(null), gone = useRef(false), put = useRef(onText)
  put.current = onText
  // Leaving the screen finishes the recording, so what was said is kept.
  useEffect(() => { gone.current = false; return () => { gone.current = true; rec.current?.stop() } }, [])
  if (typeof window !== 'undefined' && !canRecord()) return null
  const begin = async () => {
    const way = device().voiceWay
    if (!way) return setState('asking')
    setState('starting')
    let r: Recorder
    try { r = await record(way === 'browser') } catch (e) {
      setState('idle'); const n = (e as Error).name
      return say(n === 'NotAllowedError' ? 'The microphone is blocked. Allow it for Bloom in your browser’s settings.' : n === 'NotFoundError' ? 'No microphone was found.' : 'The microphone did not start. Please try again.')
    }
    if (gone.current) return r.cancel()
    rec.current = r; setState('on')
    const got = await r.done; rec.current = null
    if (!got) { if (!gone.current) setState('idle'); return }
    if (!gone.current) setState('working')
    let id: string
    try { id = await saveVoice({ at: got.at, seconds: got.seconds, mime: got.mime }, got.data) } catch { say('The recording could not be saved. Your storage may be full.'); if (!gone.current) setState('idle'); return }
    if (gone.current) return say('Your recording is in the Vault, under Voice notes.')
    try {
      const text = way === 'server' ? await toText(got.data, got.mime) : way === 'browser' ? got.heard : ''
      if (gone.current) return
      if (text) { await voiceUsed(id); put.current(text) } else say(way === 'keep' ? 'Recording kept in the Vault' : 'No words were heard. The recording is in the Vault.')
    } catch (e) { say(`${e instanceof AiError ? e.message : 'That did not work this time.'} The recording is safe in the Vault.`) }
    if (!gone.current) setState('idle')
  }
  return (
    <>
      <button type="button" className="btn btn-soft w-12 flex-none px-0" aria-label="Speak instead" disabled={state === 'starting' || state === 'working'} onClick={() => void begin()}>{state === 'working' ? <span className="animate-pulse">…</span> : <Mic />}</button>
      <span role="status" className="sr-only">{state === 'working' ? 'Turning your words into text' : ''}</span>
      {state === 'asking' && createPortal(<HowSheet onClose={(ready) => { setState('idle'); if (ready) void begin() }} />, document.body)}
      {state === 'on' && rec.current && createPortal(<Listening r={rec.current} />, document.body)}
    </>
  )
}

function Listening({ r }: { r: Recorder }) {
  const [sec, setSec] = useState(0), bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const from = Date.now(), t = setInterval(() => setSec((Date.now() - from) / 1000), 250), calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const m = calm ? 0 : window.setInterval(() => { const b = bars.current; if (!b) return; const l = r.level(); [...b.children].forEach((x, i) => { (x as HTMLElement).style.height = `${8 + l * 40 * (0.4 + 0.6 * Math.abs(Math.sin(Date.now() / 160 + i)))}px` }) }, 80)
    return () => { clearInterval(t); clearInterval(m) }
  }, [r])
  return (
    <Dialog title="I’m listening" onClose={r.stop}>
      <div ref={bars} aria-hidden="true" className="flex h-14 items-center justify-center gap-1.5">{Array.from({ length: 9 }, (_, i) => <span key={i} className="w-2 rounded-full bg-accent" style={{ height: 8 }} />)}</div>
      <p role="timer" aria-live="off" className="text-center font-title text-4xl tabular-nums">{mmss(sec)}</p>
      <p className="text-center text-soft">Take your time. It stops by itself after ten minutes, and nothing is lost.</p>
      <div className="flex gap-2.5"><button type="button" className="btn btn-main min-h-14 flex-1" onClick={r.stop}>I’m finished</button><button type="button" className="btn btn-soft" onClick={r.cancel}>Throw it away</button></div>
    </Dialog>
  )
}

/** Asked once, before the first recording. */
function HowSheet({ onClose }: { onClose: (ready: boolean) => void }) {
  const d = useDevice(), pick = (voiceWay: 'server' | 'browser' | 'keep') => { setDevice({ voiceWay }); onClose(true) }
  return (
    <Dialog title="How should I write down what you say?" onClose={() => onClose(false)}>
      <p>Every recording is saved on this device first.</p>
      <ul className="flex flex-col gap-2.5">
        {d.can?.voice && <li><button type="button" className="card w-full text-left" onClick={() => pick('server')}><span className="block font-extrabold">Most accurate</span><span className="block text-[15px] text-soft">Sends the recording to OpenAI. Costs less than half a US cent a minute.</span></button></li>}
        {browserCanWrite() && <li><button type="button" className="card w-full text-left" onClick={() => pick('browser')}><span className="block font-extrabold">This browser’s own</span><span className="block text-[15px] text-soft">Free and less accurate. Your browser may send the sound to its maker, such as Google or Microsoft.</span></button></li>}
        <li><button type="button" className="card w-full text-left" onClick={() => pick('keep')}><span className="block font-extrabold">Just keep the recording</span><span className="block text-[15px] text-soft">Free. Nothing is sent.</span></button></li>
      </ul>
      {isApple() && <p className="text-[15px] text-soft">Your keyboard’s own microphone also types what you say, for free.</p>}
    </Dialog>
  )
}

function Passcode() {
  const [code, set] = useState(''), [said, tell] = useState(''), [busy, setBusy] = useState(false), id = useId()
  const go = async (e: FormEvent) => { e.preventDefault(); e.stopPropagation(); setBusy(true); try { const can = await connect(code.trim()); tell(can.voice || can.typing ? 'Connected.' : 'The passcode is right, but no key is set up yet.') } catch (x) { tell(x instanceof AiError ? x.message : 'That did not work this time.') } finally { setBusy(false) } }
  return (
    <form className="card" onSubmit={(e) => void go(e)}>
      <label htmlFor={id} className="font-title text-lg">Your Bloom passcode</label>
      <p className="mt-1 text-[15px] text-soft">You make this up when you add your keys in Vercel. The steps are in “Setting up the extras”, in your Bloom folder.</p>
      <div className="mt-2 flex gap-2"><input id={id} type="password" autoComplete="off" className="field" value={code} onChange={(e) => set(e.target.value)} /><button className="btn btn-main flex-none" disabled={busy || !code}>Connect</button></div>
      <p role="status" className="mt-1">{said}</p>
    </form>
  )
}

/** Everything that can send words out, in one place, with a way to stop it. */
export function SmartExtras() {
  const { shape } = useBloom(), d = useDevice(), ways: { value: 'server' | 'browser' | 'keep'; label: string }[] = [...(d.can?.voice ? [{ value: 'server' as const, label: 'Most accurate' }] : []), ...(browserCanWrite() ? [{ value: 'browser' as const, label: 'This browser’s own' }] : []), { value: 'keep', label: 'Just keep recordings' }]
  // Paid services stay out of sight unless voice notes are on or a passcode is already saved: the owner chose to keep Bloom free to run.
  if (!shape.voice && !d.passcode) return null
  return (
    <section><h3 className="text-xl">Voice notes and paid extras</h3>
      <div className="mt-2 flex flex-col gap-4">
        <Choice label="Turning speech into text" value={d.voiceWay ?? ''} options={ways} onPick={(v) => { if (v) setDevice({ voiceWay: v }) }} />
        {d.can?.typing && <Choice label="Smarter typing help" value={d.typing ? 'on' : 'off'} options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]} onPick={(v) => setDevice({ typing: v === 'on' })} />}
        <p className="text-[15px] text-soft">“Most accurate” sends recordings to OpenAI. Smarter typing help sends the line you are typing to Anthropic, the makers of Claude. Both cost a little on your own keys. Ordinary typing help sends nothing.</p>
        {d.passcode ? <button className="btn-text -ml-2.5 self-start" onClick={disconnect}>Forget the passcode on this device</button> : <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Use my own paid keys</summary><Passcode /></details>}
      </div>
    </section>
  )
}

function VoiceNote({ v }: { v: VoiceRow }) {
  const d = useDevice(), [url, setUrl] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), at = new Date(v.at), name = `${at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const sound = useCallback(async () => (await db.audio.get(v.id))?.data, [v.id])
  const play = async () => { const s = await sound(); if (s) setUrl(URL.createObjectURL(new Blob([s], { type: v.mime }))); else say('The sound is no longer on this device.') }
  const write = async () => { setBusy(true); try { const s = await sound(); if (!s) throw new Error(); const t = await toText(s, v.mime); await voiceUsed(v.id); setText(t) } catch (e) { say(e instanceof AiError ? e.message : 'That did not work this time.') } finally { setBusy(false) } }
  return (
    <li className="py-2">
      <p className="flex justify-between gap-3"><span className="font-extrabold">{name}</span><span className="text-[15px] text-soft">{mmss(v.seconds)}{v.used ? ', written down' : ''}</span></p>
      {url && <audio controls autoPlay src={url} className="mt-1.5 w-full" />}
      <div className="flex flex-wrap">{!url && <button className="btn-text -ml-2.5" aria-label={`Play ${name}`} onClick={() => void play()}>Play</button>}
        {d.can?.voice && !text && <button className="btn-text" disabled={busy} aria-label={`Turn ${name} into text`} onClick={() => void write()}>{busy ? 'Writing it down' : 'Turn into text'}</button>}
        <button className="btn-text" aria-label={`Delete ${name}`} onClick={() => run(removeVoice([v.id]))}>Delete</button></div>
      {text && <Capture label="What you said" placeholder="What you said" button="Save" start={text} onSaved={() => setText('')} />}
    </li>
  )
}
export function VoiceNotes() {
  const { snap } = useBloom(), used = snap.voice.filter((v) => v.used)
  if (!snap.voice.length) return null
  return (
    <section aria-labelledby="voice"><h2 id="voice" className="text-xl">Voice notes</h2>
      <ul className="card mt-2 divide-y divide-rest py-1">{snap.voice.slice(0, 30).map((v) => <VoiceNote key={v.id} v={v} />)}</ul>
      {used.length > 1 && <button className="btn-text -ml-2.5" onClick={() => run(removeVoice(used.map((v) => v.id)))}>Delete the {used.length} already written down</button>}
    </section>
  )
}
