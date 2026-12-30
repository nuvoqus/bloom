// Sends one recording to OpenAI and returns the words. Nothing is stored here.
import { no, refuse, yes } from '../../../../server/guard.ts'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const MAX = 4_300_000 // Vercel takes 4.5 MB at most
const ending: Record<string, string> = { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }

export async function POST(req: Request) {
  const stop = await refuse(req); if (stop) return stop
  const key = process.env.OPENAI_API_KEY; if (!key) return no(503, 'not-set-up')
  const type = (req.headers.get('content-type') ?? '').split(';')[0]!.trim(), ext = ending[type]
  if (!ext) return no(415, 'format')
  if (Number(req.headers.get('content-length') ?? 0) > MAX) return no(413, 'too-long')
  const data = await req.arrayBuffer()
  if (!data.byteLength) return no(400, 'empty')
  if (data.byteLength > MAX) return no(413, 'too-long')
  const form = new FormData(); form.set('model', 'gpt-transcribe'); form.set('file', new File([data], `voice.${ext}`, { type }))
  try {
    const r = await fetch(`${process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1'}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(55_000) })
    if (!r.ok) return no(r.status === 429 ? 429 : 502, r.status === 429 ? 'busy' : r.status === 401 ? 'key' : 'service')
    const out = (await r.json()) as { text?: unknown }
    return yes({ text: typeof out.text === 'string' ? out.text.trim() : '' })
  } catch { return no(502, 'service') }
}
