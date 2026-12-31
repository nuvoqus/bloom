// Plays Spotify inside Bloom, with Spotify's own Web Playback SDK. Premium only.
// Spotify's rules forbid this SDK in a commercial product without its written approval, so a paid Bloom must set PLAY_HERE to false.
import { device, onDevice } from '../core/device.ts'
import { access, coverOf, mayPlayHere, move, play, SpotifyError, type Picture } from './spotify.ts'

export const PLAY_HERE: boolean = true
const SCRIPT = 'https://sdk.scdn.co/spotify-player.js'
interface Track { name: string; artists: { name: string }[]; album?: { images?: Picture[] } }
interface State { paused: boolean; track_window: { current_track: Track | null } }
interface Player {
  connect(): Promise<boolean>; disconnect(): void; activateElement?(): Promise<void>
  pause(): Promise<void>; resume(): Promise<void>; nextTrack(): Promise<void>; previousTrack(): Promise<void>
  addListener(name: string, fn: (x: never) => void): void
}
declare global { interface Window { onSpotifyWebPlaybackSDKReady?: () => void; Spotify?: { Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number; enableMediaSession?: boolean }) => Player } } }

export interface Here { id: string; on: boolean; title: string; by: string; art?: string; trouble: string }
const blank: Here = { id: '', on: false, title: '', by: '', trouble: '' }
let here = blank, player: Player | null = null, opening: Promise<void> | null = null
const listeners = new Set<() => void>()
const set = (p: Partial<Here>) => { here = { ...here, ...p }; listeners.forEach((f) => f()) }
export const hereNow = () => here
export const onHere = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

const TAP = 'Your browser is waiting for one more tap. Press Play music.'
const script = () => new Promise<void>((yes, no) => {
  if (window.Spotify) return yes()
  window.onSpotifyWebPlaybackSDKReady = () => yes()
  const s = document.createElement('script'); s.src = SCRIPT; s.async = true
  s.onerror = () => { s.remove(); no(new Error('script')) }
  document.head.append(s)
})
/** Gets the player ready before the tap, because a phone only allows sound that starts inside one. Makes no sound itself. */
export function openHere(): Promise<void> {
  if (!PLAY_HERE || !mayPlayHere() || player) return Promise.resolve()
  opening ??= (async () => {
    set({ trouble: '' })
    try { await script() } catch { return set({ trouble: 'Spotify’s player could not load. Check your internet, then press play again.' }) }
    if (!mayPlayHere()) return
    const p = new window.Spotify!.Player({ name: 'Bloom', volume: 0.7, enableMediaSession: true, getOAuthToken: (cb) => void access().then(cb, (e: Error) => set({ trouble: e.message })) })
    const hear = <T>(name: string, fn: (x: T) => void) => p.addListener(name, ((x: T) => { if (player === p) fn(x) }) as (x: never) => void)
    hear<{ device_id: string }>('ready', (x) => set({ id: x.device_id, trouble: '' }))
    hear('not_ready', () => set({ id: '', on: false }))
    hear<State | null>('player_state_changed', (s) => { const t = s?.track_window.current_track; set(t ? { on: !s.paused, title: t.name, by: t.artists.map((a) => a.name).join(', '), art: coverOf(t.album?.images), ...(s.paused ? {} : { trouble: '' }) } : { on: false, title: '', by: '', art: undefined }) })
    hear('autoplay_failed', () => set({ on: false, trouble: TAP }))
    hear('initialization_error', () => set({ trouble: 'This browser can’t play Spotify inside Bloom.' }))
    hear('authentication_error', () => set({ trouble: 'Spotify did not accept this link for playing here. Unlink Spotify, then link it again.' }))
    hear('account_error', () => set({ trouble: new SpotifyError('premium').message }))
    hear('playback_error', () => set({ trouble: 'Spotify could not play that one here. Try Next or another playlist.' }))
    player = p
    if (!(await p.connect().catch(() => false))) { closeHere(); set({ trouble: new SpotifyError('here').message }) }
  })().finally(() => { opening = null })
  return opening
}
function closeHere() { const p = player; player = null; try { p?.disconnect() } catch { /* already gone */ } here = blank; listeners.forEach((f) => f()) }
onDevice(() => { if (player && !device().spotify) closeHere() })

const until = async (ok: () => boolean, ms: number) => { const end = Date.now() + ms; while (!ok() && Date.now() < end) await new Promise((r) => setTimeout(r, 100)); return ok() }
/** Call straight from a tap. Without `uri` it carries on with what was playing. */
export async function playHere(uri?: string): Promise<void> {
  void player?.activateElement?.().catch(() => {})   // first, while the tap still counts
  if (!uri && player && here.title) { set({ trouble: '' }); await player.resume(); return }
  await openHere()
  if (!(await until(() => !!here.id || !!here.trouble, 12_000)) || !here.id) throw new Error(here.trouble || new SpotifyError('here').message)
  set({ trouble: '' })
  const go = () => (uri ? play({ uri, device: here.id }) : move(here.id))
  try { await go() } catch (e) { if ((e as SpotifyError).code !== 'device') throw e; await new Promise((r) => setTimeout(r, 1200)); await go() }   // Spotify can take a moment to notice a new player
  if (!(await until(() => here.on || !!here.trouble, 6000))) set({ trouble: here.title ? TAP : new SpotifyError('here').message })
}
export const pauseHere = async () => { await player?.pause() }
export const skipHere = async (way: 'next' | 'previous') => { await (way === 'next' ? player?.nextTrack() : player?.previousTrack()) }
