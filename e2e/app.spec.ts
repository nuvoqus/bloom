import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const begin = async (page: Page, choice = 'Not sure yet') => { await page.goto('/'); await page.getByRole('button', { name: choice }).click(); await expect(page.getByRole('heading', { name: 'What’s the weather in your head?' })).toBeVisible() }
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).click()
const anchor = async (page: Page, title: string) => { await page.getByRole('button', { name: 'Pick an anchor' }).first().click(); await page.getByLabel('Something new').fill(title); await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.getByRole('button', { name: `Finish ${title}` })).toBeVisible() }
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).click()
const due = async (page: Page, title: string) => { await tab(page, 'Vault'); await page.getByLabel('Add a thought').fill(title); await page.getByRole('button', { name: 'Save' }).click(); await page.getByRole('button', { name: new RegExp(title) }).click(); const d = await page.evaluate(() => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }); await page.getByLabel('Must it be done by a day?').fill(d); await page.getByRole('button', { name: 'Close' }).click(); await tab(page, 'Today') }
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e }) })

test('anchors: cap, sticker, undo, and still there after a reload', async ({ page }) => {
  await begin(page); await anchor(page, 'Reply to Amina'); await anchor(page, 'Essay slides')
  await expect(page.getByRole('button', { name: 'Pick an anchor' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sunny' }).click(); await anchor(page, 'Fold laundry')
  await page.getByRole('button', { name: 'Finish Reply to Amina' }).click(); await expect(page.getByRole('button', { name: /Reply to Amina is done/ })).toBeVisible()
  await undo(page); await expect(page.getByRole('button', { name: 'Finish Reply to Amina' })).toBeVisible()
  await page.getByRole('button', { name: 'Misty' }).click(); await expect(page.getByText('These can wait.')).toBeVisible()
  await page.reload(); for (const t of ['Reply to Amina', 'Essay slides', 'Fold laundry']) await expect(page.getByText(t).first()).toBeVisible()
})

test('timer: right after a reload, pause, park a thought, finish', async ({ page }) => {
  await page.clock.install(); await begin(page); await anchor(page, 'Essay slides'); await page.getByRole('button', { name: 'Start Essay slides' }).click()
  await page.getByRole('button', { name: 'Start 5 minutes' }).click(); await page.clock.runFor(61_000); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByText('Park a stray thought').click(); await page.getByLabel('Park a thought').fill('Buy string'); await page.getByRole('button', { name: 'Park' }).click(); await expect(page.getByLabel('Park a thought')).toHaveValue(''); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.reload(); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByRole('button', { name: 'Pause' }).click(); await page.clock.runFor(60_000); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByRole('button', { name: 'Carry on' }).click(); await page.clock.runFor(245_000); await expect(page.getByText('You started. That counts.')).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click(); await tab(page, 'Vault'); await expect(page.getByText('Buy string')).toBeVisible()
})

test('intentions rearrange Today, and nothing due disappears', async ({ page }) => {
  await begin(page); await due(page, 'Pay electricity'); await anchor(page, 'Essay slides')
  const order = () => page.locator('[data-block]').evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.block)), seen = new Set<string>()
  for (const v of ['plan', 'start', 'focus', 'create', 'admin', 'study', 'catchup', 'sort', 'slow', 'reflect']) { await page.getByLabel('I want to').selectOption(v); await expect(page.getByText(/^Showing/)).toBeVisible(); await page.waitForTimeout(150); const o = await order(); seen.add(o.join()); expect(o[0]).toBe('due'); expect(o).toContain('anchors'); await expect(page.getByText('Pay electricity')).toBeVisible(); await expect(page.getByText('Essay slides').first()).toBeVisible() }
  expect(seen.size).toBeGreaterThan(4)
  await page.getByRole('button', { name: 'Just surviving today' }).click(); await expect(page.getByRole('heading', { name: 'Survival mode' })).toBeVisible(); await expect(page.getByText('Pay electricity')).toBeVisible(); await expect(page.getByText('Essay slides').first()).toBeVisible()
  await page.getByRole('button', { name: 'Eat something' }).click(); await expect(page.getByRole('button', { name: 'Eat something' })).toHaveAttribute('aria-pressed', 'true')
})

test('attention, free time and sorting a long list', async ({ page }) => {
  await begin(page); await tab(page, 'Vault'); await page.getByLabel('Add a thought').fill('Water plants\nLearn robotics'); await page.getByRole('button', { name: 'Save' }).click(); await expect(page.getByText('Learn robotics')).toBeVisible(); await tab(page, 'Today')
  await page.getByText('Attention and time').click(); await page.getByRole('button', { name: '20 minutes', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Fits in 20 minutes' })).toBeVisible(); await expect(page.getByText('Water plants')).toBeVisible()
  await page.getByRole('button', { name: 'Scattered' }).click(); await expect(page.getByLabel('Brain dump').last()).toBeVisible(); await page.reload(); await expect(page.getByText(/Right now: scattered attention, free until/)).toBeVisible()
  await page.getByText(/Right now: scattered/).click(); await page.getByRole('button', { name: 'No set time' }).click(); await page.getByLabel('I want to').selectOption('sort')
  const card = page.getByRole('region', { name: 'Does this still matter?' }); await expect(card.getByText('Water plants')).toBeVisible(); await card.getByRole('button', { name: 'Delete it' }).click(); await expect(card.getByText('Learn robotics')).toBeVisible(); await undo(page); await expect(card.getByText('Water plants')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, later' }).click(); await card.getByRole('button', { name: 'Yes, today' }).click(); await expect(card.getByText('Nothing left to sort.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Finish Learn robotics' })).toBeVisible()
})

const inDays = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const assignment = async (page: Page, title: string, days: number) => {
  await page.getByLabel('I want to').selectOption('study'); await page.getByRole('button', { name: 'Add an assignment' }).click(); await page.getByLabel('What is it?').fill(title); await page.getByLabel('When is it due?').fill(inDays(days))
  await page.getByLabel('Which module?').selectOption('new'); await page.getByLabel('Name of the module').fill('Research methods'); await page.getByRole('button', { name: 'Add it' }).click(); await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
test('study: assignment, steps, rubric, session, note, and all of it after a reload', async ({ page }) => {
  await begin(page); await assignment(page, 'Methods essay', 6); await expect(page.getByText(/Spread from today to/)).toBeVisible(); await page.getByRole('button', { name: 'Use these steps' }).click(); await expect(page.getByRole('dialog').getByText('0 of 8 steps')).toBeVisible()
  await page.getByText('What it must include', { exact: true }).click(); await page.getByLabel('Paste the brief or the marking criteria').fill('Welcome.\n- Compare two methods\n- Use APA style'); await page.getByRole('button', { name: 'Find what it asks for' }).click(); await page.getByRole('button', { name: 'Add to the list' }).click()
  await page.getByRole('checkbox', { name: 'Use APA style' }).click(); await expect(page.getByRole('checkbox', { name: 'Use APA style' })).toBeChecked(); await expect(page.getByText('(1 of 2 covered)')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Start 5 minutes' }).click(); await expect(page.getByRole('timer')).toBeVisible(); await page.getByRole('button', { name: 'Stop here' }).click()
  await page.getByLabel('Where did you get to, and what comes next?').fill('Underlined page 1, page 2 is next'); await page.getByRole('button', { name: 'Keep it' }).click(); await expect(page.getByText('Leave a note for next time?')).toHaveCount(0)
  await page.reload(); await expect(page.getByText('Underlined page 1, page 2 is next')).toBeVisible(); await tab(page, 'Today')
  await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Methods essay')).toBeVisible(); const study = page.getByRole('region', { name: 'Study' }); await expect(study.getByText('Underlined page 1, page 2 is next')).toBeVisible()
  for (const v of ['timeline', 'single', 'cards']) { await page.getByLabel('Show study as').selectOption(v); await expect(page.locator(`[data-block=study][data-variant=${v}]`)).toBeVisible(); await expect(study.getByText('Methods essay')).toBeVisible() }
  await page.getByRole('button', { name: 'Misty' }).click(); await expect(page.locator('[data-block=study][data-variant=single]')).toBeVisible(); await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Methods essay')).toBeVisible()
  await study.getByRole('button', { name: /^Methods essay/ }).click(); await page.getByRole('button', { name: 'Handed in' }).click(); await expect(page.getByRole('region', { name: 'Coming up' })).toHaveCount(0); await undo(page); await expect(page.getByRole('region', { name: 'Coming up' })).toBeVisible()
})

test('a week away: the rest can be spread again', async ({ page }) => {
  await page.clock.install(); await begin(page); await assignment(page, 'Long report', 30); await page.getByRole('button', { name: 'Use these steps' }).click(); await page.getByRole('button', { name: 'Close' }).click()
  await page.clock.setFixedTime(Date.now() + 9 * 86_400_000); await page.reload(); await expect(page.getByText('Good to see you')).toBeVisible(); await page.getByLabel('I want to').selectOption('catchup')
  await page.getByRole('button', { name: 'Spread the rest from today' }).click(); await expect(page.getByText('The rest is spread out again')).toBeVisible(); await expect(page.getByRole('button', { name: 'Spread the rest from today' })).toHaveCount(0)
})

test('calendar: weekly class, deadline, month view and search', async ({ page }) => {
  await begin(page); await assignment(page, 'Methods essay', 3); await page.getByRole('button', { name: 'Close' }).click(); await tab(page, 'Calendar')
  await page.getByRole('button', { name: /^Add on/ }).first().click(); await page.getByLabel('What is it?').fill('Statistics lecture'); await page.getByLabel('Which day?').fill(inDays(0)); await page.getByLabel('From').fill('09:00'); await page.getByLabel('To', { exact: true }).fill('08:00'); await expect(page.getByText('The end is before the start.')).toBeVisible(); await page.getByLabel('To', { exact: true }).fill('11:00'); await page.getByRole('button', { name: 'Every week' }).click(); await page.getByRole('button', { name: 'Add it' }).click()
  await expect(page.getByText('Statistics lecture')).toBeVisible(); await page.getByRole('button', { name: 'Week after' }).click(); await expect(page.getByText('Statistics lecture')).toBeVisible(); await page.getByRole('button', { name: 'Month', exact: true }).click(); await expect(page.getByRole('button', { name: 'Month after' })).toBeVisible(); await page.waitForTimeout(150); await page.reload(); await expect(page.getByRole('button', { name: /, today, 1 thing/ })).toBeVisible()
  await page.getByRole('button', { name: 'Search' }).click(); await page.getByLabel('Find anything you saved').fill('essay'); await page.getByRole('button', { name: /Methods essay/ }).click(); await expect(page.getByRole('heading', { name: 'Break it into steps' })).toBeVisible(); await page.getByRole('button', { name: 'Close' }).click()
  await tab(page, 'Today'); await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Statistics lecture')).toBeVisible()
})

test('pin, lock, look and history survive a reload', async ({ page }) => {
  await begin(page); await page.getByRole('button', { name: 'Change how it fits' }).click()
  await page.getByRole('switch', { name: 'Latest thoughts' }).click(); await expect(page.getByRole('switch', { name: 'Latest thoughts' })).toHaveAttribute('aria-checked', 'true'); await page.getByRole('switch', { name: 'Lock this layout' }).click(); await page.getByRole('button', { name: 'Sage' }).click(); await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark'); await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'mint'); await expect(page.locator('[data-block]').first()).toHaveAttribute('data-block', 'ideas')
  await page.getByLabel('I want to').selectOption('create'); await expect(page.getByText('Showing the layout you locked.')).toBeVisible(); await expect(page.locator('[data-block=capture]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Change how it fits' }).click(); await page.getByText('What has changed').click(); await expect(page.getByText('You locked the layout')).toBeVisible()
})

test('I’m stuck always ends in something small', async ({ page }) => {
  await begin(page); const stuck = async (why: string) => { await page.getByRole('button', { name: 'I’m stuck' }).click(); await page.getByRole('button', { name: why }).click() }
  await stuck('I don’t know where to start'); await page.getByLabel('What’s on your mind?').fill('Clean the kitchen'); await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Start 5 minutes' })).toBeVisible(); await page.getByRole('button', { name: 'Smaller' }).click(); await page.getByRole('button', { name: 'Start 5 minutes' }).click(); await expect(page.getByRole('timer')).toBeVisible(); await page.getByRole('button', { name: 'Stop here' }).click()
  for (const w of ['There’s too much', 'afraid of getting it wrong', 'It’s boring']) { await stuck(w); await expect(page.getByRole('button', { name: 'Start 5 minutes' }).last()).toBeVisible(); await page.getByRole('button', { name: 'Close' }).click() }
  await stuck('I have no energy'); await page.getByRole('button', { name: 'Only the essentials today' }).click(); await expect(page.getByRole('heading', { name: 'Survival mode' })).toBeVisible()
})

test('reset: buttons, swipe and undo', async ({ page }) => {
  await begin(page); await page.getByRole('button', { name: 'Sunny' }).click(); for (const t of ['One', 'Two', 'Three']) await anchor(page, t)
  await tab(page, 'Reset'); await page.getByRole('button', { name: 'Tomorrow', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Two' })).toBeVisible(); await undo(page); await expect(page.getByRole('heading', { name: 'One', exact: true })).toBeVisible()
  const swipe = async (dx: number, dy: number) => { const b = (await page.getByTestId('reset-card').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up() }
  await swipe(30, 0); await expect(page.getByRole('heading', { name: 'One', exact: true })).toBeVisible()
  await swipe(150, 0); await expect(page.getByText('Moved to tomorrow')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Two' })).toBeVisible()
  await swipe(0, -140); await expect(page.getByText('It can wait. It is in the Vault.')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Three' })).toBeVisible(); await swipe(-150, 0)
  await expect(page.getByTestId('reset-card')).toHaveCount(0); await tab(page, 'Vault'); await expect(page.getByText('Two')).toBeVisible()
})

test('crisis wording shows support and is not saved', async ({ page }) => {
  await begin(page); await tab(page, 'Vault'); await page.getByLabel('Add a thought').fill('I want to end my life'); await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('link', { name: 'Find a helpline in your country' })).toBeVisible(); await page.getByRole('button', { name: 'Close' }).click(); await expect(page.getByText('Empty. Anything you save')).toBeVisible()
})

test('opens and saves with no internet', async ({ page, context }) => {
  await begin(page, 'Money'); await page.evaluate(() => navigator.serviceWorker.ready); await expect.poll(() => page.evaluate(async () => (await (await caches.open('bloom-app')).match('/')) !== undefined)).toBe(true)
  await context.setOffline(true); await page.reload(); await anchor(page, 'Offline task'); await page.reload(); await expect(page.getByText('Offline task')).toBeVisible()
  expect(await page.evaluate(() => document.fonts.load('600 20px "Lexend Variable"').then((f) => f.length))).toBeGreaterThan(0)
  await tab(page, 'Vault'); await expect(page.getByRole('button', { name: 'Money' })).toBeVisible()
})

for (const [name, scheme, width] of [['phone, light', 'light', 390], ['phone, dark', 'dark', 390], ['small phone', 'light', 320], ['desktop', 'light', 1280]] as const) test(`accessible and nothing cut off: ${name}`, async ({ page }) => {
  test.setTimeout(90_000); await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' }); await page.setViewportSize({ width, height: 844 }); await page.goto('/'); const shot = name.replace(/\W+/g, '-')
  const check = async (where: string) => {
    // The Undo note floats over a sheet for a few seconds and is checked on the pages; here it would only cover a button.
    await page.addStyleTag({ content: 'dialog > [role=status] { display: none }' })
    const bad = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations; expect(bad.map((v) => `${where}: ${v.id} ${v.nodes[0]?.html} ${v.nodes[0]?.failureSummary}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} scrolls sideways`).toBe(true)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${shot}-${where}.png`, fullPage: false })
  }
  await check('welcome'); await page.getByRole('button', { name: 'Study' }).click(); if (scheme === 'dark') { await page.getByRole('button', { name: 'Change how it fits' }).click(); await page.getByRole('button', { name: 'Dark', exact: true }).click(); await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark'); await page.getByRole('button', { name: 'Close' }).click() } await due(page, 'Pay the electricity bill'); await anchor(page, 'Reply to Amina'); await anchor(page, 'Lay out the essay slides'); await page.getByRole('button', { name: 'Finish Reply to Amina' }).click(); await page.waitForTimeout(400)
  await page.getByText('Attention and time').click(); await page.getByRole('button', { name: 'Focused' }).click(); await page.getByRole('button', { name: '30 minutes', exact: true }).click(); await page.waitForTimeout(200); await check('right-now'); await page.getByRole('button', { name: 'Focused' }).click(); await page.getByRole('button', { name: 'No set time' }).click(); await page.getByText('Attention and time').click()
  await page.getByLabel('I want to').selectOption('sort'); await page.waitForTimeout(200); await check('sort'); await page.getByLabel('I want to').selectOption('plan'); await page.waitForTimeout(200)
  await check('today'); await tab(page, 'Now'); await page.getByRole('button', { name: 'Start 5 minutes' }).click(); await check('now'); await tab(page, 'Vault'); await check('vault'); await tab(page, 'Reset'); await check('reset')
  await tab(page, 'Today'); await page.getByLabel('I want to').selectOption('start'); await page.getByRole('button', { name: 'I’m stuck' }).click(); await check('stuck'); await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: /^Lay out the essay slides/ }).click(); await check('task'); await page.getByRole('button', { name: 'Close' }).click(); await page.getByRole('button', { name: 'Change how it fits' }).click(); await check('fits'); await page.getByRole('button', { name: 'Close' }).click()
  await assignment(page, 'Research methods essay', 6); await page.waitForTimeout(200); await check('assignment-new'); await page.getByRole('button', { name: 'Use these steps' }).click(); await page.waitForTimeout(200); await check('assignment'); await page.getByText('Name, date, module and marks').click(); await expect(page.getByLabel('What is it?')).toHaveValue('Research methods essay'); await page.getByText('Write to your lecturer').click(); await check('assignment-more'); await page.getByRole('button', { name: 'Close' }).click(); await check('study'); await page.locator('[data-block=study]').scrollIntoViewIfNeeded(); await page.getByLabel('Show study as').selectOption('timeline'); await page.waitForTimeout(200); await check('study-timeline')
  await page.getByLabel('I want to').selectOption('catchup'); await page.waitForTimeout(200); await check('catchup'); await tab(page, 'Calendar'); await check('calendar-week'); await page.getByRole('button', { name: 'Month', exact: true }).click(); await page.waitForTimeout(200); await check('calendar-month'); await page.getByRole('button', { name: /^Add on/ }).click(); await check('event'); await page.getByRole('button', { name: 'Close' }).click(); await page.getByRole('button', { name: 'Search' }).click(); await page.getByLabel('Find anything you saved').fill('essay'); await check('search'); await page.getByRole('button', { name: 'Close' }).click()
  await tab(page, 'Vault'); await page.getByRole('button', { name: 'Study' }).click(); await check('study-page'); await page.getByRole('region', { name: 'Modules' }).getByRole('button', { name: /^Research methods/ }).click(); await check('module'); await page.getByRole('button', { name: 'Close' }).click(); await tab(page, 'Today')
  await page.getByRole('button', { name: 'Just surviving today' }).click(); await check('survival')
})
test('tasks can be deleted from a list and from the task, and Reset really resets', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Not sure yet' }).click(); await tab(page, 'Vault')
  for (const t of ['One', 'Two', 'Three']) { await page.getByLabel('Add a thought').fill(t); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByLabel('Add a thought')).toHaveValue('') }
  await page.getByRole('button', { name: 'Edit Inbox' }).click(); await page.getByRole('button', { name: 'Delete One' }).click(); await expect(page.getByRole('button', { name: 'Delete One' })).toHaveCount(0); await undo(page); await expect(page.getByRole('button', { name: 'Delete One' })).toBeVisible(); await page.getByRole('button', { name: 'Delete One' }).click(); await page.getByRole('button', { name: 'Finish editing Inbox' }).click()
  await page.getByRole('button', { name: /^Two/ }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await page.reload(); await expect(page.getByRole('button', { name: /^Three/ })).toBeVisible(); await expect(page.getByRole('button', { name: /^Two|^One/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Three/ }).click(); await page.getByRole('button', { name: 'Anchor for today' }).click(); await tab(page, 'Reset'); await expect(page.getByTestId('reset-card')).toBeVisible(); await page.getByRole('button', { name: 'Clear today' }).click(); await expect(page.getByText('Today is clear.')).toBeVisible(); await tab(page, 'Vault'); await expect(page.getByRole('button', { name: /^Three/ })).toBeVisible()
  await tab(page, 'Reset'); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.getByRole('button', { name: 'Keep everything' }).click(); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.getByRole('button', { name: 'Yes, erase everything' }).click(); await expect(page.getByRole('button', { name: 'Not sure yet' })).toBeVisible()
})
