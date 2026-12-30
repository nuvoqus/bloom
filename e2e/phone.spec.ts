// The owner's real iPhone showed buttons under the tab bar. These checks use iPhone sizes, with the home indicator and larger words.
import { expect, test, type Page } from '@playwright/test'
const sizes = [{ name: 'iPhone 15', width: 393, height: 793, bottom: 34 }, { name: 'iPhone in Safari', width: 393, height: 659, bottom: 0 }, { name: 'iPhone SE', width: 375, height: 647, bottom: 0 }]
const shots = process.env.SHOTS

async function phone(page: Page, s: (typeof sizes)[number], large: boolean) {
  await page.setViewportSize(s); const c = await page.context().newCDPSession(page)
  await c.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, bottom: s.bottom, bottomMax: s.bottom } } as never)
  await page.goto('/'); await page.getByRole('button', { name: 'Not sure yet' }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'Vault' }).click()
  for (const w of ['Clean the house', 'Reply to the long email from the housing office about the deposit', 'Buy string']) { await page.getByLabel('Add a thought').fill(w); await page.keyboard.press('Enter'); await expect(page.getByLabel('Add a thought')).toHaveValue('') }
  if (large) { await page.getByRole('button', { name: 'How Bloom fits you' }).click(); await page.getByRole('button', { name: 'Larger' }).click(); await page.getByRole('button', { name: 'Close' }).click(); await expect(page.locator('html')).toHaveAttribute('data-size', 'large') }
}
/** Every control that something else covers, or that overlaps another, once it is scrolled into the open. */
const covered = (page: Page, root: string) => page.evaluate((root) => {
  const bad: string[] = [], box = document.querySelector(root)!, all = [...box.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary')].filter((e) => e.checkVisibility() && e.getClientRects().length && !e.classList.contains('sr-only'))
  const say = (e: Element) => (e.getAttribute('aria-label') || e.textContent || e.tagName).slice(0, 40)
  const bar = document.querySelector('nav[aria-label="Main"]')!.getBoundingClientRect()
  for (const e of all) {
    e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect()
    for (const [x, y] of [[r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 5], [r.left + r.width / 2, r.bottom - 5]] as const) { const hit = document.elementFromPoint(x, y); if (hit && !e.contains(hit) && !hit.contains(e) && !e.closest('label')?.contains(hit)) { bad.push(`${say(e)} is under ${say(hit)}`); break } }
    if (r.right > innerWidth + 1 || r.left < -1) bad.push(`${say(e)} runs off the side`)
    if (root === 'main' && r.bottom > bar.top) bad.push(`${say(e)} can only be seen behind the tab bar`)
    for (const o of all) { if (o === e || o.contains(e) || e.contains(o)) continue; const q = o.getBoundingClientRect(); if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2) bad.push(`${say(e)} overlaps ${say(o)}`) }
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
  await tab('Now'); await look('now-empty'); await page.getByRole('button', { name: 'Pick one thing' }).click(); await look('pick', 'dialog[open]')
  await page.getByRole('dialog').getByRole('button', { name: /Clean the house/ }).click()
  const fits = async (name: RegExp) => { await page.evaluate(() => scrollTo(0, 0)); const b = await page.getByRole('main').getByRole('button', { name }).evaluate((e) => e.getBoundingClientRect().bottom), top = await page.getByRole('navigation', { name: 'Main' }).evaluate((e) => e.getBoundingClientRect().top); if (!large) expect(b, `${name} fits without scrolling`).toBeLessThanOrEqual(top) }
  await fits(/^Start 5 minutes/); await look('now'); await page.getByRole('button', { name: 'Other', exact: true }).click(); await look('now-time'); await page.getByRole('button', { name: 'Never mind' }).click()
  await page.getByRole('button', { name: 'Start 5 minutes' }).click(); await fits(/^Done$/); await look('now-live')
  for (const t of ['Today', 'Calendar', 'Vault', 'Reset']) { await tab(t); await look(t.toLowerCase()) }
  await tab('Vault'); await page.getByRole('button', { name: 'How Bloom fits you' }).click(); await look('fits', 'dialog[open]'); await page.getByRole('button', { name: 'Close' }).first().click()
  await tab('Now'); await page.getByRole('button', { name: 'I’m stuck' }).click(); await look('stuck', 'dialog[open]')
})
