import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
const clean = async (page: Page) => { await page.waitForTimeout(300); expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]) }

for (const touch of [false, true]) test(`plan in the evening, choose in the morning, by ${touch ? 'finger' : 'mouse'}`, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, reducedMotion: 'reduce' }), page = await ctx.newPage()
  await page.clock.install({ time: new Date(2027, 2, 10, 20) }); await page.goto('/'); await page.getByRole('button', { name: 'Not sure yet' }).click()
  await page.getByRole('button', { name: 'Plan tomorrow' }).click(); const sheet = page.getByRole('dialog')
  for (const t of ['Email the tutor', 'Fold the laundry', 'Call the bank', 'Water the plants']) { await sheet.getByLabel('Something new').fill(t); await sheet.getByRole('button', { name: 'Add', exact: true }).click(); await expect(sheet.getByRole('button', { name: `Take out ${t}` })).toBeVisible() }
  await clean(page); if (process.env.SHOTS && !touch) await page.screenshot({ path: `${process.env.SHOTS}/deck-plan.png` })
  await sheet.getByRole('button', { name: 'That’s my plan' }).click(); await expect(page.getByRole('button', { name: 'Plan tomorrow (4 picked)' })).toBeVisible(); await expect(page.getByTestId('plan-card')).toHaveCount(0)
  await page.clock.setSystemTime(new Date(2027, 2, 11, 8)); await page.reload()
  const card = page.getByTestId('plan-card'); await expect(card).toContainText('Email the tutor'); await clean(page); if (process.env.SHOTS && !touch) await page.screenshot({ path: `${process.env.SHOTS}/deck-morning.png` })
  await page.getByRole('button', { name: 'Make it smaller' }).click(); await expect(card).toContainText('First:')
  const swipe = async (dx: number) => {
    const b = (await card.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2
    if (!touch) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 6 }); await page.mouse.up(); return }
    const c = await ctx.newCDPSession(page), at = (px: number) => [{ x: px, y }]
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x) }); for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x + (dx * i) / 8) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(30); await expect(card).toContainText('Email the tutor')
  await swipe(150); await expect(card).toContainText('Fold the laundry'); await expect(page.getByRole('button', { name: 'Start Email the tutor' })).toBeVisible()
  await swipe(-150); await expect(card).toContainText('Call the bank'); await page.getByRole('button', { name: 'Undo' }).click(); await expect(card).toContainText('Fold the laundry')
  await page.getByRole('button', { name: 'Not today' }).click(); await page.getByRole('button', { name: 'Yes, today' }).click()
  await expect(page.getByRole('heading', { name: 'That’s enough for today' })).toBeVisible(); await clean(page); await page.getByRole('button', { name: 'Let it wait' }).click()
  await expect(page.getByRole('heading', { name: 'That’s enough for today' })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Start Call the bank' })).toBeVisible()
  await page.reload(); await expect(page.getByRole('button', { name: 'Start Call the bank' })).toBeVisible(); await expect(card).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Vault' }).click(); await expect(page.getByText('Water the plants')).toBeVisible(); await expect(page.getByText('Fold the laundry')).toBeVisible(); await ctx.close()
})
