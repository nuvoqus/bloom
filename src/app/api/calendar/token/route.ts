// Google and Microsoft give a lasting link only to an app that shows a secret, and a secret cannot live in a web page. So this one step happens here. Nothing is kept or logged.
import { no, yes } from '../../../../server/guard.ts'
export const dynamic = 'force-dynamic'
export const maxDuration = 15
const apps = () => ({
  google: { url: 'https://oauth2.googleapis.com/token', id: process.env.GOOGLE_CLIENT_ID ?? '', secret: process.env.GOOGLE_CLIENT_SECRET ?? '' },
  outlook: { url: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', id: process.env.MICROSOFT_CLIENT_ID ?? '', secret: process.env.MICROSOFT_CLIENT_SECRET ?? '' },
})
/** Which calendars this copy of Bloom can offer. The ids are public by design; the secrets never leave. */
export function GET() { const a = apps(); return yes({ apple: true, google: a.google.id && a.google.secret ? a.google.id : null, outlook: a.outlook.id && a.outlook.secret ? a.outlook.id : null }) }

export async function POST(req: Request) {
  if ((req.headers.get('sec-fetch-site') ?? 'same-origin') !== 'same-origin') return no(403, 'other-site')
  let b: Record<string, unknown>; try { b = (await req.json()) as Record<string, unknown> } catch { return no(400, 'request') }
  const text = (v: unknown) => (typeof v === 'string' && v.length <= 8000 ? v : ''), app = b?.brand === 'google' ? apps().google : b?.brand === 'outlook' ? apps().outlook : null
  if (!app) return no(400, 'request')
  if (!app.id || !app.secret) return no(503, 'not-set-up')
  const refresh = text(b.refresh), code = text(b.code); if (!refresh && !code) return no(400, 'request')
  const form = new URLSearchParams({ client_id: app.id, client_secret: app.secret, ...(refresh ? { grant_type: 'refresh_token', refresh_token: refresh } : { grant_type: 'authorization_code', code, code_verifier: text(b.verifier), redirect_uri: text(b.back) }) })
  try {
    const r = await fetch(app.url, { method: 'POST', body: form, signal: AbortSignal.timeout(10_000) }), t = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }
    if (!r.ok || !t.access_token) return t.error === 'invalid_grant' ? no(401, 'link') : no(r.status === 429 ? 429 : 502, 'service')
    return yes({ access: t.access_token, refresh: t.refresh_token ?? null, seconds: t.expires_in ?? 3600, scope: t.scope ?? '' })
  } catch { return no(502, 'service') }
}
