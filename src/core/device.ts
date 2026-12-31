// Settings that belong to this one device: links to other companies, and the passcode for paid extras.
// They sit outside the database on purpose, so a backup file never carries them. "Delete everything" clears them.
export interface Spotify { clientId: string; access: string; refresh: string; until: number; /** What the person agreed to, as Spotify names it. Missing on links made before 0.5.5. */ scopes?: string }
export interface Device {
  passcode?: string
  /** What the server said it can do with that passcode. */
  can?: { voice: boolean; typing: boolean }
  /** How a recording becomes text. undefined = not asked yet. */
  voiceWay?: 'server' | 'browser' | 'keep'
  /** The person agreed to send what they type for better suggestions. */
  typing?: boolean
  spotify?: Spotify
  /** The one line saying where Settings went has been read. */
  knowsSettings?: boolean
  /** Kept only while Spotify's own page is open. */
  linking?: { clientId: string; verifier: string; state: string }
}
const KEY = 'bloom-device', listeners = new Set<() => void>()
let held: Device | null = null
const store = () => (typeof localStorage === 'undefined' ? null : localStorage)
export function device(): Device { if (!held) { try { held = JSON.parse(store()?.getItem(KEY) ?? '{}') as Device } catch { held = {} } } return held }
export function setDevice(p: Partial<Device>) {
  held = { ...device(), ...p }
  try { store()?.setItem(KEY, JSON.stringify(held)) } catch { /* private window: it lasts for this visit */ }
  listeners.forEach((f) => f())
}
export function forgetDevice() { held = {}; try { store()?.removeItem(KEY) } catch { /* nothing kept */ } listeners.forEach((f) => f()) }
export const onDevice = (fn: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { held = null; fn() } }
  listeners.add(fn); if (typeof window !== 'undefined') window.addEventListener('storage', other)
  return () => { listeners.delete(fn); if (typeof window !== 'undefined') window.removeEventListener('storage', other) }
}
