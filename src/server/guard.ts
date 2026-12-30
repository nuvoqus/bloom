// The paid extras cost the owner money and carry private words, so each route checks a passcode first. Nothing here logs what was sent.
import { createHash, timingSafeEqual } from 'node:crypto'

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())
export const no = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
export const yes = (body: object) => Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
export const can = () => ({ voice: !!process.env.OPENAI_API_KEY, typing: !!process.env.ANTHROPIC_API_KEY })

/** Returns a refusal, or null when the request may go on. */
export async function refuse(req: Request): Promise<Response | null> {
  const site = req.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return no(403, 'other-site')
  const real = process.env.BLOOM_PASSCODE ?? ''
  if (real.length < 12) return no(503, 'not-set-up')
  if (same(req.headers.get('x-bloom-passcode') ?? '', real)) return null
  await new Promise((r) => setTimeout(r, 800))
  return no(401, 'passcode')
}
