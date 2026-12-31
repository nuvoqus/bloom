// Two soft notes, made by the browser itself. It only sounds while Bloom is awake: a phone pauses web apps when it locks.
import { hereNow } from '../music/here.ts'

let ctx: AudioContext | null = null
/** Call from a tap. Phones allow sound only after one. */
export function readySound() {
  try {
    // Ambient mixes with music from another app instead of stopping it. Left alone while Spotify plays inside Bloom, which needs its own mode.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = hereNow().id ? 'auto' : 'ambient'
    ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  } catch { /* no sound here */ }
}
export async function chime(): Promise<boolean> {
  try {
    if (!ctx) return false
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))])
    if (ctx.state !== 'running') return false
    const t = ctx.currentTime + 0.03
    for (const [note, at] of [[523.25, 0], [783.99, 0.22]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = note
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.16, t + at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 1.1)
      o.connect(g).connect(ctx.destination); o.start(t + at); o.stop(t + at + 1.2)
    }
    return true
  } catch { return false }
}
