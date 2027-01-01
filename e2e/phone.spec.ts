// The owner's real iPhone showed buttons under the tab bar. These checks use iPhone sizes, with the home indicator and larger words.
import { expect, test, type Page } from '@playwright/test'
const sizes = [{ name: 'iPhone 15', width: 393, height: 793, bottom: 34 }, { name: 'iPhone in Safari', width: 393, height: 659, bottom: 0 }, { name: 'iPhone SE', width: 375, height: 647, bottom: 0 }]
const shots = process.env.SHOTS

async function phone(page: Page, s: (typeof sizes)[number], large: boolean) {
  await page.setViewportSize(s); const c = await page.context().newCDPSession(page)
  await c.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, bottom: s.bottom, bottomMax: s.bottom } } as never)
  await page.goto('/'); await page.getByRole('button', { name: 'Not sure yet' }).click(); await expect(page.getByRole('heading', { name: 'How’s your inner weather?' })).toBeVisible()
  for (const w of ['Clean the house', 'Reply to the long email from the housing office about the deposit', 'Buy string']) { await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill(w); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
  if (large) { await page.goto('/#settings/look'); await page.getByRole('button', { name: 'Larger' }).click(); await expect(page.locator('html')).toHaveAttribute('data-size', 'large'); await page.goto('/#today') }
}
/** Every control that something else covers, or that overlaps another, once it is scrolled into the open. */
const covered = (page: Page, root: string) => page.evaluate((root) => {
  const bad: string[] = [], box = document.querySelector(root)!, all = [...box.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary')].filter((e) => e.checkVisibility() && e.getClientRects().length && !e.classList.contains('sr-only'))
  const say = (e: Element) => (e.getAttribute('aria-label') || e.textContent || e.tagName).slice(0, 40)
  const nav = document.querySelector('nav[aria-label="Main"]')!, bar = nav.checkVisibility() ? nav.getBoundingClientRect() : { top: innerHeight }
  // What a sheet has scrolled out of sight is not on top of anything.
  const seen = (e: Element) => { const r = e.getBoundingClientRect(), s = e.closest('.overflow-y-auto')?.getBoundingClientRect(); return s ? { left: r.left, right: r.right, top: Math.max(r.top, s.top), bottom: Math.min(r.bottom, s.bottom) } : r }
  for (const e of all) {
    e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect()
    for (const [x, y] of [[r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 5], [r.left + r.width / 2, r.bottom - 5]] as const) { const hit = document.elementFromPoint(x, y); if (hit && !e.contains(hit) && !hit.contains(e) && !e.closest('label')?.contains(hit)) { bad.push(`${say(e)} is under ${say(hit)}`); break } }
    if (r.right > innerWidth + 1 || r.left < -1) bad.push(`${say(e)} runs off the side`)
    if (root === 'main' && r.bottom > bar.top) bad.push(`${say(e)} can only be seen behind the tab bar`)
    for (const o of all) { if (o === e || o.contains(e) || e.contains(o)) continue; const q = seen(o); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2) bad.push(`${say(e)} overlaps ${say(o)}`) }
  }
  window.scrollTo(0, 0); return bad
}, root)

for (const s of sizes) for (const large of [false, true]) test(`nothing covers a button: ${s.name}${large ? ', larger words' : ''}`, async ({ page }) => {
  test.setTimeout(60_000); page.setDefaultTimeout(8000); await phone(page, s, large)
  const shot = async (n: string) => { if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: `${shots}/${s.name.replace(/ /g, '')}${large ? '-large' : ''}-${n}.png` }) } }
  const look = async (n: string, root = 'main') => { await page.waitForTimeout(150); await shot(n); expect.soft((await covered(page, root)).join('; '), n).toBe('') }
  const tab = (n: string) => page.getByRole('navigation').getByRole('link', { name: n }).click()
  const bar = await page.getByRole('navigation', { name: 'Main' }).evaluate((e) => ({ gap: innerHeight - e.getBoundingClientRect().bottom, left: e.getBoundingClientRect().left, right: innerWidth - e.getBoundingClientRect().right }))
  expect(bar).toEqual({ gap: 0, left: 0, right: 0 })
  await look('first'); await page.getByRole('button', { name: 'Add body and attention' }).click(); await look('checkin', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Capture' }).click(); await look('capture', 'dialog[open]'); await page.getByRole('button', { name: 'I already did this' }).click(); await page.getByRole('button', { name: 'Another day' }).click(); await look('capture-done', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).click()
  const fits = async (name: RegExp) => { await page.evaluate(() => scrollTo(0, 0)); const b = await page.getByRole('main').getByRole('button', { name }).evaluate((e) => e.getBoundingClientRect().bottom), top = await page.getByRole('navigation', { name: 'Main', includeHidden: true }).evaluate((e) => (e.checkVisibility() ? e.getBoundingClientRect().top : innerHeight)); if (!large) expect.soft(b, `${name} fits without scrolling`).toBeLessThanOrEqual(top) }
  await tab('Now'); await fits(/^Start 15 minutes/); await look('now-empty'); await page.getByRole('button', { name: 'Pick one thing' }).click(); await look('pick', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).click(); await tab('Today')
  await page.getByRole('button', { name: 'Cloudy' }).click(); await expect(page.getByText('room for 2')).toBeVisible(); await page.getByRole('button', { name: 'Begin Clean the house' }).click()
  await fits(/^I did it$/); await look('step'); await page.getByRole('button', { name: 'I did it' }).click(); await expect(page.getByRole('heading', { name: 'You began. That counts.' })).toBeVisible(); await look('began')
  await page.goto('/#today'); await fits(/^Carry on$/); await page.getByRole('button', { name: 'Add to today' }).click(); await page.getByRole('dialog').getByRole('button', { name: /Reply to the long/ }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await look('today')
  await tab('Now'); await fits(/^Start 15 minutes/); await look('now'); await page.getByRole('button', { name: 'Other', exact: true }).click(); await look('now-time'); await page.getByRole('button', { name: 'Never mind' }).click()
  await page.getByRole('button', { name: 'Start 15 minutes' }).click(); await fits(/^Done$/); await look('now-live'); for (const n of ['Plan', 'My Life']) { await tab(n); await look(`strip-${n}`) } await tab('Now')
  await page.getByRole('button', { name: 'Break' }).click(); await look('rest-ask'); await page.getByRole('button', { name: '10 min', exact: true }).click(); await look('rest'); await page.getByRole('button', { name: 'Back to it' }).click(); await page.getByRole('button', { name: 'Stop here' }).click(); await page.getByRole('button', { name: /^Part of it/ }).click(); await look('finish-part'); await page.getByRole('button', { name: 'All of it' }).click(); await look('finish')
  await page.getByRole('button', { name: 'Back to Today' }).click(); await page.getByTestId('next-card').getByRole('button').first().click(); await page.getByLabel('Tiny steps').fill('Open the letter\nWrite down the date\nAsk about the deposit'); await look('task', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).click(); await page.getByRole('button', { name: 'Begin with the tiny step' }).click(); await page.getByRole('button', { name: 'I did it' }).click(); await look('began-list'); await page.getByRole('button', { name: 'Work on it with a timer' }).click(); await fits(/^Done$/); await look('now-list')
  for (const t of ['Today', 'Plan', 'My Life']) { await tab(t); await look(`${t.toLowerCase().replace(' ', '')}-tab`) }
  await page.getByRole('link', { name: /^Inbox/ }).click(); await look('inbox'); await page.goto('/#settings'); await look('settings')
  await page.goto('/#life/habits'); await page.getByLabel('What would you like to do more often?').fill('Drink water'); await look('habit-plant'); await page.getByRole('button', { name: 'Plant it' }).click(); await page.getByRole('button', { name: 'Morning routine' }).click(); await look('habit-routine'); await page.getByRole('button', { name: 'Add 4 habits' }).click(); await page.getByRole('button', { name: 'Add a glass: Drink water' }).click(); await look('habits'); await page.getByRole('button', { name: 'Drink water', exact: true }).click(); await page.getByRole('button', { name: 'Change the picture' }).click(); await look('habit-sheet', 'dialog[open]'); await page.getByRole('button', { name: 'Close', exact: true }).click(); await tab('Today'); await look('today-habits')
  await page.goto('/#life/year'); await page.getByRole('button', { name: 'Plant a goal: A skill' }).click(); await page.getByLabel('What would you like this year?').fill('Learn to make bread that my neighbours ask for'); await page.getByLabel('One tiny first step').fill('Buy flour'); await look('plant', 'dialog[open]'); await page.getByRole('button', { name: 'Plant it' }).click(); await page.getByRole('button', { name: 'Book 30 minutes a week' }).click(); await look('goal', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).click(); await page.getByRole('button', { name: 'Fill it with ideas' }).click(); await page.locator('.flip').first().click(); await page.getByRole('button', { name: 'Add to my board' }).click(); await look('year')
  await tab('Plan'); await page.getByRole('button', { name: /Give my day a shape/ }).click(); await look('shape-start', 'dialog[open]'); await page.getByRole('button', { name: 'Start from this' }).click(); await look('shape-edit', 'dialog[open]'); await page.getByRole('button', { name: 'Close', exact: true }).click()
  for (const g of ['look', 'today', 'timer', 'calendar', 'data']) { await page.goto(`/#settings/${g}`); await look(`settings-${g}`) }
  await tab('Today'); await page.getByRole('button', { name: 'I’m stuck' }).click(); await look('stuck', 'dialog[open]'); await page.getByRole('button', { name: /Start fresh/ }).click(); await look('reset'); await page.getByRole('button', { name: 'Go through them one by one' }).click(); await look('reset-one'); await page.getByRole('button', { name: /^Choose a new day/ }).click(); await look('reset-day'); await page.getByRole('button', { name: /^Ask for help/ }).click(); await look('reset-help')
})
