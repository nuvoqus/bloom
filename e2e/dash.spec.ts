import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { anchor, begin, due, tab } from './help.ts'
const clean = async (page: Page) => { await page.waitForTimeout(400); const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
const shot = async (page: Page, n: string, full = true) => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: full }) } }
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e }) })

test('the dashboard: three targets, sticky notes, and the spike', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 }); await begin(page, { asked: true }); await shot(page, 'dash-first', false)
  await page.getByRole('button', { name: 'Sunny' }).click(); await anchor(page, 'Draft the first page'); await due(page, 'Pay the electricity bill'); await anchor(page, 'Sort the laundry')
  const three = page.getByRole('region', { name: 'Three targets' }); await expect(three.getByRole('button', { name: 'Deadline: Pay the electricity bill' })).toBeVisible()
  await three.getByRole('button', { name: 'Dream: pick one' }).click(); await page.getByLabel('Something new').fill('Look up beach cafés'); await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click(); await expect(three.getByRole('button', { name: 'Dream: Look up beach cafés' })).toBeVisible()
  await three.getByRole('button', { name: 'Upkeep: pick one' }).click(); await clean(page); await page.getByRole('dialog').getByRole('button', { name: /Sort the laundry/ }).click(); await expect(three.getByRole('button', { name: 'Upkeep: Sort the laundry' })).toBeVisible()
  await clean(page); await page.getByRole('button', { name: 'Finish Pay the electricity bill' }).click(); await expect(three.getByRole('button', { name: 'Deadline: Pay the electricity bill, done' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Pay the electricity bill is done' })).toBeVisible()
  await shot(page, 'dash-phone'); await shot(page, 'dash-phone-top', false)
  await page.reload(); await expect(three.getByRole('button', { name: 'Upkeep: Sort the laundry' })).toBeVisible()
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark' }); await clean(page); await shot(page, 'dash-dark'); await page.evaluate(() => { document.documentElement.dataset.mode = 'light' })
  await page.setViewportSize({ width: 1280, height: 860 }); await clean(page); await shot(page, 'dash-desktop', false)
  await page.setViewportSize({ width: 320, height: 640 }); await clean(page); await shot(page, 'dash-narrow')
})
