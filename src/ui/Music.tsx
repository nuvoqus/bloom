'use client'
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { addMusic, removeMusic } from '../core/actions.ts'
import { playerFor } from '../core/music.ts'
import type { MusicLink } from '../core/types.ts'
import { hereNow, onHere, openHere, pauseHere, playHere, PLAY_HERE, skipHere } from '../music/here.ts'
import * as sp from '../music/spotify.ts'
import { run, useBloom, useDevice } from './ctx.tsx'
import { Icon } from './art.tsx'
import { Dialog, Fold } from './parts.tsx'

/** The company's own player. App keeps it in one place, so the music goes on when the tab changes. */
export function MusicDock({ link }: { link: MusicLink }) {
  const { listen } = useBloom(), p = playerFor(link.url)
  if (!p) return null
  return (
    <section aria-label={`Playing from ${p.service}`} className="card">
      <div className="mb-2 flex items-center justify-between gap-2"><p className="min-w-0 truncate font-title text-lg">{link.name}</p><button className="btn-text flex-none" onClick={() => listen(null)}>Close player</button></div>
      <iframe src={p.src} title={`${p.service} player: ${link.name}`} height={p.height} className="w-full rounded-xl" loading="eager" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
    </section>
  )
}

export function Music() {
  const { snap, listen, player } = useBloom(), d = useDevice(), [adding, setAdding] = useState(false), [setup, setSetup] = useState(false), links = snap.prefs.music
  const add = adding ? <AddLink onClose={() => setAdding(false)} /> : <button className="btn-text -ml-2.5 block self-start" onClick={() => setAdding(true)}>Add a playlist link</button>
  return (
    <section aria-labelledby="music" className="card overflow-hidden"><h2 id="music" className="text-xl">Music</h2>
      {links.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{links.map((m) => <li key={m.id} className="flex max-w-full items-center rounded-2xl bg-rest"><button className="flex min-h-11 min-w-0 items-center gap-2 py-1.5 pl-3.5 text-left font-extrabold" aria-pressed={player?.id === m.id} onClick={() => listen(player?.id === m.id ? null : m)}><Icon name="note" size={20} /><span className="min-w-0 break-words">{m.name}</span></button><button className="min-h-11 w-11 flex-none text-xl" aria-label={`Remove ${m.name}`} onClick={() => { if (player?.id === m.id) listen(null); void run(removeMusic(m.id)) }}>×</button></li>)}</ul>}
      {d.spotify ? <Remote>{add}</Remote> : <><p className="mt-1 text-soft">A song can make starting easier.</p><button className="btn btn-soft mt-2" onClick={() => setSetup(true)}>Link Spotify</button><div className="mt-1">{add}</div></>}
      {setup && <SetupSheet onClose={() => setSetup(false)} />}
    </section>
  )
}
/** A cover from Spotify, or a pastel square with a note while there is none. */
const tints = ['pink', 'sky', 'butter', 'lilac', 'mint', 'peach']
function Cover({ art, at = 0, className }: { art?: string; at?: number; className: string }) {
  const [bad, setBad] = useState('')
  return <span className={`relative grid flex-none place-items-center overflow-hidden rounded-[6px] ${className}`} style={{ background: `var(--${tints[at % tints.length]})` }}><Icon name="note" size={28} />{art && bad !== art && <img src={art} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} className="decor absolute inset-0 size-full object-cover" onError={() => setBad(art)} />}</span>
}

function AddLink({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState(''), [name, setName] = useState(''), [bad, setBad] = useState(false), id = useId()
  const go = async (e: FormEvent) => { e.preventDefault(); if (!playerFor(url)) return setBad(true); if (await run(addMusic(url, name))) onClose() }
  return (
    <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => void go(e)}>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Link</span><input className="field" inputMode="url" autoComplete="off" maxLength={500} placeholder="Paste a share link" value={url} aria-invalid={bad} aria-describedby={id} onChange={(e) => { setUrl(e.target.value); setBad(false) }} /></label>
      <p id={id} role="status" className="-mt-1.5 text-[15px] text-soft">{bad ? 'That link isn’t one I know. ' : ''}Works with Spotify, Apple Music, YouTube, SoundCloud and Deezer. Playing it connects you to that company.</p>
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Name it</span><input className="field" maxLength={60} placeholder="Focus music" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="flex gap-2.5"><button className="btn btn-main">Save</button><button type="button" className="btn btn-soft" onClick={onClose}>Never mind</button></div>
    </form>
  )
}

function SetupSheet({ onClose }: { onClose: () => void }) {
  const [id, set] = useState(''), [copied, setCopied] = useState(false), back = sp.returnTo(), local = location.hostname === 'localhost'
  return (
    <Dialog title="Link Spotify" onClose={onClose}>
      <p>You do this once. Then your playlists play right here in Bloom, or on another device you pick.</p>
      <ol className="flex list-decimal flex-col gap-3 pl-6">
        <li>Open <a className="font-extrabold underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify’s developer page</a>, sign in with your Premium account and choose Create app. It’s free.</li>
        <li>As the redirect address, paste exactly this, then tick Web API and Web Playback SDK:<span className="mt-1.5 flex items-center gap-2"><code className="min-w-0 flex-1 rounded-xl bg-rest px-3 py-2 text-[15px] break-all">{back}</code><button className="btn btn-soft flex-none" onClick={() => void navigator.clipboard.writeText(back).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy'}</button></span></li>
        <li>Copy the Client ID it shows you and paste it here. Leave the Client Secret where it is; Bloom never needs it.</li>
      </ol>
      {local && <p className="text-[15px] text-soft">Spotify won’t work with this “localhost” address. Your Vercel address is the best place for this. {back} also works on this computer, but it starts as an empty planner.</p>}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (sp.validClient(id)) void sp.startLink(id) }}>
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Client ID</span><input className="field" autoComplete="off" spellCheck={false} maxLength={40} value={id} onChange={(e) => set(e.target.value.trim())} /></label>
        <button className="btn btn-main" disabled={!sp.validClient(id) || local}>Continue to Spotify</button>
      </form>
      <p className="text-[15px] text-soft">Bloom may then see your playlists and what is playing, and play music. Spotify’s page also mentions your email and account type, because its player needs them; Bloom never reads or keeps them. The link stays on this device and never goes in a backup. Do this once on each device.</p>
    </Dialog>
  )
}

/** Plays Spotify in Bloom, or on another device the person picks. It never picks a television or speaker for them. */
let picked = ''
const HERE = 'here'
function Remote({ children }: { children: ReactNode }) {
  const { listen } = useBloom(), d = useDevice(), h = useSyncExternalStore(onHere, hereNow, hereNow), able = PLAY_HERE && sp.mayPlayHere(), id = useId()
  const [far, setFar] = useState<sp.Playing | null>(null), [lists, setLists] = useState<sp.Playlist[]>([]), [places, setPlaces] = useState<sp.Speaker[]>([]), [choice, setChoice] = useState(picked), [list, setList] = useState(''), [said, tell] = useState(''), [trouble, setTrouble] = useState(''), [busy, setBusy] = useState(false), got = useRef(false)
  const look = useCallback(async () => {
    const r = await Promise.allSettled([sp.playing().then(setFar), sp.speakers().then(setPlaces), got.current ? null : sp.playlists().then((l) => { got.current = true; setLists(l); setList((x) => x || l[0]?.uri || '') })])
    const bad = r.find((x) => x.status === 'rejected'); setTrouble(bad ? (bad.reason as Error).message : '')
  }, [])
  useEffect(() => {
    void look(); const seen = () => { if (!document.hidden) void look() }, t = setInterval(seen, 20_000)
    document.addEventListener('visibilitychange', seen); return () => { clearInterval(t); document.removeEventListener('visibilitychange', seen) }
  }, [look])
  const others = places.filter((p) => p.id !== h.id).sort((a, b) => Number(b.personal) - Number(a.personal)), mine = others.filter((p) => p.personal)
  const where = (choice === HERE ? able : others.some((p) => p.id === choice)) ? choice : able ? HERE : (mine.find((p) => p.active) ?? mine[0])?.id ?? ''
  useEffect(() => { if (able && where === HERE) void openHere() }, [able, where])
  const unset = useRef(false); if (!where) unset.current = true   // Nothing chosen yet, so the choice is in view and stays there.
  const local = !!h.title, now = local ? { on: h.on, title: h.title, by: h.by, where: 'Bloom', art: h.art } : far
  const press = (fn: () => Promise<unknown>) => async () => { setBusy(true); tell(''); try { await fn(); await new Promise((r) => setTimeout(r, 500)); await look() } catch (e) { tell((e as Error).message) } finally { setBusy(false) } }
  const start = (uri?: string) => press(async () => {
    if (where === HERE) return playHere(uri)
    if (!where) throw new Error('Choose where to play it first.')
    return uri ? sp.play({ uri, device: where }) : sp.play({ device: where })
  })
  const page = sp.pageOf(list), name = lists.find((l) => l.uri === list)?.name ?? 'Spotify', note = where === HERE && h.trouble
  return (
    <div className="mt-2 flex flex-col gap-3">
      {PLAY_HERE && !able && <div className="rounded-2xl bg-rest p-3.5"><p>Spotify can now play inside Bloom. It needs one more yes from you.</p><button className="btn btn-main mt-2.5" onClick={() => void sp.startLink(d.spotify!.clientId)}>Let Spotify play here</button></div>}
      {now?.title && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-rest p-2.5">
        <Cover art={now.art} at={3} className="size-16" /><p className="min-w-0 flex-1 basis-24 break-words"><span className="block font-extrabold">{now.title}</span><span className="block text-[15px] text-soft">{now.by}{now.where && ` on ${now.where}`}</span></p>
        <div className="flex w-full items-center justify-center gap-4"><button className="grid size-11 place-items-center rounded-full" aria-label="Back" disabled={busy} onClick={press(() => (local ? skipHere('previous') : sp.skip('previous')))}><Icon name="behind" size={24} /></button>
          {now.on ? <button className="grid size-13 place-items-center rounded-full bg-accent text-bg" aria-label="Pause music" disabled={busy} onClick={press(local ? pauseHere : sp.pause)}><Icon name="pause" size={26} bold /></button> : <button className="grid size-13 place-items-center rounded-full bg-accent text-bg" aria-label="Play music" disabled={busy} onClick={start()}><Icon name="start" size={26} /></button>}
          <button className="grid size-11 place-items-center rounded-full" aria-label="Next" disabled={busy} onClick={press(() => (local ? skipHere('next') : sp.skip('next')))}><Icon name="ahead" size={24} /></button></div>
      </div>}
      {lists.length > 0 && <ul aria-label="Your playlists" className="shelf -mx-4 px-4">{lists.map((l, i) => <li key={l.uri} className="w-[116px] flex-none"><button className="flex w-full flex-col gap-1.5 rounded-xl text-left" aria-label={`Play ${l.name}`} onClick={() => { if (busy) return; setList(l.uri); void start(l.uri)() }}><Cover art={l.art} at={i} className="size-[116px]" /><span className="line-clamp-2 text-[15px] leading-tight break-words">{l.name}</span></button></li>)}</ul>}
      {!able && mine.length === 0 && <p className="text-[15px] text-soft">To hear it on this device for now, open Spotify here, play anything for a second, then come back. <button className="font-extrabold underline" onClick={() => void look()}>Look again</button></p>}
      <p id={id} role="status" className="empty:-mt-3">{said || note || trouble}</p>
      {note && page && <button className="btn btn-soft self-start" onClick={() => listen({ id: `spotify-${list}`, name, url: page })}>Use Spotify’s small player</button>}
      <Fold plain open={unset.current} title="Music options">
        {(able || others.length > 0) && <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Play it on</span><select className="field" value={where} aria-describedby={id} onChange={(e) => { picked = e.target.value; setChoice(picked); tell('') }}>{!where && <option value="">Choose where</option>}{able && <option value={HERE}>Here, in Bloom</option>}{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <div className="-my-1">{children}</div>
        <div className="-my-1 -ml-2.5 flex flex-wrap">{page && <a className="btn-text inline-flex items-center" href={page} target="_blank" rel="noreferrer">Open in Spotify</a>}<button className="btn-text" onClick={sp.unlink}>Unlink Spotify</button></div>
      </Fold>
    </div>
  )
}
