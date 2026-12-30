// Turns a link someone copied from a music app into that company's own player. Only known addresses get through.
import type { MusicLink } from './types.ts'

export interface Player { service: string; src: string; height: number }
const id = /^[A-Za-z0-9_-]{5,80}$/

export function playerFor(link: string): Player | null {
  let u: URL; try { u = new URL(/^https?:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`) } catch { return null }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, ''), p = u.pathname.split('/').filter(Boolean)
  if (host === 'open.spotify.com') {
    if (p[0]?.startsWith('intl-')) p.shift(); if (p[0] === 'embed') p.shift()
    const [kind, key] = p
    return kind && key && ['track', 'album', 'playlist', 'artist', 'show', 'episode'].includes(kind) && id.test(key) ? { service: 'Spotify', src: `https://open.spotify.com/embed/${kind}/${key}`, height: 152 } : null
  }
  if (host === 'music.apple.com' || host === 'embed.music.apple.com') {
    const kind = p[1]
    if (!/^[a-z]{2}$/.test(p[0] ?? '') || !kind || !['album', 'playlist', 'song', 'music-video', 'station'].includes(kind) || p.length < 3) return null
    const one = u.searchParams.get('i'), song = kind === 'song' || !!one
    return { service: 'Apple Music', src: `https://embed.music.apple.com/${p.map((x) => encodeURIComponent(decodeURIComponent(x))).join('/')}${one && /^\d+$/.test(one) ? `?i=${one}` : ''}`, height: song ? 175 : 450 }
  }
  if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtu.be') {
    const list = u.searchParams.get('list'), v = host === 'youtu.be' ? p[0] : p[0] === 'live' || p[0] === 'shorts' ? p[1] : u.searchParams.get('v')
    const q = list && id.test(list) ? `list=${list}` : ''
    if (v && id.test(v)) return { service: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${v}${q ? `?${q}` : ''}`, height: 220 }
    return q ? { service: 'YouTube', src: `https://www.youtube-nocookie.com/embed/videoseries?${q}`, height: 220 } : null
  }
  if (host === 'soundcloud.com' && p.length >= 2) return { service: 'SoundCloud', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com/${p.join('/')}`)}&visual=false`, height: p[1] === 'sets' ? 300 : 166 }
  if (host === 'deezer.com') {
    if (/^[a-z]{2}$/.test(p[0] ?? '')) p.shift()
    const [kind, key] = p
    return kind && key && ['track', 'album', 'playlist'].includes(kind) && /^\d+$/.test(key) ? { service: 'Deezer', src: `https://widget.deezer.com/widget/auto/${kind}/${key}`, height: kind === 'track' ? 150 : 300 } : null
  }
  return null
}
/** Reads saved links from a backup. Anything that is not a known music link is dropped. */
export const validMusic = (v: unknown): MusicLink[] => (Array.isArray(v) ? v : []).slice(0, 50).flatMap((x: unknown) => {
  const r = x as Partial<MusicLink> | null
  return r && typeof r.id === 'string' && typeof r.url === 'string' && r.url.length <= 500 && playerFor(r.url) ? [{ id: r.id.slice(0, 120), url: r.url, name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 60) : playerFor(r.url)!.service }] : []
})
