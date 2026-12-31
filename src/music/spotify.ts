// Links the person's own Spotify account, once, and then tells Spotify what to play on any of their devices.
// The sound comes from Bloom itself (`here.ts`) or from another device of theirs. No secret is needed: this is Spotify's PKCE sign-in.
import { device, setDevice } from '../core/device.ts'

const ACCOUNTS = 'https://accounts.spotify.com', API = 'https://api.spotify.com/v1'
const SCOPES = 'user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative streaming user-read-email user-read-private'
export interface Speaker { id: string; name: string; active: boolean; /** A phone, tablet or computer, not a television or a speaker. */ personal: boolean }
export interface Playlist { uri: string; name: string; /** The cover, on Spotify’s own picture servers. */ art?: string }
export interface Playing { on: boolean; title: string; by: string; where: string; art?: string }
export interface Picture { url: string; width?: number | null }
/** The smallest cover that still looks sharp. Only Spotify’s own picture addresses get through. */
export function coverOf(all: Picture[] | null | undefined): string | undefined {
  const ok = (all ?? []).filter((p) => { try { const u = new URL(p.url); return u.protocol === 'https:' && /(^|\.)(scdn\.co|spotifycdn\.com)$/.test(u.hostname) } catch { return false } }).sort((a, b) => (a.width ?? 640) - (b.width ?? 640))
  return (ok.find((p) => (p.width ?? 640) >= 200) ?? ok.at(-1))?.url
}

const says: Record<string, string> = {
  link: 'Spotify needs linking again. It asks for this about every six months.', premium: 'Spotify only lets Premium accounts be controlled from another app.',
  device: 'No device is ready. Open Spotify on your phone, computer or speaker, then try again.', busy: 'Spotify is busy. Try again in a minute.', refused: 'Spotify did not allow that. Check that your account is on your Spotify app’s user list.', offline: 'Spotify could not be reached. Check your internet; I’ll keep trying.', down: 'Spotify is having a problem on its side. I’ll keep trying.',
  here: 'Bloom’s player did not get going. Try once more, or use one of the other ways below.',
}
export class SpotifyError extends Error { constructor(readonly code: string) { super(says[code] ?? 'Spotify did not answer.') } }

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)))
/** The exact address to give Spotify. Spotify refuses "localhost", so the same page is used by its number. */
export const returnTo = () => `${location.origin.replace('//localhost', '//127.0.0.1')}/`
export const validClient = (id: string) => /^[0-9a-f]{32}$/i.test(id.trim())

export async function startLink(clientId: string) {
  const verifier = random(), state = random(), hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  setDevice({ linking: { clientId: clientId.trim(), verifier, state } })
  location.assign(`${ACCOUNTS}/authorize?${new URLSearchParams({ client_id: clientId.trim(), response_type: 'code', redirect_uri: returnTo(), scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: hash })}`)
}
/** Runs when Spotify sends the person back. Returns a line to show, or null when this visit is not a return. */
export async function finishLink(): Promise<string | null> {
  const q = new URLSearchParams(location.search), wait = device().linking
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return null
  history.replaceState(null, '', '/#now')
  if (!wait || q.get('state') !== wait.state) return 'That Spotify link had expired. Please start it again.'
  setDevice({ linking: undefined })
  if (q.has('error')) return 'Spotify was not linked.'
  try { await tokens({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: returnTo(), client_id: wait.clientId, code_verifier: wait.verifier }, wait.clientId); return 'Spotify is linked' } catch { return 'Spotify did not finish linking. Please try again.' }
}
/** Links made before 0.5.5 never asked to play inside Bloom, so they need one more yes. */
export const mayPlayHere = () => !!device().spotify?.scopes?.split(' ').includes('streaming')
export const unlink = () => setDevice({ spotify: undefined, linking: undefined })

async function tokens(body: Record<string, string>, clientId: string): Promise<string> {
  let r: Response; try { r = await fetch(`${ACCOUNTS}/api/token`, { method: 'POST', body: new URLSearchParams(body) }) } catch { throw new SpotifyError('offline') }
  const t = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }
  if (!r.ok || !t.access_token) { if (t.error === 'invalid_grant') unlink(); throw new SpotifyError(t.error === 'invalid_grant' ? 'link' : r.status === 429 ? 'busy' : 'down') }
  setDevice({ spotify: { clientId, access: t.access_token, refresh: t.refresh_token ?? device().spotify?.refresh ?? '', until: Date.now() + (t.expires_in ?? 3600) * 1000, scopes: t.scope ?? device().spotify?.scopes } })
  return t.access_token
}
let renewing: Promise<string> | null = null
/** A refresh token may work only once, so two calls or two tabs must never spend it twice. */
export async function access(stale?: string): Promise<string> {
  const good = () => { const s = device().spotify; if (!s) throw new SpotifyError('link'); return s.until - 60_000 > Date.now() && s.access !== stale ? s.access : null }
  const now = good(); if (now) return now
  const renew = async () => { const again = good(); if (again) return again; const s = device().spotify!; return tokens({ grant_type: 'refresh_token', refresh_token: s.refresh, client_id: s.clientId }, s.clientId) }
  renewing ??= (async () => (navigator.locks ? await navigator.locks.request('bloom-spotify', renew) : await renew()))().finally(() => { renewing = null })
  return renewing
}
const again = () => new Promise((r) => setTimeout(r, 700))
async function api(path: string, init: { method?: string; body?: object } = {}, retry = true): Promise<unknown> {
  const token = await access()
  let r: Response; try { r = await fetch(API + path, { method: init.method ?? 'GET', headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) }) } catch { if (retry && !init.method) { await again(); return api(path, init, false) } throw new SpotifyError('offline') }   // a phone that just woke up often fails once
  if (r.status >= 500 && retry && !init.method) { await again(); return api(path, init, false) }
  if (r.status === 401 && retry) { await access(token); return api(path, init, false) }
  const body = r.status === 204 ? null : ((await r.json().catch(() => null)) as { error?: { reason?: string } } | null)
  if (r.ok) return body
  throw new SpotifyError(r.status === 404 ? 'device' : r.status === 429 ? 'busy' : r.status === 401 ? 'link' : r.status === 403 ? (body?.error?.reason === 'PREMIUM_REQUIRED' ? 'premium' : 'refused') : 'down')
}

export async function speakers(): Promise<Speaker[]> {
  const r = (await api('/me/player/devices')) as { devices?: { id: string | null; name: string; type?: string; is_active: boolean; is_restricted: boolean }[] } | null
  return (r?.devices ?? []).flatMap((d) => (d.id && !d.is_restricted ? [{ id: d.id, name: d.name, active: d.is_active, personal: /^(smartphone|tablet|computer)$/i.test(d.type ?? '') }] : []))
}
export async function playlists(): Promise<Playlist[]> {
  const r = (await api('/me/playlists?limit=50')) as { items?: ({ uri: string; name: string; images?: Picture[] | null } | null)[] } | null
  return (r?.items ?? []).flatMap((p) => (p ? [{ uri: p.uri, name: p.name || 'Playlist', art: coverOf(p.images) }] : []))
}
export async function playing(): Promise<Playing | null> {
  const r = (await api('/me/player')) as { is_playing: boolean; item?: { name?: string; artists?: { name: string }[]; album?: { images?: Picture[] } } | null; device?: { name?: string } } | null
  return r ? { on: r.is_playing, title: r.item?.name ?? '', by: (r.item?.artists ?? []).map((a) => a.name).join(', '), where: r.device?.name ?? '', art: coverOf(r.item?.album?.images) } : null
}
const on = (device?: string) => (device ? `?device_id=${encodeURIComponent(device)}` : '')
export const play = (o: { uri?: string; device?: string } = {}) => api(`/me/player/play${on(o.device)}`, { method: 'PUT', ...(o.uri ? { body: { context_uri: o.uri } } : {}) })
/** Moves what was playing elsewhere to this device and carries on. */
export const move = (device: string) => api('/me/player', { method: 'PUT', body: { device_ids: [device], play: true } })
export const pause = () => api('/me/player/pause', { method: 'PUT' })
export const skip = (way: 'next' | 'previous') => api(`/me/player/${way}`, { method: 'POST' })
/** The playlist's own page, which a phone opens in the Spotify app. */
export const pageOf = (uri: string) => { const m = /^spotify:playlist:([A-Za-z0-9]+)$/.exec(uri); return m ? `https://open.spotify.com/playlist/${m[1]}` : '' }
