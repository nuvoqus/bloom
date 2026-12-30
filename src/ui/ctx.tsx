'use client'
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { device, onDevice, type Device } from '../core/device.ts'
import type { MusicLink } from '../core/types.ts'
import type { Words } from '../core/words.ts'
import type { Day, Session, Snapshot, Task } from '../core/types.ts'
import type { Shape } from '../core/shape.ts'
import { DayFull } from '../core/actions.ts'
import { say } from '../core/change.ts'

export type Tab = 'today' | 'now' | 'calendar' | 'vault' | 'reset'
export type Sheet = { kind: 'stuck' } | { kind: 'fits' } | { kind: 'pick'; for: 'today' | 'now' } | { kind: 'task'; id: string } | { kind: 'page'; id: string } | { kind: 'assessment'; id: string | null; courseId?: string } | { kind: 'course'; id: string | null } | { kind: 'event'; id: string | null; date?: string; courseId?: string } | { kind: 'search' } | { kind: 'plan' } | { kind: 'spend'; id: string | null } | null
export interface Ctx {
  snap: Snapshot; today: string; now: number; day: Day; shape: Shape; live: Session | undefined; nowTask: Task | undefined
  awayDays: number; tab: Tab; go: (t: Tab) => void; sheet: Sheet; open: (s: Sheet) => void
  words: Words | null; player: MusicLink | null; listen: (m: MusicLink | null) => void
}
export const BloomContext = createContext<Ctx | null>(null)
export const useBloom = () => { const c = useContext(BloomContext); if (!c) throw new Error('outside Bloom'); return c }

/** Runs a tap. A full day becomes a friendly line; anything else says that nothing was lost. */
export function run(work: Promise<unknown>) {
  return work.then(() => true, (e: unknown) => { say(e instanceof DayFull ? e.message : 'That did not save. Please try again.'); return false })
}

/** Settings kept on this device only. */
const none: Device = {}
export const useDevice = () => useSyncExternalStore(onDevice, device, () => none)

/** The current time, refreshed often enough for a countdown only while one runs, and on return to the app. */
export function useNow(fast: boolean) {
  const [now, set] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => set(Date.now()); tick()
    const t = setInterval(tick, fast ? 500 : 20_000)
    document.addEventListener('visibilitychange', tick); window.addEventListener('focus', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); window.removeEventListener('focus', tick) }
  }, [fast])
  return now
}
const tabs: Tab[] = ['today', 'now', 'calendar', 'vault', 'reset']
const readTab = (): Tab => { const h = location.hash.slice(1) as Tab; return tabs.includes(h) ? h : 'today' }
export function useTab(): [Tab, (t: Tab) => void] {
  const tab = useSyncExternalStore((fn) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn) }, readTab, () => 'today' as Tab)
  return [tab, (t) => { location.hash = t }]
}
export const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const minutes = (n: number) => (n < 60 ? `${n} min` : n % 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n / 60} h`)
