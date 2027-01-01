import { coverOf } from '../src/music/spotify.ts'
import { lightAt } from '../src/core/day.ts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as act from '../src/core/actions.ts'
import { deleteAll, exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { leftOf, liveSession, timerLength } from '../src/core/day.ts'
import { db, init, load } from '../src/core/db.ts'
import { device, setDevice } from '../src/core/device.ts'
import { playerFor } from '../src/core/music.ts'
import { finish, learn } from '../src/core/words.ts'
import { GET } from '../src/app/api/ai/route.ts'
import { POST as voice } from '../src/app/api/ai/voice/route.ts'
import { POST as typing } from '../src/app/api/ai/typing/route.ts'

beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init(); vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('timer', () => {
  it('takes any whole number of minutes', () => expect([0, 7, 7.4, 9999, NaN].map(timerLength)).toEqual([5, 7, 7, 1440, 5]))
  it('changes the time left, running or paused, and keeps what already ran', async () => {
    const t = (await act.capture('Essay'))[0]!, at = 1_000_000, now = async () => liveSession((await load()).sessions)!
    await act.startTimer(t.id, 25, at); await act.setTimeLeft(40, at + 10 * 60_000); expect(leftOf(await now(), at + 10 * 60_000)).toBe(40 * 60_000); expect((await now()).plannedMin).toBe(50)
    await act.pauseTimer(at + 20 * 60_000); await act.setTimeLeft(3, at + 30 * 60_000); expect((await now()).leftMs).toBe(180_000)
    await act.stopTimer(at + 31 * 60_000); expect((await db.sessions.toArray())[0]!.ranMin).toBe(20)
  })
  it('works again after it ran out', async () => { const t = (await act.capture('A'))[0]!; await act.startTimer(t.id, 1, 0); await act.setTimeLeft(2, 600_000); expect(leftOf(liveSession((await load()).sessions)!, 600_000)).toBe(120_000) })
  it('a backup keeps an unusual length', async () => { await act.setTimerMin(37); const f = await exportAll(); await deleteAll(); await importAll(f); expect((await load()).prefs.timerMin).toBe(37) })
})

describe('long speech', () => {
  it('keeps every word', async () => { const long = `I need to sort out the flat before Friday. ${'Then there is more to say. '.repeat(40)}`.trim(), t = (await act.capture(long))[0]!; expect(t.title).toBe('I need to sort out the flat before Friday.'); expect(t.note).toBe(long) })
  it('shortens at a word when there is no sentence', async () => { const long = 'word '.repeat(80).trim(), t = (await act.capture(long))[0]!; expect(t.title.length).toBeLessThan(110); expect(t.title.endsWith('…')).toBe(true); expect(t.note).toBe(long) })
})

describe('typing help', () => {
  const w = learn(['Email Dr Uwase about the robotics lab', 'Email Dr Uwase the slides', 'Buy oat milk', 'I want to die'])
  it('uses the person’s own words first', () => { expect(finish('Email D', w)).toContain('r Uwase the slides'); expect(finish('buy o', w)[0]).toBe('at milk'); expect(finish('Ask about the rob', w)).toContain('otics') })
  it('guesses the next word after a space, and works on the last line', () => { expect(finish('Call Dr ', w)).toContain('Uwase'); expect(finish('Something\nBuy o', w)).toEqual(['at milk']) })
  it('has a start on day one', () => expect(finish('Wash the d', learn([]))[0]).toBe('ishes'))
  it('stays quiet for one letter and around crisis wording', () => { expect(finish('e', w)).toEqual([]); expect(finish('I want to d', w).join()).not.toContain('ie'); expect(finish('I want to die ', w)).toEqual([]) })
  it('stays quick with a full planner', () => { const big = learn(Array.from({ length: 3000 }, (_, i) => `Task number ${i} about thing${i % 700}`)), t = performance.now(); for (let i = 0; i < 20; i++) finish('Task number 1', big); expect((performance.now() - t) / 20).toBeLessThan(30) })
})

describe('music links', () => {
  it.each([
    ['https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS?si=abc', 'https://open.spotify.com/embed/playlist/37i9dQZF1DX8Uebhn9wzrS'], ['open.spotify.com/intl-fr/track/11dFghVXANMlKmJXsNCbNl', 'https://open.spotify.com/embed/track/11dFghVXANMlKmJXsNCbNl'],
    ['https://music.apple.com/gb/album/some-name/1440841241?i=1440841242', 'https://embed.music.apple.com/gb/album/some-name/1440841241?i=1440841242'], ['https://youtu.be/jfKfPfyJRdk?si=x', 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk'],
    ['https://music.youtube.com/playlist?list=PLabc12345', 'https://www.youtube-nocookie.com/embed/videoseries?list=PLabc12345'], ['https://soundcloud.com/who/sets/calm', 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fwho%2Fsets%2Fcalm&visual=false'], ['https://www.deezer.com/en/playlist/908622995', 'https://widget.deezer.com/widget/auto/playlist/908622995'],
  ])('%s', (a, b) => expect(playerFor(a)?.src).toBe(b))
  it.each(['javascript:alert(1)', 'https://evil.com/open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS', 'https://open.spotify.com.evil.com/playlist/37i9dQZF1DX8Uebhn9wzrS', 'https://open.spotify.com/playlist/"><script>', 'https://youtube.com/', '', 'hello'])('refuses %s', (a) => expect(playerFor(a)).toBeNull())
  it('drops a strange link in a backup', async () => { await act.addMusic('https://youtu.be/jfKfPfyJRdk', ''); const f = JSON.parse(await exportAll()); f.prefs.music.push({ id: 'x', url: 'https://evil.com', name: 'x' }); await deleteAll(); await importAll(JSON.stringify(f)); expect((await load()).prefs.music.map((m) => m.name)).toEqual(['YouTube']) })
})

describe('recordings and linked accounts', () => {
  it('keeps sound out of backups, and undo brings a deleted recording back', async () => {
    const id = await act.saveVoice({ at: 1, seconds: 3, mime: 'audio/webm' }, new Uint8Array([1, 2, 3]).buffer); expect(await exportAll()).not.toContain('audio/webm')
    await act.removeVoice([id]); expect(await db.audio.count()).toBe(0); await getNotice()!.undo!(); expect(new Uint8Array((await db.audio.get(id))!.data)).toEqual(new Uint8Array([1, 2, 3]))
  })
  it('takes covers only from Spotify, big enough and no bigger', () => {
    expect(coverOf([{ url: 'https://i.scdn.co/a', width: 640 }, { url: 'https://i.scdn.co/b', width: 300 }, { url: 'https://i.scdn.co/c', width: 60 }])).toBe('https://i.scdn.co/b')
    expect(coverOf([{ url: 'https://image-cdn-ak.spotifycdn.com/x', width: null }])).toBe('https://image-cdn-ak.spotifycdn.com/x')
    for (const url of ['http://i.scdn.co/a', 'https://evilscdn.co/a', 'https://scdn.co.evil.com/a', 'nonsense']) expect(coverOf([{ url }])).toBeUndefined()
    expect(coverOf(null)).toBeUndefined()
  })
  it('the picture on Now follows the clock', () => expect([3, 7, 13, 18, 23].map((h) => lightAt(new Date(2026, 11, 31, h).getTime()))).toEqual(['night', 'morning', 'day', 'evening', 'night']))
  it('keeps keys out of backups, and forgets them with everything else', async () => { setDevice({ passcode: 'secret-passcode', spotify: { clientId: 'c', access: 'tok-a', refresh: 'tok-r', until: 1 } }); expect(await exportAll()).not.toMatch(/secret-passcode|tok-/); await deleteAll(); expect(device()).toEqual({}) })
})

describe('the paid routes', () => {
  const req = (path: string, h: Record<string, string> = {}, body?: BodyInit) => new Request(`http://x/api/ai${path}`, { method: body ? 'POST' : 'GET', headers: h, ...(body ? { body } : {}) }), pass = { 'x-bloom-passcode': 'long-enough-passcode' }
  it('stay shut without a passcode, a long enough one, or the right one', async () => {
    expect((await GET(req(''))).status).toBe(503); vi.stubEnv('BLOOM_PASSCODE', 'short'); expect((await GET(req('', { 'x-bloom-passcode': 'short' }))).status).toBe(503)
    vi.stubEnv('BLOOM_PASSCODE', 'long-enough-passcode'); vi.stubEnv('OPENAI_API_KEY', 'k')
    for (const r of [GET(req('')), voice(req('/voice', { 'content-type': 'audio/mp4' }, 'x')), typing(req('/typing', {}, '{"text":"Email my"}'))]) expect((await r).status).toBe(401)
    expect((await GET(req('', { ...pass, 'sec-fetch-site': 'cross-site' }))).status).toBe(403)
    expect(await (await GET(req('', pass))).json()).toEqual({ voice: true, typing: false })
  })
  it('send a recording on and return only its words', async () => {
    vi.stubEnv('BLOOM_PASSCODE', 'long-enough-passcode'); vi.stubEnv('OPENAI_API_KEY', 'k')
    const f = vi.fn(async (_u: string, i: RequestInit) => { const d = i.body as FormData; expect(d.get('model')).toBe('gpt-transcribe'); expect((d.get('file') as File).name).toBe('voice.m4a'); return Response.json({ text: ' Hello there. ', languages: ['en'] }) }); vi.stubGlobal('fetch', f)
    const go = (type: string, b: BodyInit = 'sound') => voice(req('/voice', { ...pass, 'content-type': type }, b))
    expect(await (await go('audio/mp4;codecs=x')).json()).toEqual({ text: 'Hello there.' }); expect((await go('text/html')).status).toBe(415); expect((await go('audio/mp4', new Uint8Array(4_400_000))).status).toBe(413); expect(f).toHaveBeenCalledTimes(1)
    vi.stubGlobal('fetch', async () => Response.json({ error: { message: 'secret detail k' } }, { status: 401 })); const bad = await go('audio/mp4'); expect(bad.status).toBe(502); expect(await bad.json()).toEqual({ error: 'key' })
  })
  it('use a guess only when it continues the typing', async () => {
    vi.stubEnv('BLOOM_PASSCODE', 'long-enough-passcode'); vi.stubEnv('ANTHROPIC_API_KEY', 'k')
    const reply = (text: string, stop_reason = 'end_turn') => vi.stubGlobal('fetch', async () => Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text }], stop_reason, usage: { input_tokens: 1, output_tokens: 1 } })), go = async () => (await typing(req('/typing', pass, JSON.stringify({ text: 'Email my supervisor ab' })))).json()
    reply('Email my supervisor about the draft'); expect(await go()).toEqual({ ending: 'out the draft' }); reply('Sure! Here is one'); expect(await go()).toEqual({ ending: '' }); reply('Email my supervisor about', 'refusal'); expect(await go()).toEqual({ ending: '' })
  })
})
