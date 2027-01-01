import { expect, type Page } from '@playwright/test'

export const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click()
export const inbox = async (page: Page) => { await page.evaluate(() => { location.hash = '#life/inbox' }); await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible() }
export const settings = async (page: Page, group: string) => { await page.evaluate((g) => { location.hash = `#settings/${g}` }, group); await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible() }
/** Through the welcome, and past the check-in unless `asked`. */
export const begin = async (page: Page, o: { choice?: string; asked?: boolean } = {}) => {
  await page.goto('/'); await page.getByRole('button', { name: o.choice ?? 'Not sure yet' }).click(); await expect(page.getByRole('heading', { name: 'How’s your inner weather?' })).toBeVisible()
  if (!o.asked) { await page.getByRole('button', { name: 'Skip' }).click(); await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible() }
}
export const adjust = (page: Page) => page.getByRole('button', { name: /Change$/ }).click()
export const shut = async (page: Page) => { await page.getByRole('button', { name: 'Close', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
/** Sets what today is for, through the check-in sheet. */
export const intend = async (page: Page, v: string) => { await adjust(page); const pick = page.getByLabel('Today I want to'); if (!(await pick.isVisible())) await page.getByText('What today is for').click(); await pick.selectOption(v); await shut(page) }
/** Puts a new task on today. */
export const anchor = async (page: Page, title: string) => {
  const first = page.getByLabel('Add something for today'); await expect(first.or(page.getByRole('button', { name: 'Add to today' }))).toBeVisible(); if (await first.isVisible()) { await first.fill(title); await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByTestId('next-card')).toContainText(title) }
  else { await page.getByRole('button', { name: 'Add to today' }).click(); await page.getByLabel('Something new').fill(title); await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
  await expect(page.getByRole('button', { name: title, includeHidden: true }).first()).toBeAttached()
}
export const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).click()
export const inDays = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
/** A task due today or later, made from the + button. */
export const due = async (page: Page, title: string, days = 0) => {
  await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill(title); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0)
  await inbox(page); await page.getByRole('main').getByRole('button', { name: new RegExp(title) }).click(); await page.getByLabel('Must it be done by a day?').fill(inDays(days)); await shut(page); await tab(page, 'Today')
}
/** Types subtasks into an open task, one at a time. */
export const subtasks = async (page: Page, list: string[]) => { for (const x of list) { await page.getByLabel('Add a subtask').fill(x); await page.getByRole('button', { name: 'Add the subtask' }).click(); await expect(page.getByRole('button', { name: `Done: ${x}` })).toBeVisible() } }
