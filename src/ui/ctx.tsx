'use client'
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { device, onDevice, type Device } from '../core/device.ts'
import type { Role, MusicLink, Track } from '../core/types.ts'
import type { Words } from '../core/words.ts'
import type { Day, Session, Snapshot, Task } from '../core/types.ts'
import type { TodayList } from '../core/day.ts'
import type { SlotId } from '../core/year.ts'
import type { Shape } from '../core/shape.ts'
import type { Area } from '../core/wheel.ts'
import { DayFull } from '../core/actions.ts'
import { say } from '../core/change.ts'

export type Tab = 'today' | 'now' | 'plan' | 'life' | 'reset' | 'settings' | 'step' | 'began' | 'rest' | 'finish'
export type Sheet = { kind: 'stuck' } | { kind: 'capture' } | { kind: 'adjust' } | { kind: 'pick'; for: 'today' | 'now' | 'step' } | { kind: 'task'; id: string } | { /** Picks tasks to go under this one. */ kind: 'bring'; id: string } | { /** Picks the task this one goes under. */ kind: 'under'; id: string } | { /** Which part of life a task feeds. */ kind: 'part'; id: string } | { kind: 'target'; role: Role } | { kind: 'goal'; id: string } | { kind: 'plant'; slot: SlotId } | { kind: 'become'; id: string } | { kind: 'becoming'; from?: string; area?: string } | { kind: 'wheel' } | { kind: 'blocks' } | { kind: 'page'; id: string } | { kind: 'assessment'; id: string | null; courseId?: string } | { kind: 'course'; id: string | null; track?: Track; group?: string } | { kind: 'programme'; name: string } | { kind: 'event'; id: string | null; date?: string; courseId?: string } | { kind: 'search' } | { kind: 'plan' } | { kind: 'item'; id: string } | { kind: 'cards'; topic: string | null } | { kind: 'spend'; id: string | null } | null
export interface Ctx {
  snap: Snapshot; today: string; now: number; day: Day; shape: Shape; live: Session | undefined; list: TodayList; nowTask: Task | undefined
  /** The parts of the wheel, and the one a task feeds. */ areas: Area[]; partOf: (t: Task) => Area | null
  awayDays: number; tab: Tab; /** What follows the tab in the address: a Settings page, or a part of a screen. */ part: string; /** The last main screen, for the way back out of Settings. */ from: Tab; go: Go; sheet: Sheet; open: (s: Sheet) => void
  words: Words | null; player: MusicLink | null; listen: (m: MusicLink | null) => void
}
export type Go = (t: Tab, part?: string) => void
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
const tabs: Tab[] = ['today', 'now', 'plan', 'life', 'reset', 'settings', 'step', 'began', 'rest', 'finish']
/** Addresses from before 0.6 still open the right screen. */
const old: Record<string, Tab> = { calendar: 'plan', vault: 'life' }
let from: Tab = 'today'
/** Each screen has its own address, so the phone's back button works, in Settings too. */
export function useTab(): { tab: Tab; part: string; from: Tab; go: Go } {
  const hash = useSyncExternalStore((fn) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn) }, () => location.hash.slice(1), () => '')
  const [a = '', part = ''] = hash.split('/'), tab = old[a] ?? (tabs.includes(a as Tab) ? (a as Tab) : 'today')
  if (['today', 'now', 'plan', 'life'].includes(tab)) from = tab
  return { tab, part, from, go: goTo }
}
const goTo: Go = (t, part) => { location.hash = part ? `${t}/${part}` : t }
export const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
/** 4:05, or 1:04:05 once there are hours. */
export const lapse = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0'); return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}` }
export const minutes = (n: number) => (n < 60 ? `${n} min` : n % 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n / 60} h`)
