// Locks a backup with a password, on the device (AES-256-GCM; key from PBKDF2-SHA-256, 600,000 rounds). There is no way back in without the password, and Bloom says so.
const ROUNDS = 600_000
const to64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
const from64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))
async function key(password: string, salt: Uint8Array<ArrayBuffer>, rounds: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function seal(text: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, ROUNDS), new TextEncoder().encode(text))
  return JSON.stringify({ app: 'bloom', locked: 1, rounds: ROUNDS, salt: to64(salt), iv: to64(iv), data: to64(new Uint8Array(data)) })
}
interface Locked { locked: 1; rounds: number; salt: string; iv: string; data: string }
export function lockedFile(text: string): Locked | null {
  try { const f = JSON.parse(text) as Locked; return f.locked === 1 && typeof f.salt === 'string' && typeof f.iv === 'string' && typeof f.data === 'string' && f.rounds >= 100_000 && f.rounds <= 5_000_000 ? f : null } catch { return null }
}
export async function unseal(f: Locked, password: string): Promise<string> {
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(f.iv) }, await key(password, from64(f.salt), f.rounds), from64(f.data))) } catch { throw new Error('That password did not open the file.') }
}
