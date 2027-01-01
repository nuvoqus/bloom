// The shape of a day: a few coloured parts with a name. They guide, and never hold tasks or mark anything as missed. Pure.
import type { DayBlock } from './types.ts'

export const BLOCKS_MAX = 12
export const toMin = (hm: string) => { const [h = 0, m = 0] = hm.split(':').map(Number); return h * 60 + m }
export const toHm = (n: number) => { const m = Math.max(0, Math.min(1439, Math.round(n))); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
export const TINTS = ['peach', 'butter', 'pink', 'lilac', 'mint', 'sky']
/** A gentle day to begin from. Every part can be changed or taken out. */
export const GENTLE: Omit<DayBlock, 'id'>[] = [
  { name: 'Morning routine', start: '08:00', min: 45 }, { name: 'Look at today', start: '08:45', min: 15 }, { name: 'Close one loop', start: '09:00', min: 30 }, { name: 'Deep work', start: '09:30', min: 120 },
  { name: 'Lunch and a real break', start: '11:30', min: 60 }, { name: 'Small admin', start: '12:30', min: 15 }, { name: 'Making things', start: '12:45', min: 90 }, { name: 'Loose ends', start: '14:15', min: 30 },
]
export interface Part extends DayBlock { from: number; to: number; tint: string }
/** Today's parts in order, with any "running late" already added. A part that the next one was moved away from stretches to meet it. */
export function partsOf(blocks: DayBlock[], late: Record<string, number> = {}): Part[] {
  const l = [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start)).map((b, i) => { const from = toMin(b.start) + (late[b.id] ?? 0); return { ...b, from, to: from + b.min, tint: TINTS[i % TINTS.length]! } })
  l.forEach((p, i) => { const n = l[i + 1]; if (n && (late[n.id] ?? 0) > (late[p.id] ?? 0) && toMin(p.start) + p.min === toMin(n.start)) p.to = n.from })
  return l.filter((p) => p.from < 1440).map((p) => ({ ...p, to: Math.min(1440, p.to) }))
}
export const nowIn = (parts: Part[], m: number) => ({ on: parts.filter((p) => p.from <= m && m < p.to).at(-1) ?? null, next: parts.find((p) => p.from > m) ?? null })
/** Everything that has not begun moves by this much. What is happening now just lasts longer. */
export const pushed = (blocks: DayBlock[], late: Record<string, number>, m: number, by: number): Record<string, number> => ({ ...late, ...Object.fromEntries(partsOf(blocks, late).filter((p) => p.from > m).map((p) => [p.id, (late[p.id] ?? 0) + by])) })
/** The same day, beginning at another time. */
export const startingAt = (blocks: DayBlock[], hm: string): DayBlock[] => { const first = Math.min(...blocks.map((b) => toMin(b.start))), by = toMin(hm) - first; return blocks.map((b) => ({ ...b, start: toHm(toMin(b.start) + by) })) }
/** From a backup: only what is whole. */
export const validBlocksOfDay = (v: unknown): DayBlock[] => (Array.isArray(v) ? v : []).flatMap((x: Partial<DayBlock> | null) => (x && typeof x.id === 'string' && typeof x.name === 'string' && x.name.trim() && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.start)) && Number.isFinite(x.min) ? [{ id: x.id.slice(0, 60), name: x.name.slice(0, 60), start: x.start!, min: Math.min(720, Math.max(5, Math.round(x.min!))) }] : [])).slice(0, BLOCKS_MAX)
