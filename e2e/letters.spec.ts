import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { intend, settings, shut, tab } from './help.ts'

const face = { Storybook: 'Fraunces', Airy: 'Lexend', Clear: 'Atkinson' }

for (const width of [320, 390, 1280]) test(`letters and size: chosen, kept, nothing runs off a ${width} wide screen`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/'); await page.getByRole('button', { name: 'Not sure yet' }).click(); await page.getByRole('button', { name: 'Skip' }).click()
  const title = page.locator('h1').first(); await expect(title).toBeVisible()
  const look = async () => { await tab(page, 'My Life'); await settings(page, 'look') }
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  for (const [name, family] of Object.entries(face)) {
    await look(); await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Larger', exact: true }).click(); await expect(page.locator('html')).toHaveAttribute('data-size', 'large'); await page.reload()
    await expect.poll(() => title.evaluate((h) => getComputedStyle(h).fontFamily)).toContain(family)
    await expect(page.locator('html')).toHaveAttribute('data-size', 'large')
    for (const t of ['Today', 'Now', 'Plan', 'My Life']) { await page.getByRole('navigation').getByRole('link', { name: t }).click(); await page.waitForTimeout(150); expect(await fits(), `${name} ${t}`).toBeLessThanOrEqual(0) }
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => v.id)).toEqual([])
  }
})
