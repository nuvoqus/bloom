import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { moved } from '../core/order.ts'

const HOLD = 380, SLOP = 9, EDGE = 84
interface Box { x: number; y: number; w: number; h: number }
interface Drag { el: HTMLElement; all: HTMLElement[]; at: Box[]; from: number; to: number; x: number; y: number; px: number; py: number; scroller: Element; top: number; column: boolean; frame: number }
const scrollerOf = (el: HTMLElement): Element => { for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return document.scrollingElement ?? document.documentElement }
/**
 * Press and hold something marked data-move, then drag it to a new place. A mouse needs no hold.
 * Until the hold is over the page scrolls as always. Nothing in the page is moved around while the finger is down (iPhones lose the touch if it is): the others only slide aside.
 * There must always be a way to do the same with taps: `picked` and `tap` are for that.
 */
export function useArrange(saved: string[], onMove: (ids: string[], id: string) => Promise<unknown>) {
  const key = saved.join('|'), [draft, setDraft] = useState<string[] | null>(null), [lifted, setLifted] = useState(false), [picked, pick] = useState<string | null>(null), box = useRef<HTMLElement | null>(null), drag = useRef<Drag | null>(null), press = useRef<{ stop: () => void } | null>(null), ate = useRef(-1e6)
  useEffect(() => setDraft(null), [key]); const ids = draft ?? saved, now = useRef({ ids, onMove }); useEffect(() => { now.current = { ids, onMove } })
  useEffect(() => () => press.current?.stop(), [])
  const commit = (from: number, to: number) => { const was = now.current.ids, next = moved(was, from, to); flushSync(() => setDraft(next)); void now.current.onMove(next, was[from]!).then((ok) => { if (ok === false) setDraft(null) }) }
  const draw = (d: Drag) => {
    const down = d.scroller.scrollTop - d.top, me = d.at[d.from]!, dx = d.px - d.x, dy = d.py - d.y + down, cx = me.x + me.w / 2 + dx, cy = me.y + me.h / 2 + dy; d.el.style.transform = `translate(${d.column ? 0 : dx}px, ${dy}px) scale(1.04)`
    let to = d.from
    if (d.column) to = d.at.filter((b, n) => n !== d.from && b.y + b.h / 2 < cy).length
    else { let near = Infinity; d.at.forEach((b, n) => { const far = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy); if (far < near) { near = far; to = n } }) }
    if (to === d.to) return; d.to = to
    const gap = d.column && d.at[1] ? d.at[1].y - d.at[0]!.y - d.at[0]!.h : 0
    d.all.forEach((el, n) => { if (n === d.from) return; const goes = n > d.from && n <= to ? n - 1 : n < d.from && n >= to ? n + 1 : n; el.style.transform = goes === n ? '' : d.column ? `translateY(${(goes - n) * (me.h + gap)}px)` : `translate(${d.at[goes]!.x - d.at[n]!.x}px, ${d.at[goes]!.y - d.at[n]!.y}px)` })
  }
  const end = (keep: boolean) => {
    const d = drag.current; if (!d) return; drag.current = null; cancelAnimationFrame(d.frame); ate.current = performance.now(); setLifted(false); if (keep && d.to !== d.from) commit(d.from, d.to)
    for (const el of d.all) { el.style.transition = 'none'; el.style.transform = ''; delete el.dataset.held; void el.offsetWidth; el.style.transition = '' }
  }
  const lift = (el: HTMLElement, x: number, y: number) => {
    const all = [...box.current!.querySelectorAll<HTMLElement>('[data-move]')], from = all.indexOf(el); if (from < 0 || all.length < 2) return
    const at = all.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }), scroller = scrollerOf(el), d: Drag = { el, all, at, from, to: from, x, y, px: x, py: y, scroller, top: scroller.scrollTop, column: at.every((b) => Math.abs(b.x - at[0]!.x) < 2), frame: 0 }
    drag.current = d; el.dataset.held = 'true'; getSelection()?.removeAllRanges(); setLifted(true); pick(null)
    // Near the top or the bottom the page comes along.
    const tick = () => { const low = innerHeight - EDGE - 60, by = d.py < EDGE ? (d.py - EDGE) / 9 : d.py > low ? Math.min(12, (d.py - low) / 9) : 0; if (by) { d.scroller.scrollTop += by; draw(d) } d.frame = requestAnimationFrame(tick) }; d.frame = requestAnimationFrame(tick); draw(d)
  }
  const bind = {
    // Kept from before the touch begins, because a phone decides then whether a page may be held still.
    ref: (el: HTMLElement | null) => { box.current = el; if (!el) return; const still = (e: TouchEvent) => { if (drag.current && e.cancelable) e.preventDefault() }; el.addEventListener('touchmove', still, { passive: false }); return () => { el.removeEventListener('touchmove', still); box.current = null } },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      ate.current = -1e6
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-move]'); if (!el || !e.isPrimary || e.button !== 0 || (e.target as HTMLElement).closest('input, textarea, select, [data-still]')) return
      press.current?.stop(); const id = e.pointerId, mouse = e.pointerType === 'mouse', x = e.clientX, y = e.clientY; let last = { x, y }
      const wait = mouse ? 0 : window.setTimeout(() => lift(el, last.x, last.y), HOLD)
      const move = (m: globalThis.PointerEvent) => { if (m.pointerId !== id) return; last = { x: m.clientX, y: m.clientY }; const d = drag.current; if (d) { d.px = m.clientX; d.py = m.clientY; draw(d) } else if (Math.hypot(m.clientX - x, m.clientY - y) > SLOP) { if (mouse) { lift(el, x, y); if (drag.current) { drag.current.px = m.clientX; drag.current.py = m.clientY; draw(drag.current) } } else stop() } }
      const up = (m: globalThis.PointerEvent) => { if (m.pointerId === id) { stop(); end(true) } }, off = (m: globalThis.PointerEvent) => { if (m.pointerId === id) { stop(); end(false) } }, esc = (k: KeyboardEvent) => { if (k.key === 'Escape' && drag.current) { k.stopPropagation(); stop(); end(false) } }, menu = (m: Event) => { if (!mouse) m.preventDefault() }
      const stop = () => { clearTimeout(wait); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); removeEventListener('keydown', esc, true); removeEventListener('contextmenu', menu); press.current = null }
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', off); addEventListener('keydown', esc, true); addEventListener('contextmenu', menu); press.current = { stop: () => { stop(); end(false) } }
    },
    // Letting go is not a tap.
    onClickCapture: (e: MouseEvent) => { if (drag.current || e.detail > 0 && performance.now() - ate.current < 350) { e.preventDefault(); e.stopPropagation() } },
    'data-arranging': lifted || undefined,
  }
  /** With taps: the first one picks something up, the second says where it goes. */
  const tap = (id: string) => { if (picked === null) pick(id); else { if (picked !== id) commit(ids.indexOf(picked), ids.indexOf(id)); pick(null) } }
  return { ids, bind, picked, tap, drop: () => pick(null) }
}
