import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'

export type Side = 'left' | 'right' | 'up'
const FAR = 90
/** Follows a finger or mouse on a card and says which way it was let go. Buttons must always do the same. up = also watch for upward swipes; leave it off where the page scrolls. */
export function useSwipe(onSwipe: (s: Side) => void, up = false) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null), from = useRef<{ x: number; y: number } | null>(null)
  const sideOf = (x: number, y: number): Side | null => (up && y < -FAR && Math.abs(y) > Math.abs(x) ? 'up' : x > FAR ? 'right' : x < -FAR ? 'left' : null), way = drag && sideOf(drag.x, drag.y)
  const bind = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!e.isPrimary || e.button !== 0) return; from.current = { x: e.clientX, y: e.clientY } },
    // The card takes hold of the finger only once it really moves, so a tap on a button inside it stays a tap.
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (!from.current) return; if (!drag) { if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) < 8) return; e.currentTarget.setPointerCapture(e.pointerId) } setDrag({ x: e.clientX - from.current.x, y: up ? Math.min(0, e.clientY - from.current.y) : 0 }) },
    // Worked out from where the finger left, not from the last picture drawn, so a quick flick counts too.
    onPointerUp: (e: PointerEvent<HTMLElement>) => { const f = from.current; from.current = null; setDrag(null); const side = f && sideOf(e.clientX - f.x, e.clientY - f.y); if (side) onSwipe(side) },
    onPointerCancel: () => { from.current = null; setDrag(null) },
  }
  const style: CSSProperties | undefined = drag ? { transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 24}deg)` } : undefined
  return { way, bind, style }
}
