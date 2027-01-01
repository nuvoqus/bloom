import { expect, test } from '@playwright/test'
import { begin, inbox, settings, shut, tab, undo } from './help.ts'
test.use({ viewport: { width: 393, height: 852 } })
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e }) })
const keep = async (page: import('@playwright/test').Page, text: string) => { await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill(text); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }

test('the Inbox is sorted one thing at a time, and every answer can be undone', async ({ page }) => {
  await begin(page); await keep(page, 'Clouds that look like sheep and other things I saw'); await keep(page, 'Zigzag'); await keep(page, 'Pay the rent'); await inbox(page); await page.getByRole('link', { name: 'Sort one at a time' }).click()
  const card = page.getByRole('region', { name: 'To sort' }); await expect(card).toContainText('Pay the rent'); await expect(card).toContainText('Looks like a task for Money'); await expect(card).toContainText('A guess, because it says “pay”'); await card.getByRole('button', { name: 'Yes' }).click()
  await expect(card).toContainText('Zigzag'); await undo(page); await expect(card).toContainText('Pay the rent'); await card.getByRole('button', { name: 'Yes' }).click()
  await card.getByRole('button', { name: 'Idea' }).click(); await card.getByRole('button', { name: 'Home' }).click(); await expect(card).toContainText('Clouds'); await card.getByRole('button', { name: 'Leave it' }).click(); await expect(page.getByText('1 still in your Inbox. They can wait.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to My Life' }).click(); await page.getByRole('button', { name: /^Home(?!:)/ }).click(); await expect(page.getByRole('button', { name: /Zigzag/ })).toHaveCount(0); await page.getByRole('button', { name: 'Notes', exact: true }).click(); await expect(page.getByRole('region', { name: 'Thoughts and ideas' }).getByRole('button', { name: /Zigzag/ })).toBeVisible()
  await page.reload(); await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible(); await page.goBack(); await expect(page.getByRole('heading', { name: 'My Life', level: 1 })).toBeVisible()
})

test('a space holds tasks, projects and notes, and closing something returns to the same place', async ({ page }) => {
  await begin(page); await tab(page, 'My Life'); await page.getByRole('button', { name: /^Home(?!:)/ }).click(); await page.getByLabel('Add to Home').fill('Change the bulb'); await page.getByRole('main').getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByRole('button', { name: /^Change the bulb/ })).toBeVisible()
  await page.getByRole('button', { name: 'Projects', exact: true }).click(); await page.getByLabel('Add to Projects').fill('Paint the hall'); await page.getByRole('main').getByRole('button', { name: 'Add', exact: true }).click(); await page.getByLabel('Add something to do').fill('Buy masking tape'); await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByRole('dialog').getByRole('button', { name: /^Buy masking tape/ })).toBeVisible()
  await shut(page); await expect(page.getByRole('button', { name: 'Projects', exact: true })).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByRole('button', { name: /^Paint the hall/ })).toBeVisible(); await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.getByRole('button', { name: /^Buy masking tape/ })).toBeVisible()
  await page.getByRole('button', { name: 'Search' }).or(page.getByRole('link', { name: 'Back to My Life' })).first().click(); await tab(page, 'My Life'); await page.getByRole('button', { name: 'Search' }).click(); await page.getByLabel('Find anything you saved').fill('hall'); await page.getByRole('dialog').getByRole('button', { name: /Paint the hall/ }).click(); await expect(page.getByRole('textbox', { name: 'Project' })).toHaveValue('Paint the hall')
})

test('spaces are renamed in Settings, and a repeating task comes back', async ({ page }) => {
  await begin(page); await settings(page, 'spaces'); await page.getByRole('button', { name: 'Rename spaces' }).click(); await page.getByLabel('Name for Home').fill('Our flat'); await page.getByLabel('Name for Home').press('Enter'); await tab(page, 'My Life'); await page.getByRole('button', { name: /^Our flat/ }).click(); await expect(page.getByRole('heading', { name: 'Our flat', level: 1 })).toBeVisible()
  await page.getByLabel('Add to Our flat').fill('Water the plants'); await page.getByRole('main').getByRole('button', { name: 'Add', exact: true }).click(); await page.getByRole('button', { name: /^Water the plants/ }).click(); await page.getByText('Repeat, wait, or mark it').click(); await page.getByLabel('Does it repeat?').selectOption('week'); await expect(page.getByText('When you finish it, the next one is made for you.')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: /^(Done|I finished|Finish)/ }).first().click(); await expect(page.getByText(/It comes back in 7 days/)).toBeVisible()
})
