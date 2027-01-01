import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { anchor, begin, tab } from './help.ts'
const clean = async (page: Page) => { await page.waitForTimeout(500); const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
const shot = async (page: Page, n: string, full = false) => { if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: full }) } }
test.beforeEach(async ({ page }) => { page.on('pageerror', (e) => { throw e }); await page.setViewportSize({ width: 393, height: 852 }) })

test('a day gets a shape, shows what it is time for, and slides when it runs late', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 5, 9, 40) }); await begin(page); await tab(page, 'Plan'); await page.getByRole('button', { name: /Give my day a shape/ }).click(); await clean(page); await shot(page, 'shape-start'); await page.getByRole('button', { name: 'Start from this' }).click()
  const sheet = page.getByRole('dialog', { name: 'Shape of my day' }); await sheet.getByRole('button', { name: 'Take out Morning routine' }).click(); await expect(sheet.getByLabel('Name of this part')).toHaveCount(7); await clean(page); await shot(page, 'shape-edit'); await sheet.getByRole('button', { name: 'That’s my day' }).click()
  await expect(sheet.getByText('Now, until 11:30')).toBeVisible(); await sheet.getByRole('button', { name: '30 min later' }).click(); await expect(sheet.getByText('Now, until 12:00')).toBeVisible(); await clean(page); await shot(page, 'shape-day'); await sheet.getByRole('button', { name: 'Close' }).click()
  await tab(page, 'Today'); await expect(page.getByRole('button', { name: /Shape of my day.*Deep work.*until 12:00, then Lunch/ })).toBeVisible(); await clean(page); await shot(page, 'shape-today')
  await page.evaluate(() => { document.documentElement.dataset.mode = 'dark' }); await clean(page); await page.getByRole('button', { name: /Shape of my day/ }).click(); await clean(page); await shot(page, 'shape-dark')
})
test('set the stage, the foggy and the heavy way out', async ({ page }) => {
  await begin(page); await anchor(page, 'Sort the papers'); await tab(page, 'Now'); await page.getByText('Set the stage').click(); for (const x of ['Phone out of reach', 'Water beside me', 'Only this on the screen', 'Other tabs closed']) await page.getByRole('button', { name: x }).click(); await expect(page.getByText('The stage is set.')).toBeVisible(); await clean(page); await shot(page, 'stage', true)
  await page.getByRole('button', { name: 'Change this list' }).click(); await page.getByLabel('Add to the set-up list').fill('Headphones on'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByRole('button', { name: 'Take out Headphones on' })).toBeVisible()
  await page.getByRole('button', { name: 'I’m stuck' }).click(); await shot(page, 'stuck-menu'); await page.getByRole('button', { name: 'It feels heavy' }).click(); await clean(page); await shot(page, 'heavy'); await page.getByRole('button', { name: 'It’s something else' }).click()
  await page.getByRole('button', { name: 'It’s not clear' }).click(); await page.getByLabel('First').fill('Find the box'); await page.getByLabel('Then').fill('Make two piles'); await clean(page); await shot(page, 'foggy'); await page.getByRole('button', { name: 'Start with the first' }).click(); await expect(page.getByRole('heading', { name: 'Find the box' }).or(page.getByText('Find the box'))).toBeVisible()
})
