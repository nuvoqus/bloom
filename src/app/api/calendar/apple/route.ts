// Passes one calendar request on to Apple, because Apple refuses web pages. It can only reach iCloud's calendar servers, and it keeps and logs nothing.
import { no, yes } from '../../../../server/guard.ts'
export const dynamic = 'force-dynamic'
export const maxDuration = 30
const METHODS = ['PROPFIND', 'REPORT', 'GET', 'PUT', 'DELETE'], MAX = 8_000_000
const allowed = (u: URL) => u.protocol === 'https:' && !u.port && !u.username && !u.password && /^(p\d{1,4}-)?caldav\.icloud\.com$/.test(u.hostname)
const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : '')

export async function POST(req: Request) {
  if ((req.headers.get('sec-fetch-site') ?? 'same-origin') !== 'same-origin') return no(403, 'other-site')
  let b: Record<string, unknown>; try { b = (await req.json()) as Record<string, unknown> } catch { return no(400, 'request') }
  const user = text(b?.user, 320), password = text(b?.password, 200), method = text(b?.method, 10); let url: URL; try { url = new URL(text(b?.url, 2000)) } catch { return no(400, 'request') }
  if (!user || user.includes(':') || !password || !METHODS.includes(method) || !allowed(url)) return no(400, 'request')
  const body = method === 'GET' || method === 'DELETE' ? undefined : text(b.body, 500_000), match = text(b.match, 300)
  const headers: Record<string, string> = { Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`, 'User-Agent': 'Bloom', ...(body !== undefined && { 'Content-Type': method === 'PUT' ? 'text/calendar; charset=utf-8' : 'application/xml; charset=utf-8' }), ...(b.depth === '0' || b.depth === '1' ? { Depth: b.depth } : {}), ...(match && { 'If-Match': match }) }
  try {
    // Redirects are followed by hand, so the password can never be carried to another address.
    for (let n = 0; n < 4; n++) {
      const r = await fetch(url, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(20_000) })
      const to = r.status >= 300 && r.status < 400 && r.headers.get('location')
      if (to) { url = new URL(to, url); if (!allowed(url)) return no(502, 'service'); continue }
      const out = await r.text(); if (out.length > MAX) return no(502, 'too-large')
      return yes({ status: r.status, etag: r.headers.get('etag'), url: url.href, text: out })
    }
    return no(502, 'service')
  } catch { return no(502, 'service') }
}
