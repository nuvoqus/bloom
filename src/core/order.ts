// Putting things in the person's own order. Pure.
/** The saved order first. What it doesn't name keeps its usual order, after the rest. */
export function inOrder<T>(list: T[], idOf: (x: T) => string, order: string[] | undefined): T[] {
  if (!order?.length) return list
  const at = new Map(order.map((id, n) => [id, n])); return list.map((x, n) => ({ x, n, k: at.get(idOf(x)) ?? Infinity })).sort((a, b) => (a.k === b.k ? a.n - b.n : a.k - b.k)).map((r) => r.x)
}
/** Takes one out and puts it in another one's place. */
export function moved<T>(list: T[], from: number, to: number): T[] { const out = [...list]; if (from < 0 || from >= out.length || to < 0 || to >= out.length) return out; const [x] = out.splice(from, 1); out.splice(to, 0, x!); return out }
/** The order to keep. Ones that aren't on show just now hold their place after the one they followed. */
export function keepOrder(shown: string[], before: string[] = []): string[] {
  const out = [...shown], has = new Set(shown)
  before.forEach((id, n) => { if (has.has(id)) return; const prev = before.slice(0, n).findLast((x) => has.has(x)); out.splice(prev === undefined ? 0 : out.indexOf(prev) + 1, 0, id); has.add(id) })
  return out
}
export const validOrder = (v: unknown, max = 60): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && /^[\w-]{1,40}$/.test(x)))].slice(0, max) : [])
