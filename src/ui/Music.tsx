'use client'
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { addMusic, removeMusic } from '../core/actions.ts'
import { playerFor } from '../core/music.ts'
import type { MusicLink } from '../core/types.ts'
import * as sp from '../music/spotify.ts'
import { run, useBloom, useDevice } from './ctx.tsx'
import { Dialog } from './parts.tsx'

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
  return (
    <section aria-labelledby="music" className="card"><h2 id="music" className="text-xl">Music</h2>
      {d.spotify ? <Remote /> : <button className="btn btn-soft mt-2" onClick={() => setSetup(true)}>Link Spotify</button>}
      {links.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{links.map((m) => <li key={m.id} className="flex max-w-full items-center rounded-2xl bg-rest"><button className="min-h-11 min-w-0 truncate px-3.5 text-left font-extrabold" aria-pressed={player?.id === m.id} onClick={() => listen(player?.id === m.id ? null : m)}>{m.name}</button><button className="min-h-11 w-11 flex-none text-xl" aria-label={`Remove ${m.name}`} onClick={() => { if (player?.id === m.id) listen(null); void run(removeMusic(m.id)) }}>×</button></li>)}</ul>}
      {adding ? <AddLink onClose={() => setAdding(false)} /> : <button className="btn-text -ml-2.5 mt-1" onClick={() => setAdding(true)}>Add a playlist link</button>}
      {setup && <SetupSheet onClose={() => setSetup(false)} />}
    </section>
  )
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
      <p>You do this once. Then Bloom can play your playlists on your phone, computer or speaker. The sound comes from Spotify’s own app.</p>
      <ol className="flex list-decimal flex-col gap-3 pl-6">
        <li>Open <a className="font-extrabold underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify’s developer page</a>, sign in with your Premium account and choose Create app. It’s free.</li>
        <li>As the redirect address, paste exactly this, then tick Web API:<span className="mt-1.5 flex items-center gap-2"><code className="min-w-0 flex-1 rounded-xl bg-rest px-3 py-2 text-[15px] break-all">{back}</code><button className="btn btn-soft flex-none" onClick={() => void navigator.clipboard.writeText(back).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy'}</button></span></li>
        <li>Copy the Client ID it shows you and paste it here. Leave the Client Secret where it is; Bloom never needs it.</li>
      </ol>
      {local && <p className="text-[15px] text-soft">Spotify won’t work with this “localhost” address. Your Vercel address is the best place for this. {back} also works on this computer, but it starts as an empty planner.</p>}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (sp.validClient(id)) void sp.startLink(id) }}>
        <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Client ID</span><input className="field" autoComplete="off" spellCheck={false} maxLength={40} value={id} onChange={(e) => set(e.target.value.trim())} /></label>
        <button className="btn btn-main" disabled={!sp.validClient(id) || local}>Continue to Spotify</button>
      </form>
      <p className="text-[15px] text-soft">Bloom may then see your playlists and what is playing, and press play. The link stays on this device and never goes in a backup. Do this once on each device.</p>
    </Dialog>
  )
}

/** A remote control for Spotify, like a speaker's. */
function Remote() {
  const [now, setNow] = useState<sp.Playing | null>(null), [lists, setLists] = useState<sp.Playlist[]>([]), [places, setPlaces] = useState<sp.Speaker[]>([]), [where, setWhere] = useState(''), [list, setList] = useState(''), [said, tell] = useState(''), [busy, setBusy] = useState(false)
  const look = useCallback(async () => { try { const [p, s] = await Promise.all([sp.playing(), sp.speakers()]); setNow(p); setPlaces(s); setWhere((w) => (s.some((x) => x.id === w) ? w : (s.find((x) => x.active) ?? s[0])?.id ?? '')) } catch (e) { tell((e as Error).message) } }, [])
  useEffect(() => {
    void look(); sp.playlists().then((l) => { setLists(l); setList((x) => x || l[0]?.uri || '') }, (e: Error) => tell(e.message))
    const seen = () => { if (!document.hidden) void look() }, t = setInterval(seen, 20_000)
    document.addEventListener('visibilitychange', seen); return () => { clearInterval(t); document.removeEventListener('visibilitychange', seen) }
  }, [look])
  const press = (fn: () => Promise<unknown>) => async () => { setBusy(true); tell(''); try { await fn(); await new Promise((r) => setTimeout(r, 500)); await look() } catch (e) { tell((e as Error).message) } finally { setBusy(false) } }
  return (
    <div className="mt-2 flex flex-col gap-3">
      {now?.title && <p className="break-words"><span className="block font-extrabold">{now.title}</span><span className="block text-[15px] text-soft">{now.by}{now.where && ` on ${now.where}`}</span></p>}
      <div className="flex flex-wrap gap-2">
        {now?.on ? <button className="btn btn-main" disabled={busy} onClick={press(sp.pause)}>Pause music</button> : now?.title && <button className="btn btn-main" disabled={busy} onClick={press(() => sp.play({ device: where }))}>Play music</button>}
        {now?.title && <><button className="btn btn-soft" disabled={busy} onClick={press(() => sp.skip('previous'))}>Back</button><button className="btn btn-soft" disabled={busy} onClick={press(() => sp.skip('next'))}>Next</button></>}
      </div>
      {lists.length > 0 && <div className="flex items-end gap-2"><label className="flex min-w-0 flex-1 flex-col gap-1.5"><span className="font-title text-lg">Playlist</span><select className="field" value={list} onChange={(e) => setList(e.target.value)}>{lists.map((l) => <option key={l.uri} value={l.uri}>{l.name}</option>)}</select></label><button className="btn btn-soft flex-none" disabled={busy} onClick={press(() => sp.play({ uri: list, device: where }))}>Play this</button></div>}
      {places.length > 0 ? <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Play it on</span><select className="field" value={where} onChange={(e) => setWhere(e.target.value)}>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        : <p className="text-[15px] text-soft">To begin, open Spotify on the phone, computer or speaker you want to hear it on. <button className="font-extrabold underline" onClick={() => void look()}>Look again</button></p>}
      <p role="status">{said}</p>
      <button className="btn-text -ml-2.5 self-start" onClick={sp.unlink}>Unlink Spotify</button>
    </div>
  )
}
