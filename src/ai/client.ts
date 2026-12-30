// The browser's side of the paid extras. Nothing leaves the device until a passcode is saved and the person has said yes.
import { device, setDevice } from '../core/device.ts'
import { needsSupport } from '../safety/index.ts'

const words: Record<string, string> = {
  passcode: 'That passcode did not match.', 'not-set-up': 'This is not set up on your Bloom address yet.', 'too-long': 'That recording is too long to send.', busy: 'The service is busy, or its credit has run out. Try again later.',
  key: 'The key on your Bloom address was refused. Check it in Vercel.', empty: 'There was no sound in that recording.', format: 'This kind of recording can’t be sent.',
}
export class AiError extends Error { constructor(readonly code: string) { super(words[code] ?? 'That did not work this time.') } }
async function ask(path: string, init: RequestInit, passcode = device().passcode ?? ''): Promise<Record<string, unknown>> {
  let r: Response
  try { r = await fetch(`/api/ai${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), 'x-bloom-passcode': passcode } }) } catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new AiError('offline') }
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>
  if (!r.ok) throw new AiError(typeof body.error === 'string' ? body.error : 'service')
  return body
}
/** Checks a passcode and remembers what it opens. */
export async function connect(passcode: string) {
  if (!/^[\x21-\x7e]{12,200}$/.test(passcode)) throw new AiError('passcode')
  const c = await ask('', {}, passcode), can = { voice: c.voice === true, typing: c.typing === true }
  setDevice({ passcode, can }); return can
}
export const disconnect = () => setDevice({ passcode: undefined, can: undefined, typing: false, voiceWay: device().voiceWay === 'server' ? undefined : device().voiceWay })

export async function toText(data: ArrayBuffer, mime: string): Promise<string> {
  const r = await ask('/voice', { method: 'POST', headers: { 'Content-Type': mime.split(';')[0]! }, body: data })
  if (typeof r.text !== 'string' || !r.text) throw new AiError('empty')
  return r.text
}
const seen = new Map<string, string>()
/** The ending for one line, or ''. Wording that sounds like a crisis is never sent. */
export async function ending(line: string, signal: AbortSignal): Promise<string> {
  const d = device(); if (!d.typing || !d.can?.typing || line.length > 300 || line.trim().split(/\s+/).length < 2 || line.trim().length < 6 || needsSupport(line)) return ''
  const had = seen.get(line); if (had !== undefined) return had
  try { const r = await ask('/typing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: line }), signal }), e = typeof r.ending === 'string' ? r.ending : ''; if (seen.size > 200) seen.clear(); seen.set(line, e); return e } catch { return '' }
}
