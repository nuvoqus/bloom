import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { begin, inDays, settings, shut, tab, undo } from './help.ts'

const clean = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([])
const add = async (page: Page, title: string, days = 0) => { await page.getByRole('button', { name: 'Add to the calendar' }).click(); await page.getByLabel('What is it?').fill(title); await page.getByLabel('Which day?').fill(inDays(days)); await page.getByLabel('From', { exact: true }).fill('23:10'); await page.getByLabel('To', { exact: true }).fill('23:40'); await page.getByRole('button', { name: 'Add it' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
const link = (page: Page) => page.evaluate(() => localStorage.getItem('bloom-device') ?? '')

test('Google: link it, see both sides, follow a deletion, unlink', async ({ page, baseURL }) => {
  const rows = new Map<string, Record<string, unknown>>([['lunch', { id: 'lunch', summary: 'Lunch with Sam', location: 'Cafe', htmlLink: 'https://www.google.com/calendar/event?eid=1', start: { dateTime: `${inDays(0)}T23:00:00` }, end: { dateTime: `${inDays(0)}T23:30:00` } }]]); let n = 0, sent = ''
  await page.route('**/api/calendar/token', async (r) => { if (r.request().method() === 'GET') return r.fulfill({ json: { apple: true, google: 'gid', outlook: null } }); sent = r.request().postData()!; return r.fulfill({ json: { access: 'secret-a', refresh: 'secret-r', seconds: 3600, scope: 'https://www.googleapis.com/auth/calendar.events' } }) })
  await page.route('https://accounts.google.com/**', (r) => { const q = new URL(r.request().url()).searchParams; expect(q.get('access_type')).toBe('offline'); expect(q.get('redirect_uri')).toBe(`${baseURL}/`); return r.fulfill({ status: 302, headers: { location: `${baseURL}/?code=c1&state=${q.get('state')}` } }) })
  await page.route('https://www.googleapis.com/calendar/v3/**', async (r) => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, u = new URL(r.request().url()), m = r.request().method(), id = u.pathname.split('/events/')[1]
    if (m === 'OPTIONS') return r.fulfill({ headers: h })
    if (u.pathname.endsWith('/calendarList')) return r.fulfill({ headers: h, json: { items: [{ id: 'me', primary: true }] } })
    if (m === 'POST' || m === 'PATCH') { const k = id ?? `n${++n}`, g = { ...rows.get(k), ...r.request().postDataJSON(), id: k, etag: `e${++n}`, updated: new Date().toISOString() }; rows.set(k, g); return r.fulfill({ headers: h, json: g }) }
    if (m === 'DELETE') { rows.delete(id!); return r.fulfill({ status: 204, headers: h }) }
    if (id) return rows.has(id) ? r.fulfill({ headers: h, json: rows.get(id) }) : r.fulfill({ status: 404, headers: h, json: {} })
    return r.fulfill({ headers: h, json: { items: [...rows.values()] } })
  })
  await begin(page); await tab(page, 'Plan'); await add(page, 'Dentist')
  await settings(page, 'calendar'); await expect(page.getByText('Not set up on this copy of Bloom yet')).toHaveCount(1); await clean(page); await page.getByRole('button', { name: /^Google Calendar/ }).click()
  await expect(page.getByText(/^In step since/)).toBeVisible(); expect(new URL(page.url()).search).toBe(''); expect(sent).toContain('verifier'); await clean(page); expect([...rows.values()].map((g) => g.summary)).toEqual(['Lunch with Sam', 'Dentist'])
  await tab(page, 'Plan'); await page.getByRole('button', { name: /^Lunch with Sam/ }).click(); await expect(page.getByText('Change it there and it changes here.')).toBeVisible(); await expect(page.getByRole('link', { name: 'Open in Google Calendar' })).toBeVisible(); await clean(page); await shut(page)
  await tab(page, 'Today'); await expect(page.getByRole('main').getByText('Lunch with Sam').first()).toBeVisible()
  // Removed there, so it goes here, and Undo keeps it in both.
  rows.delete([...rows].find(([, g]) => g.summary === 'Dentist')![0]); await settings(page, 'calendar'); await page.getByRole('button', { name: 'Sync now' }).click(); await expect(page.getByText(/was deleted in your other calendar/)).toBeVisible(); await undo(page); await expect.poll(() => [...rows.values()].some((g) => g.summary === 'Dentist'), { timeout: 15_000 }).toBe(true)
  // Removed here, so it goes there.
  await tab(page, 'Plan'); await page.getByRole('button', { name: /^Dentist/ }).click(); await expect(page.getByText('Also kept in Google Calendar.')).toBeVisible(); await page.getByRole('button', { name: 'Remove' }).click(); await expect.poll(() => rows.size, { timeout: 15_000 }).toBe(1)
  await settings(page, 'calendar'); await page.getByRole('switch', { name: /Show my other events/ }).click(); await tab(page, 'Plan'); await expect(page.getByText('Lunch with Sam')).toHaveCount(0)
  await settings(page, 'calendar'); await page.getByRole('button', { name: 'Unlink' }).click(); await expect(page.getByRole('heading', { name: 'Which calendar do you use?' })).toBeVisible(); expect(await link(page)).not.toContain('secret'); expect(rows.size).toBe(1)
})

test('Apple: a wrong password is explained, the right one links, and events go both ways', async ({ page }) => {
  const files = new Map<string, { text: string; tag: string }>(), day = inDays(0).replace(/-/g, ''); let n = 0
  files.set('/1/calendars/home/a.ics', { tag: 'a', text: `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:${day}T230000\r\nDTEND:${day}T233000\r\nSUMMARY:Choir & tea\r\nEND:VEVENT\r\nEND:VCALENDAR` })
  const home = 'https://p1-caldav.icloud.com', esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), wrap = (s: string) => `<?xml version="1.0"?><multistatus xmlns="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${s}</multistatus>`
  await page.route('**/api/calendar/apple', async (r) => {
    const b = r.request().postDataJSON() as { password: string; method: string; url: string; body: string }, p = new URL(b.url).pathname, say = (status: number, text = '', etag: string | null = null) => r.fulfill({ json: { status, etag, url: b.url, text } })
    if (b.password !== 'abcd-efgh-ijkl-mnop') return say(401)
    if (b.method === 'PUT') { const tag = `t${++n}`; files.set(p, { text: b.body, tag }); return say(201, '', tag) }
    if (b.method === 'DELETE') { files.delete(p); return say(204) }
    if (b.method === 'GET') { const f = files.get(p); return f ? say(200, f.text, f.tag) : say(404) }
    if (b.method === 'REPORT') return say(207, wrap([...files].map(([k, f]) => `<response><href>${k}</href><propstat><prop><getetag>${f.tag}</getetag><c:calendar-data>${esc(f.text)}</c:calendar-data></prop></propstat></response>`).join('')))
    if (b.body.includes('current-user-principal')) return say(207, wrap('<response><href>/</href><propstat><prop><current-user-principal><href>/1/principal/</href></current-user-principal></prop></propstat></response>'))
    if (b.body.includes('calendar-home-set')) return say(207, wrap(`<response><href>/1/principal/</href><propstat><prop><c:calendar-home-set><href>${home}/1/calendars/</href></c:calendar-home-set></prop></propstat></response>`))
    return say(207, wrap('<response><href>/1/calendars/</href><propstat><prop><resourcetype><collection/></resourcetype></prop></propstat></response><response><href>/1/calendars/home/</href><propstat><prop><resourcetype><collection/><c:calendar/></resourcetype><displayname>Home</displayname><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></prop></propstat></response>'))
  })
  await begin(page); await tab(page, 'Plan'); await add(page, 'Dentist'); await settings(page, 'calendar'); await page.getByRole('button', { name: /^Apple Calendar/ }).click(); await clean(page)
  await page.getByLabel('Apple account email').fill('me@example.com'); await page.getByLabel('Password made for Bloom').fill('aaaa-aaaa-aaaa-aaaa'); await page.getByRole('button', { name: 'Link it' }).click(); await expect(page.getByText(/did not accept/)).toBeVisible()
  await page.getByLabel('Password made for Bloom').fill('abcd-efgh-ijkl-mnop'); await page.getByRole('button', { name: 'Link it' }).click(); await expect(page.getByText(/^In step since/)).toBeVisible()
  const mine = () => [...files.values()].find((f) => f.text.includes('SUMMARY:Dentist')); expect(mine()?.text).toContain(`DTSTART:${day}T231000`)
  await tab(page, 'Plan'); await expect(page.getByRole('button', { name: /^Choir & tea/ })).toBeVisible()
  const f = mine()!; f.text = f.text.replace('SUMMARY:Dentist', 'SUMMARY:Dentist moved').replace(/LAST-MODIFIED:\S+/, 'LAST-MODIFIED:20990101T000000Z'); f.tag = 'new'
  await settings(page, 'calendar'); await page.getByRole('button', { name: 'Sync now' }).click(); await tab(page, 'Plan'); await expect(page.getByRole('button', { name: /^Dentist moved/ })).toBeVisible()
  // Without internet, what was seen last time is still there.
  await page.route('**/api/calendar/apple', (r) => r.abort()); await page.reload(); await expect(page.getByRole('button', { name: /^Choir & tea/ })).toBeVisible()
})
