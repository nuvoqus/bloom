import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'

export type Side = 'left' | 'right' | 'up'
const FAR = 90
/** Follows a finger or mouse on a card and says which way it was let go. Buttons must always do the same. up = also watch for upward swipes; leave it off where the page scrolls. */
export function useSwipe(onSwipe: (s: Side) => void, up = false) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null), from = useRef<{ x: number; y: number } | null>(null)
  const way: Side | null = !drag ? null : up && drag.y < -FAR && Math.abs(drag.y) > Math.abs(drag.x) ? 'up' : drag.x > FAR ? 'right' : drag.x < -FAR ? 'left' : null
  const bind = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!e.isPrimary || e.button !== 0) return; from.current = { x: e.clientX, y: e.clientY } },
    // The card takes hold of the finger only once it really moves, so a tap on a button inside it stays a tap.
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (!from.current) return; if (!drag) { if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) < 8) return; e.currentTarget.setPointerCapture(e.pointerId) } setDrag({ x: e.clientX - from.current.x, y: up ? Math.min(0, e.clientY - from.current.y) : 0 }) },
    onPointerUp: () => { from.current = null; setDrag(null); if (way) onSwipe(way) },
    onPointerCancel: () => { from.current = null; setDrag(null) },
  }
  const style: CSSProperties | undefined = drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 24}deg)` } : undefined
  return { way, bind, style }
}
