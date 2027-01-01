import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { begin as start, inbox, settings, shut, tab } from './help.ts'

const begin = async (page: Page, to = 'Inbox') => { await start(page); if (to === 'Inbox') await inbox(page); else await tab(page, to) }
const add = async (page: Page, text: string) => { await page.getByLabel('Add to your Inbox').fill(text); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByLabel('Add to your Inbox')).toHaveValue('') }
/** Voice notes are out of sight on purpose, so the tests switch them on underneath. */
const voiceOn = async (page: Page) => { await page.evaluate(() => new Promise<void>((yes) => { const o = indexedDB.open('bloom'); o.onsuccess = () => { const t = o.result.transaction('modules', 'readwrite'); t.objectStore('modules').put({ id: 'voice', size: 'simple', changedAt: Date.now() }); t.oncomplete = () => { o.result.close(); yes() } } })); await page.reload() }
const clean = async (page: Page) => { await page.waitForTimeout(300); const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).exclude('iframe').analyze(); expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
const device = (page: Page, d: object) => page.addInitScript((x) => { if (!localStorage.getItem('bloom-device')) localStorage.setItem('bloom-device', x) }, JSON.stringify(d))
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e }) })

test('any timer length, before and during, and it stays after a reload', async ({ page }) => {
  await page.clock.install(); await begin(page); await add(page, 'Essay slides'); await page.getByRole('button', { name: /Essay slides/ }).click(); await shut(page); await tab(page, 'Now'); await page.getByRole('button', { name: 'Pick one thing' }).click(); await page.getByRole('dialog').getByRole('button', { name: /Essay slides/ }).click(); await page.getByRole('button', { name: 'Stop here' }).click(); await page.getByRole('button', { name: 'Back to Today' }).click(); await tab(page, 'Now')
  await page.getByRole('button', { name: 'Other', exact: true }).click(); const box = page.getByLabel('Minutes', { exact: true }); await expect(box).toBeFocused(); await box.fill('0'); await expect(page.getByRole('button', { name: 'Set the time' })).toBeDisabled(); await box.fill('37'); await page.getByRole('button', { name: 'One more' }).click(); await clean(page); await box.press('Enter')
  await expect(page.getByRole('timer')).toHaveText('38:00'); await page.reload(); await page.getByRole('button', { name: 'Start 38 minutes' }).click(); await page.clock.runFor(61_000)
  await page.getByRole('button', { name: 'Change the time' }).click(); await page.getByLabel('Minutes left').fill('12'); await page.getByRole('button', { name: 'Set the time' }).click(); await expect(page.getByRole('timer')).toHaveText(/1[12]:\d\d/)
  await page.getByRole('button', { name: 'Pause' }).click(); await page.getByRole('button', { name: 'Change the time' }).click(); await page.getByLabel('Minutes left').fill('90'); await page.getByRole('button', { name: 'Set the time' }).click(); await expect(page.getByRole('timer')).toHaveText('1:30:00')
})

test('finishes words from what was saved, by tap and by key', async ({ page }) => {
  await begin(page); await add(page, 'Email Dr Uwase about robotics'); const box = page.getByLabel('Add to your Inbox')
  await box.pressSequentially('email d'); await page.getByRole('group', { name: 'Finish your words' }).getByRole('button').first().click(); await expect(box).toHaveValue('email dr Uwase about robotics'); await expect(box).toBeFocused()
  await box.fill(''); await box.pressSequentially('Wash the d'); await expect(page.getByRole('group', { name: 'Finish your words' })).toBeVisible(); await clean(page); await box.press('ArrowRight'); await expect(box).toHaveValue('Wash the dishes')
  await box.fill(''); await box.pressSequentially('Water t'); await box.press('Escape'); await expect(page.getByRole('group', { name: 'Finish your words' })).toHaveCount(0); await expect(box).toHaveValue('Water t')
})

test('smarter typing help sends nothing until it is turned on', async ({ page }) => {
  const sent: string[] = []; await page.route('**/api/ai/typing', async (r) => { sent.push(r.request().postDataJSON().text); await r.fulfill({ json: { ending: 'nd post it to Kigali' } }) }); await page.route('**/api/ai', (r) => r.fulfill(r.request().headers()['x-bloom-passcode'] === 'long-enough-passcode' ? { json: { voice: true, typing: true } } : { status: 401, json: { error: 'passcode' } }))
  await begin(page); const box = page.getByLabel('Add to your Inbox'); await box.pressSequentially('Wrap the present a'); await page.waitForTimeout(900); expect(sent).toEqual([]); await box.fill('')
  await expect(page.getByRole('button', { name: 'Speak instead' })).toHaveCount(0); await voiceOn(page); await settings(page, 'help'); await page.getByText('Use my own paid keys').click(); await page.getByLabel('Your Bloom passcode').fill('wrong-passcode-1'); await page.getByRole('button', { name: 'Connect' }).click(); await expect(page.getByText('That passcode did not match.')).toBeVisible()
  await page.getByLabel('Your Bloom passcode').fill('long-enough-passcode'); await page.getByRole('button', { name: 'Connect' }).click(); await page.getByRole('group', { name: 'Smarter typing help' }).getByRole('button', { name: 'On' }).click(); await clean(page); await inbox(page)
  await box.pressSequentially('I want to kill myself a'); await page.waitForTimeout(900); expect(sent).toEqual([]); await box.fill('')
  await box.pressSequentially('Wrap the present a'); await page.getByRole('button', { name: 'and post it to Kigali' }).click(); await expect(box).toHaveValue('Wrap the present and post it to Kigali'); expect(sent[0]).toBe('Wrap the present a')
})

test('a voice note becomes text, and a failure never loses it', async ({ page }) => {
  let ok = false, size = 0; await page.route('**/api/ai/voice', async (r) => { size = r.request().postDataBuffer()?.length ?? 0; await r.fulfill(ok ? { json: { text: 'Buy a cake for Amina on Friday.' } } : { status: 502, json: { error: 'service' } }) })
  await device(page, { passcode: 'long-enough-passcode', can: { voice: true, typing: false } }); await begin(page); await voiceOn(page)
  await page.getByRole('button', { name: 'Speak instead' }).click(); await expect(page.getByText('Every recording is saved on this device first.')).toBeVisible(); await clean(page); await page.getByRole('button', { name: /Most accurate/ }).click()
  await expect(page.getByRole('heading', { name: 'I’m listening' })).toBeVisible(); await clean(page); await page.waitForTimeout(1500); await page.getByRole('button', { name: 'I’m finished' }).click(); await expect(page.getByText(/The recording is safe in My Life/)).toBeVisible(); expect(size).toBeGreaterThan(1000)
  ok = true; await tab(page, 'My Life'); await page.reload(); await page.getByRole('button', { name: /^Turn .* into text$/ }).click(); await expect(page.getByLabel('What you said')).toHaveValue('Buy a cake for Amina on Friday.'); await page.getByRole('button', { name: /^Play/ }).click(); await expect(page.locator('audio')).toBeVisible(); await clean(page); await inbox(page)
  await page.getByRole('button', { name: 'Speak instead' }).first().click(); await page.waitForTimeout(1200); await page.getByRole('button', { name: 'I’m finished' }).click(); await expect(page.getByLabel('Add to your Inbox')).toHaveValue('Buy a cake for Amina on Friday.')
  await page.getByRole('button', { name: 'Save', exact: true }).first().click(); await expect(page.getByRole('button', { name: /Buy a cake for Amina/ })).toBeVisible()
})

test('leaving the screen mid-sentence keeps the recording', async ({ page }) => {
  await device(page, { voiceWay: 'keep' }); await begin(page); await voiceOn(page); await page.getByRole('button', { name: 'Speak instead' }).click(); await page.waitForTimeout(1200); await page.evaluate(() => { location.hash = '#today' }); await expect(page.getByText('Your recording is in My Life, under Voice notes.')).toBeVisible(); await tab(page, 'My Life'); await expect(page.getByRole('heading', { name: 'Voice notes' })).toBeVisible()
})

test('a playlist link plays, and keeps its place when the tab changes', async ({ page }) => {
  let loads = 0; await page.route('https://open.spotify.com/**', (r) => { loads++; return r.fulfill({ contentType: 'text/html', body: '<p>player</p>' }) })
  await begin(page, 'Now'); await page.getByRole('button', { name: 'Add a playlist link' }).click(); await page.getByLabel('Link', { exact: true }).fill('https://evil.com/x'); await page.getByRole('button', { name: 'Save' }).click(); await expect(page.getByText(/That link isn’t one I know/)).toBeVisible()
  await page.getByLabel('Link', { exact: true }).fill('https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS?si=1'); await page.getByLabel('Name it').fill('Focus'); await page.getByRole('button', { name: 'Save' }).click(); expect(loads).toBe(0)
  await page.getByRole('button', { name: 'Focus', exact: true }).click(); await expect(page.frameLocator('iframe').getByText('player')).toBeVisible(); await clean(page)
  await tab(page, 'My Life'); await tab(page, 'Today'); await expect(page.locator('iframe')).toBeVisible(); expect(loads).toBe(1); await page.getByRole('button', { name: 'Close player' }).click(); await expect(page.locator('iframe')).toHaveCount(0)
})

test('Spotify: link once, choose a playlist and a speaker, renew by itself, unlink', async ({ page, baseURL }) => {
  const calls: string[] = []; let verifier = '', renewed = 0, on = false
  await page.route('https://accounts.spotify.com/**', async (r) => {
    const u = new URL(r.request().url())
    if (u.pathname === '/authorize') { const q = u.searchParams; expect(q.get('code_challenge_method')).toBe('S256'); verifier = q.get('code_challenge')!; return r.fulfill({ status: 302, headers: { location: `${q.get('redirect_uri')}?code=abc&state=${q.get('state')}` } }) }
    const b = new URLSearchParams(r.request().postData() ?? ''); if (b.get('grant_type') === 'refresh_token') { renewed++; expect(b.get('refresh_token')).toBe('r1') } else { const h = await page.evaluate(async (v) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), b.get('code_verifier')!); expect(h).toBe(verifier) }
    return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { access_token: renewed ? 'a2' : 'a1', refresh_token: 'r1', expires_in: 3600 } })
  })
  await page.route('https://api.spotify.com/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h })
    if (renewed === 0 && calls.length > 6 && q.headers().authorization === 'Bearer a1') return r.fulfill({ status: 401, headers: h, json: {} })
    calls.push(`${q.method()} ${u.pathname}${u.search} ${q.postData() ?? ''}`.trim())
    if (u.pathname.endsWith('/devices')) return r.fulfill({ headers: h, json: { devices: [{ id: 'd1', name: 'Kitchen', type: 'TV', is_active: true, is_restricted: false }, { id: 'd2', name: 'My phone', type: 'Smartphone', is_active: false, is_restricted: false }] } })
    if (u.pathname.endsWith('/playlists')) return r.fulfill({ headers: h, json: { items: [{ uri: 'spotify:playlist:one', name: 'Calm' }, null, { uri: 'spotify:playlist:two', name: 'Focus' }] } })
    if (u.pathname.endsWith('/play')) { on = true; return r.fulfill({ status: 204, headers: h }) } if (u.pathname.endsWith('/pause')) { on = false; return r.fulfill({ status: 204, headers: h }) }
    return r.fulfill(on ? { headers: h, json: { is_playing: true, item: { name: 'Rain', artists: [{ name: 'Nobody' }] }, device: { name: 'Kitchen' } } } : { status: 204, headers: h })
  })
  await page.goto(baseURL!.replace('localhost', '127.0.0.1')); await page.getByRole('button', { name: 'Not sure yet' }).click(); await page.getByRole('button', { name: 'Skip' }).click(); await tab(page, 'Now'); await page.getByRole('button', { name: 'Link Spotify' }).click(); await expect(page.getByText('http://127.0.0.1:3111/', { exact: true })).toBeVisible(); await clean(page)
  await page.getByLabel('Client ID').fill('0123456789abcdef0123456789abcdef'); await page.getByRole('button', { name: 'Continue to Spotify' }).click(); await expect(page.getByText('Spotify is linked')).toBeVisible(); expect(page.url()).toBe('http://127.0.0.1:3111/#now')
  await expect(page.getByLabel('Play it on')).toHaveValue('d2'); await page.getByLabel('Play it on').selectOption({ label: 'Kitchen' }); await page.getByRole('button', { name: 'Play Focus' }).click(); await expect(page.getByText('Rain')).toBeVisible(); expect(calls).toContain('PUT /v1/me/player/play?device_id=d1 {"context_uri":"spotify:playlist:two"}'); await clean(page)
  await page.getByRole('button', { name: 'Pause music' }).click(); await expect.poll(() => renewed).toBe(1); await expect(page.getByRole('button', { name: 'Pause music' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Unlink Spotify' }).click(); await expect(page.getByRole('button', { name: 'Link Spotify' })).toBeVisible(); expect(await page.evaluate(() => localStorage.getItem('bloom-device'))).not.toMatch(/a1|a2|r1/)
})

/** Stands in for Spotify's own player script and service. `fail` breaks one thing. */
async function fakeSpotify(page: Page, o: { scopes?: string; tap?: boolean; lists?: () => number } = {}) {
  const calls: string[] = [], h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  await page.addInitScript((scopes) => { if (!localStorage.getItem('bloom-device')) localStorage.setItem('bloom-device', JSON.stringify({ spotify: { clientId: '0123456789abcdef0123456789abcdef', access: 'a1', refresh: 'r1', until: Date.now() + 9e6, ...(scopes ? { scopes } : {}) } })) }, o.scopes)
  await page.route('https://i.scdn.co/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 3"><path fill="#7a6bb5" d="M0 0h3v3H0z"/><circle fill="#f3cd79" cx="1.5" cy="1.5" r=".8"/></svg>' }))
  await page.route('https://sdk.scdn.co/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    window.Spotify = { Player: class { constructor(o) { this.o = o; this.l = {}; this.on = false; window.fake = this; this.log = [] }
      addListener(n, f) { this.l[n] = f } emit(n, x) { this.l[n] && this.l[n](x) }
      state(on) { this.on = on; this.emit('player_state_changed', { paused: !on, track_window: { current_track: { name: 'Rain', artists: [{ name: 'Nobody' }] } } }) }
      async connect() { this.o.getOAuthToken((t) => { this.token = t; setTimeout(() => this.emit('ready', { device_id: 'here1' }), 50) }); return true }
      disconnect() { this.log.push('disconnect') } async activateElement() { this.log.push('activate') } async pause() { this.state(false) } async resume() { this.state(true) } async nextTrack() { this.log.push('next') } async previousTrack() {} } }
    window.onSpotifyWebPlaybackSDKReady()` }))
  await page.route('https://api.spotify.com/**', async (r) => {
    const q = r.request(), u = new URL(q.url()); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h })
    calls.push(`${q.method()} ${u.pathname}${u.search} ${q.postData() ?? ''}`.trim())
    if (u.pathname.endsWith('/devices')) return r.fulfill({ headers: h, json: { devices: [{ id: 'd1', name: 'Living room', type: 'TV', is_active: true, is_restricted: false }] } })
    if (u.pathname.endsWith('/playlists')) { const status = o.lists?.() ?? 200; return r.fulfill({ status, headers: h, json: status === 200 ? { items: [{ uri: 'spotify:playlist:one', name: 'Calm', images: [{ url: 'https://i.scdn.co/image/calm', width: 300 }] }, { uri: 'spotify:playlist:long', name: 'Songs for a long slow afternoon by the sea', images: [{ url: 'https://evil.example/x.png' }] }, { uri: 'spotify:playlist:three', name: 'Focus', images: null }, { uri: 'spotify:playlist:four', name: 'Dance' }] } : {} }) }
    if (u.pathname.endsWith('/play')) { await page.evaluate((tap) => { const f = (window as unknown as { fake: { emit(n: string): void; state(on: boolean): void } }).fake; if (tap) { f.state(false); f.emit('autoplay_failed') } else f.state(true) }, !!o.tap); return r.fulfill({ status: 204, headers: h }) }
    return r.fulfill({ status: 204, headers: h })
  })
  return calls
}
test('Spotify plays inside Bloom, not on the television', async ({ page }) => {
  const calls = await fakeSpotify(page, { scopes: 'streaming playlist-read-private' })
  await begin(page, 'Now'); await expect(page.getByLabel('Play it on')).toHaveValue('here'); await page.getByRole('button', { name: 'Play Calm' }).click()
  await expect(page.getByText('Nobody on Bloom')).toBeVisible(); expect(calls).toContain('PUT /v1/me/player/play?device_id=here1 {"context_uri":"spotify:playlist:one"}'); expect(calls.join()).not.toContain('d1'); await clean(page)
  await tab(page, 'My Life'); await tab(page, 'Now'); await page.getByRole('button', { name: 'Pause music' }).click(); await page.getByRole('button', { name: 'Play music' }).click(); await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.getByRole('button', { name: 'Pause music' })).toBeEnabled()
  expect(await page.evaluate(() => (window as unknown as { fake: { log: string[] } }).fake.log)).toEqual(['activate', 'activate', 'next'])
  await page.getByText('Music options').click(); await page.getByRole('button', { name: 'Unlink Spotify' }).click(); expect(await page.evaluate(() => (window as unknown as { fake: { log: string[] } }).fake.log)).toContain('disconnect')
})
test('Spotify: a phone that wants another tap says so, and offers other ways', async ({ page }) => {
  await fakeSpotify(page, { scopes: 'streaming', tap: true }); await begin(page, 'Now'); await page.getByRole('button', { name: 'Play Calm' }).click()
  await expect(page.getByText(/waiting for one more tap/)).toBeVisible(); await expect(page.getByRole('button', { name: 'Use Spotify’s small player' })).toBeVisible(); await clean(page); await page.getByRole('button', { name: 'Play music' }).click(); await expect(page.getByRole('button', { name: 'Pause music' })).toBeVisible(); await expect(page.getByText(/one more tap/)).toHaveCount(0)
})
test('an older Spotify link never picks the television, asks for one more yes, and recovers from a bad moment', async ({ page }) => {
  let bad = true; const calls = await fakeSpotify(page, { lists: () => (bad ? 502 : 200) })
  await begin(page, 'Now'); await expect(page.getByText(/problem on its side/)).toBeVisible(); await expect(page.getByLabel('Play it on')).toHaveValue(''); await expect(page.getByRole('button', { name: 'Let Spotify play here' })).toBeVisible(); await clean(page)
  bad = false; await page.getByRole('button', { name: 'Look again' }).click(); await expect(page.getByRole('button', { name: 'Play Calm' })).toBeVisible(); await expect(page.getByText(/problem on its side/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Play Calm' }).click(); await expect(page.getByText('Choose where to play it first.')).toBeVisible(); expect(calls.join()).not.toContain('PUT')
})

test('Now with nothing picked: one idea at a time, a swipe for another, and it starts', async ({ page }) => {
  const shot = async (n: string) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }) } }
  await page.setViewportSize({ width: 393, height: 793 }); await page.emulateMedia({ reducedMotion: 'reduce' }); await fakeSpotify(page, { scopes: 'streaming playlist-read-private' }); await begin(page, 'Now')
  await expect(page.getByRole('heading', { name: 'The desk is clear' })).toBeVisible(); await clean(page); await shot('now-clear')
  await inbox(page); for (const w of ['Water the plants', 'Clean the house']) await add(page, w); await tab(page, 'Now')
  const idea = page.getByTestId('idea'), title = () => idea.getByRole('heading').textContent(), first = await title(); await expect(page.locator('main img')).toHaveCount(1); await clean(page); await shot('now-idea')
  await page.getByRole('button', { name: 'Another one' }).click(); await expect(idea.getByRole('heading')).not.toHaveText(first!)
  const b = (await idea.boundingBox())!; await page.mouse.move(b.x + 200, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 60, b.y + 40, { steps: 5 }); await page.mouse.up(); await expect(idea.getByRole('heading')).toHaveText(first!)
  await page.getByRole('button', { name: 'Play Calm' }).click(); await expect(page.getByText('Nobody on Bloom')).toBeVisible(); await clean(page); await page.getByRole('button', { name: 'Pause music' }).scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 260)); await shot('now-music')
  await page.setViewportSize({ width: 320, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); await shot('now-narrow'); await page.setViewportSize({ width: 393, height: 793 })
  await page.evaluate(() => scrollTo(0, 0)); for (const [mode, theme] of [['dark', 'lilac'], ['light', 'quiet']]) { await page.evaluate(([m, t]) => { document.documentElement.dataset.mode = m; document.documentElement.dataset.theme = t }, [mode, theme]); await clean(page); await shot(`now-${theme}`) }
  await page.getByRole('button', { name: /^Start \d+ minutes/ }).click(); await expect(page.getByRole('timer')).toBeVisible(); await expect(page.getByRole('main').getByText(first!)).toBeVisible()
})
