'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { lightAt } from '../core/day.ts'
import type { Energy } from '../core/types.ts'

// The sky behind everything. It follows the clock and the weather the person chose, never anything else. Only for show:
// hidden by "Fewer pictures" and Quiet, and it holds still when the phone or the person asks for less movement.

/** One soft cloud, built from round puffs that are lit from above. */
const puffs: [number, number, number][][] = [
  [[60, 92, 40], [250, 96, 36], [104, 74, 50], [206, 78, 46], [156, 58, 58], [128, 98, 42], [190, 102, 40]],
  [[52, 86, 32], [216, 88, 34], [92, 66, 44], [170, 62, 50], [132, 88, 42]],
]
const Cloud = ({ shape, style }: { shape: 0 | 1; style: CSSProperties }) => (
  <svg viewBox="0 0 300 150" className="cloud" style={style}>{puffs[shape]!.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="url(#puff)" />)}<ellipse cx="150" cy="122" rx="112" ry="16" fill="url(#under)" /></svg>
)
const clouds: { shape: 0 | 1; at: CSSProperties & Record<`--${string}`, string> }[] = [
  { shape: 0, at: { top: '5%', left: '46%', width: 'max(300px, 30vw)', '--far': '-9vw', '--slow': '46s' } },
  { shape: 1, at: { top: '27%', left: '-16%', width: 'max(250px, 24vw)', '--far': '12vw', '--slow': '58s' } },
  { shape: 0, at: { top: '48%', left: '62%', width: 'max(340px, 36vw)', '--far': '-13vw', '--slow': '70s' } },
  { shape: 1, at: { top: '70%', left: '-10%', width: 'max(320px, 32vw)', '--far': '10vw', '--slow': '64s' } },
  { shape: 0, at: { top: '86%', left: '40%', width: 'max(300px, 30vw)', '--far': '-8vw', '--slow': '52s' } },
]
const stars = [[8, 6], [22, 13], [37, 5], [55, 17], [71, 8], [88, 14], [14, 31], [64, 33], [92, 40], [30, 44]]
export function Sky({ now, weather, moving }: { now: number; weather: Energy | null; moving: boolean }) {
  const light = lightAt(now)
  return (
    <div aria-hidden="true" className="sky decor" data-light={light} data-weather={weather ?? 'mid'} data-moving={moving}>
      <svg width="0" height="0" className="absolute"><defs><radialGradient id="puff" cx=".42" cy=".2" r=".85"><stop offset="0" stopColor="var(--puff)" /><stop offset=".68" stopColor="var(--puff-mid)" /><stop offset="1" stopColor="var(--puff-low)" /></radialGradient><radialGradient id="under"><stop offset="0" stopColor="var(--puff-low)" stopOpacity=".55" /><stop offset="1" stopColor="var(--puff-low)" stopOpacity="0" /></radialGradient></defs></svg>
      <span className="glow" />
      {light === 'night' && stars.map(([x, y], i) => <span key={i} className="star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * .7}s` }} />)}
      {clouds.map((c, i) => <Cloud key={i} shape={c.shape} style={c.at} />)}
      <span className="mist" />
    </div>
  )
}

/** True when nothing should fly about: the phone asks for less movement, or the person does. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || ['calm', 'hold'].some((k) => document.documentElement.dataset[k] === 'true') || document.documentElement.dataset.theme === 'quiet'

/** A small burst where the person last tapped. Plays once, gets out of the way, and says nothing that a screen reader would miss. */
let spot = { x: 0, y: 0 }
if (typeof window !== 'undefined') addEventListener('pointerdown', (e) => { spot = { x: e.clientX, y: e.clientY } }, { passive: true, capture: true })
export function celebrate(big = false) {
  if (still()) return
  const c = document.createElement('canvas'), g = c.getContext('2d'); if (!g) return
  const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1); c.width = w * d; c.height = h * d; c.setAttribute('aria-hidden', 'true'); c.className = 'pointer-events-none fixed inset-0 z-50 size-full'; document.body.append(c); g.scale(d, d)
  const x = spot.x || w / 2, y = spot.y || h / 2, colours = ['#f3a3b8', '#c7b2ec', '#f6d27e', '#a9cfae', '#a3c0ea', '#f6bfa8']
  const bits = Array.from({ length: big ? 130 : 34 }, (_, i) => { const a = Math.random() * Math.PI * 2, v = (big ? 5 : 3) + Math.random() * (big ? 11 : 5); return { x: big ? Math.random() * w : x, y: big ? -20 - Math.random() * h * .35 : y, a: big ? 0 : Math.cos(a) * v, b: big ? 2 + Math.random() * 4 : Math.sin(a) * v - 4, r: Math.random() * 6, s: 4 + Math.random() * 5, c: colours[i % colours.length]!, t: Math.random() * .3 - .15 } })
  const from = performance.now(), long = big ? 2600 : 1100
  const draw = (t: number) => {
    const at = (t - from) / long; if (at >= 1) { c.remove(); return }
    g.clearRect(0, 0, w, h); g.globalAlpha = Math.min(1, (1 - at) * 2.5)
    for (const b of bits) { b.x += b.a + Math.sin(t / 220 + b.r) * .6; b.y += b.b; b.a *= .97; b.b = b.b * .98 + (big ? .05 : .28); b.r += b.t; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 2)); g.fillStyle = b.c; g.beginPath(); g.ellipse(0, 0, b.s, b.s * .62, 0, 0, 7); g.fill(); g.restore() }
    requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}

/** The bunny on its own cloud. A tap makes it hop. That is all it does, so nothing is lost by not seeing it. */
export function CloudPet({ asleep }: { asleep: boolean }) {
  const [hops, hop] = useState(0), [awake, wake] = useState(false), t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const poke = () => { hop((n) => n + 1); wake(true); clearTimeout(t.current); t.current = window.setTimeout(() => wake(false), 2600) }
  const open = awake || !asleep
  return (
    <div aria-hidden="true" className="decor picture pet relative" onClick={poke}>
      {hops > 0 && <span key={`h${hops}`} className="hearts">{[0, 1, 2].map((i) => <svg key={i} viewBox="0 0 24 24" width="20" height="20" style={{ left: `${34 + i * 15}%`, animationDelay: `${i * .12}s` }}><path d="M12 20C5 15 3.500 11.500 4 8.500c.7-3.800 5.700-4.500 8-1 2.300-3.500 7.300-2.800 8 1 .5 3-1 6.500-8 11.500z" fill={['#ee86a5', '#b79be6', '#f2b36b'][i]} /></svg>)}</span>}
      <svg viewBox="0 0 220 170" className="bob block w-full">
        <g><ellipse cx="110" cy="132" rx="92" ry="22" fill="url(#puff)" /><circle cx="42" cy="122" r="25" fill="url(#puff)" /><circle cx="178" cy="122" r="26" fill="url(#puff)" /><circle cx="78" cy="116" r="30" fill="url(#puff)" /><circle cx="140" cy="116" r="32" fill="url(#puff)" /></g>
        <g key={hops} className={hops ? 'hop' : ''}><g transform="translate(100 118) scale(.84)">
          <g className="ear"><path d="M-6-50C-22-78-58-84-66-70c-6 12 22 28 48 30z" fill="#fffafa" stroke="#e8c9d2" strokeWidth="2" /><path d="M-16-50c-14-16-34-22-42-17 2 8 20 16 38 20z" fill="#f8cdd8" /></g>
          <path d="M14-52C10-84 26-104 38-100c12 5 6 36-8 52z" fill="#fffafa" stroke="#e8c9d2" strokeWidth="2" /><path d="M20-56c0-18 8-34 14-33 5 3 2 22-7 34z" fill="#f8cdd8" />
          <path d="M24 0c-4-30 14-40 40-38 26 2 40 18 38 38z" fill="#fff6f6" stroke="#e8c9d2" strokeWidth="2" /><circle cx="100" cy="-10" r="11" fill="#fff" stroke="#e8c9d2" strokeWidth="2" /><path d="M-50 0c-8-36 14-56 48-56s58 20 50 56z" fill="#fffafa" stroke="#e8c9d2" strokeWidth="2" />
          {open ? <g className="blink"><g fill="#6a3f50"><circle cx="-21" cy="-22" r="4.500" /><circle cx="19" cy="-22" r="4.500" /></g><g fill="#fff"><circle cx="-19.500" cy="-23.600" r="1.500" /><circle cx="20.500" cy="-23.600" r="1.500" /></g></g> : <path d="M-28-22q7 7 14 0M12-22q7 7 14 0" stroke="#7a4b62" strokeWidth="2.600" fill="none" strokeLinecap="round" />}
          <path d="M-4-15h6l-3 4zM-1-11q-4 5-8 2M-1-11q4 5 8 2" stroke="#c9728c" strokeWidth="2" fill="#e694aa" strokeLinecap="round" strokeLinejoin="round" /><ellipse cx="-31" cy="-12" rx="7" ry="4.500" fill="#f9c3cf" /><ellipse cx="30" cy="-12" rx="7" ry="4.500" fill="#f9c3cf" /><ellipse cx="-22" cy="-1" rx="13" ry="7" fill="#fff" stroke="#e8c9d2" strokeWidth="2" /><ellipse cx="20" cy="-1" rx="13" ry="7" fill="#fff" stroke="#e8c9d2" strokeWidth="2" /></g></g>
        <g><circle cx="58" cy="138" r="18" fill="url(#puff)" /><circle cx="160" cy="138" r="20" fill="url(#puff)" /><circle cx="110" cy="146" r="16" fill="url(#puff)" /></g>
      </svg>
    </div>
  )
}
