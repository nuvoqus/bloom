// Records speech. The recording is handed back whole, to be saved before anything else is done with it.
export const MAX_SECONDS = 600
export interface Recording { data: ArrayBuffer; mime: string; seconds: number; at: number; heard: string }
export interface Recorder { stop: () => void; cancel: () => void; level: () => number; done: Promise<Recording | null> }

interface Result { isFinal: boolean; 0: { transcript: string } }
interface Speech { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { results: ArrayLike<Result> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; start: () => void; stop: () => void }
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const speech = () => { const w = window as unknown as { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech }; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
/** iPhone and iPad leave this out: it does not work in Home Screen apps, and their keyboard has its own microphone. */
export const browserCanWrite = () => typeof window !== 'undefined' && !!speech() && !isApple()
export const canRecord = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export async function record(listen: boolean): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m)), off = () => stream.getTracks().forEach((t) => t.stop())
  let r: MediaRecorder
  try { r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 }) } catch (e) { off(); throw e }
  const parts: Blob[] = [], at = Date.now(); let keep = true, heard = '', over = false
  let ctx: AudioContext | null = null, look: AnalyserNode | null = null
  try { ctx = new AudioContext(); look = ctx.createAnalyser(); look.fftSize = 512; ctx.createMediaStreamSource(stream).connect(look) } catch { /* only the moving dots are lost */ }
  const wave = new Uint8Array(512)

  let ear: Speech | null = null, before = '', hush: () => void = () => {}
  const quiet = new Promise<void>((yes) => { hush = yes })
  if (listen && browserCanWrite()) try {
    ear = new (speech()!)(); ear.continuous = true; ear.interimResults = true; ear.lang = navigator.language
    let now = ''
    ear.onresult = (e) => { now = Array.from(e.results, (x) => x[0].transcript).join(' '); heard = `${before} ${now}`.replace(/\s+/g, ' ').trim() }
    let dead = false
    ear.onerror = (e) => { if (e.error !== 'no-speech') dead = true }
    // Browsers end this by themselves after a silence, so it is started again until the person is finished.
    ear.onend = () => { before = heard; now = ''; if (over || dead) hush(); else try { ear!.start() } catch { hush() } }
    ear.start()
  } catch { ear = null }
  if (!ear) hush()

  const stop = () => { if (over) return; over = true; clearTimeout(limit); document.removeEventListener('visibilitychange', hidden); try { ear?.stop() } catch { hush() } if (r.state !== 'inactive') r.stop() }
  // iPhones cut the microphone when the app is left. Finishing there keeps what was said so far.
  const hidden = () => { if (document.hidden && isApple()) stop() }
  const limit = setTimeout(stop, MAX_SECONDS * 1000)
  document.addEventListener('visibilitychange', hidden)
  const done = new Promise<Recording | null>((yes) => {
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    r.onstop = async () => {
      over = true; clearTimeout(limit); document.removeEventListener('visibilitychange', hidden); try { ear?.stop() } catch { hush() }
      const seconds = Math.max(1, Math.round((Date.now() - at) / 1000)); off(); void ctx?.close().catch(() => {})
      if (!keep || !parts.length) return yes(null)
      await Promise.race([quiet, new Promise((t) => setTimeout(t, 1500))])
      const type = (r.mimeType || mime || parts[0]!.type || 'audio/webm').split(';')[0]!
      yes({ data: await new Blob(parts, { type }).arrayBuffer(), mime: type, seconds, at, heard })
    }
  })
  stream.getAudioTracks()[0]?.addEventListener('ended', stop)
  r.start(1000)
  return { stop, cancel: () => { keep = false; stop() }, done, level: () => { if (!look) return 0; look.getByteTimeDomainData(wave); let m = 0; for (const v of wave) m = Math.max(m, Math.abs(v - 128)); return Math.min(1, m / 60) } }
}
