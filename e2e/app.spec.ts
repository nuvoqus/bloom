import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { adjust, anchor, begin, due, inbox, inDays, intend, settings, shut, tab, undo, subtasks } from './help.ts'
test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e }) })

test('Today asks about the weather first, shows what can’t be missed, and lets the person overrule it', async ({ page }) => {
  await begin(page, { asked: true }); await due(page, 'Pay electricity'); await expect(page.getByRole('heading', { name: 'Can’t be missed today' })).toBeVisible(); await expect(page.getByText('Pay electricity')).toBeVisible(); await expect(page.getByTestId('next-card')).toHaveCount(0)
  await page.getByRole('button', { name: 'Misty' }).click(); await expect(page.getByText('room for 1')).toBeVisible(); await expect(page.getByText('Pay electricity').first()).toBeVisible()
  await adjust(page); await page.getByRole('button', { name: 'Good', exact: true }).click(); await expect(page.getByText('Room for 2 today')).toBeVisible(); await page.getByRole('button', { name: 'Room for one more' }).click(); await page.getByRole('button', { name: 'Room for one more' }).click(); await expect(page.getByText('Your own number.')).toBeVisible()
  await page.getByRole('button', { name: 'That’s me today' }).click(); await expect(page.getByText('room for 4')).toBeVisible(); await page.reload(); await expect(page.getByText('room for 4')).toBeVisible()
})

test('tiny step: no clock, done, celebrated, then a timer; and each way out', async ({ page }) => {
  await begin(page); await anchor(page, 'Clean the kitchen'); await page.getByRole('button', { name: 'Begin with the tiny step' }).click(); await expect(page.getByRole('heading', { name: 'One tiny step' })).toBeVisible(); await expect(page.getByRole('timer')).toHaveCount(0); await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  const step = page.getByRole('heading', { level: 2 }), was = await step.textContent(); await page.getByRole('button', { name: 'Make it smaller' }).click(); await expect(step).not.toHaveText(was!)
  await page.getByRole('button', { name: 'I did it' }).click(); await expect(page.getByRole('heading', { name: 'You began. That counts.' })).toBeVisible(); await undo(page); await page.goBack(); await page.getByRole('button', { name: 'I did it' }).click(); await expect(page.getByText('One tiny step done on Clean the kitchen')).toBeVisible()
  await page.getByLabel('Next tiny step').fill('Fill the sink'); await page.getByRole('button', { name: 'Next', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Fill the sink' })).toBeVisible(); await page.getByRole('button', { name: 'I did it' }).click()
  await page.getByRole('button', { name: 'Work on it with a timer' }).click(); await expect(page.getByRole('timer')).toHaveText(/1[45]:\d\d/); await tab(page, 'Today'); await expect(page.getByText('Happening now')).toBeVisible(); await page.reload(); await expect(page.getByRole('button', { name: 'Open the timer' })).toBeVisible()
  await page.goto('/#step/nothing'); await expect(page.getByText('That task is finished or gone.')).toBeVisible()
})

test('swipes do what the buttons do', async ({ page }) => {
  await begin(page); await anchor(page, 'One'); await anchor(page, 'Two')
  const swipe = async (id: string, dx: number) => { const b = (await page.getByTestId(id).boundingBox())!, x = b.x + b.width / 2, y = b.y + 30; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 6 }); await page.mouse.up() }
  await swipe('next-card', 30); await expect(page.getByTestId('next-card')).toContainText('One'); await swipe('next-card', -150); await expect(page.getByTestId('next-card')).toContainText('Two'); await undo(page); await expect(page.getByTestId('next-card')).toContainText('One')
  await swipe('next-card', 150); await expect(page.getByRole('heading', { name: 'One tiny step' })).toBeVisible(); await page.getByRole('textbox', { name: 'A tiny step' }).fill('Stand up'); await page.getByRole('button', { name: 'Use it' }).click(); await expect(page.getByRole('heading', { name: 'Stand up' })).toBeVisible(); await swipe('step-card', 150); await expect(page.getByRole('heading', { name: 'You began. That counts.' })).toBeVisible()
})

test('capture works from every screen, with no category, and a kind if wanted', async ({ page }) => {
  await begin(page); const box = page.getByRole('textbox', { name: 'What’s on your mind?' })
  for (const t of ['Today', 'Now', 'Plan', 'My Life']) { await tab(page, t); await page.getByRole('button', { name: 'Capture' }).click(); await expect(box).toBeFocused(); await box.fill(`From ${t}`); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
  await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('button', { name: 'Worry' }).click(); await box.fill('What if the bus is late'); await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.goto('/#life/thoughts'); await expect(page.getByRole('button', { name: /What if the bus is late Worry/ })).toBeVisible(); await inbox(page); await expect(page.getByRole('button', { name: /What if the bus is late/ })).toHaveCount(0); await expect(page.getByRole('button', { name: /^From/ })).toHaveCount(4)
  await tab(page, 'Now'); await page.getByRole('button', { name: 'Pick one thing' }).click(); await expect(page.getByRole('dialog').getByText('From Plan')).toBeVisible(); await expect(page.getByRole('dialog').getByText('What if the bus')).toHaveCount(0)
})

test('search, I’m stuck and Reset are two taps from every screen; old addresses still work', async ({ page }) => {
  await begin(page)
  for (const t of ['Today', 'Now', 'Plan', 'My Life']) { await tab(page, t); await expect(page.getByRole('button', { name: 'Search' })).toBeVisible(); await page.getByRole('button', { name: 'I’m stuck' }).click(); await page.getByRole('button', { name: /Start fresh/ }).click(); await expect(page.getByRole('heading', { name: 'You can begin again.' })).toBeVisible(); await page.getByRole('link', { name: `Back to ${t}` }).click(); await expect(page.getByRole('heading', { name: t, level: 1 })).toBeVisible() }
  for (const [a, h] of [['calendar', 'Plan'], ['vault', 'My Life'], ['reset', 'Bloom Reset'], ['nonsense', 'Today']]) { await page.goto(`/#${a}`); await expect(page.getByRole('heading', { name: h!, level: 1 })).toBeVisible() }
})

test('a list of tiny steps: one after another, a rest, and how far it got', async ({ page }) => {
  await page.clock.install(); await begin(page); await anchor(page, 'Project outline'); await page.getByTestId('next-card').getByRole('button', { name: 'Project outline' }).click(); await subtasks(page, ['Open the document', 'Write one heading', 'Add two notes']); await shut(page)
  await page.getByRole('button', { name: 'Begin with the tiny step' }).click(); await expect(page.getByText('step 1 of 3')).toBeVisible(); await page.getByRole('button', { name: 'I did it' }).click(); await expect(page.getByText('1 of 3 steps on Project outline')).toBeVisible()
  await page.getByRole('button', { name: 'Next tiny step: Write one heading' }).click(); await expect(page.getByRole('heading', { name: 'Write one heading' })).toBeVisible(); await page.goBack(); await page.getByRole('button', { name: 'Work on it with a timer' }).click(); await page.clock.runFor(120_000)
  await page.getByRole('button', { name: 'That step’s done' }).click(); await expect(page.getByRole('heading', { name: 'Add two notes' })).toBeVisible(); await expect(page.getByText('step 3 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Break' }).click(); await page.getByRole('button', { name: '5 min', exact: true }).click(); await expect(page.getByText(/^Resting until/)).toBeVisible(); await page.reload(); await expect(page.getByText(/^Resting until/)).toBeVisible(); await page.clock.runFor(330_000); await expect(page.getByText('Whenever you’re ready')).toBeVisible()
  await page.getByRole('button', { name: 'Back to it' }).click(); await expect(page.getByRole('timer')).toHaveText(/1[23]:\d\d/); await page.getByRole('button', { name: 'Stop here' }).click()
  await page.getByRole('button', { name: 'I showed up' }).click(); await expect(page.getByText(/Each of these is something you did/)).toBeVisible(); await page.getByRole('button', { name: 'Back to Today' }).click(); await expect(page.getByRole('button', { name: 'Open the document, Write one heading, done, part of Project outline' })).toBeVisible()
})
test('time, honestly: finishing shows plan and real time, and a better guess is kept only if asked', async ({ page }) => {
  await page.clock.install(); await begin(page); await anchor(page, 'Wash the car'); await tab(page, 'Now'); await page.getByRole('button', { name: 'Start 15 minutes' }).click(); await page.clock.runFor(300_000); await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'All of it' })).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByText('You planned 15 min. It took 5 min.')).toBeVisible(); await page.getByRole('button', { name: 'Suggest 5 min next time' }).click(); await expect(page.getByRole('button', { name: 'Next time I’ll suggest 5 min' })).toBeVisible()
  await page.getByRole('button', { name: /^Part of it/ }).click(); await expect(page.getByLabel('Leave a note for next time')).toBeVisible(); await page.getByRole('button', { name: 'All of it' }).click(); await page.getByRole('button', { name: 'Back to Today' }).click(); await expect(page.getByRole('button', { name: 'Wash the car is done' })).toBeVisible()
  await anchor(page, 'wash the car'); await expect(page.getByText('about 5 min')).toBeVisible()
})

test('timer: right after a reload, pause, park a thought, finish', async ({ page }) => {
  await page.clock.install(); await begin(page); await anchor(page, 'Essay slides'); await tab(page, 'Now'); await page.getByRole('button', { name: '5 minutes', exact: true }).click()
  await page.getByRole('button', { name: 'Start 5 minutes' }).click(); await page.clock.runFor(61_000); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByText('Park a stray thought').click(); await page.getByLabel('Park a thought').fill('Buy string'); await page.getByRole('button', { name: 'Park' }).click(); await expect(page.getByLabel('Park a thought')).toHaveValue(''); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.reload(); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByRole('button', { name: 'Pause' }).click(); await page.clock.runFor(60_000); await expect(page.getByRole('timer')).toHaveText(/3:5\d/)
  await page.getByRole('button', { name: 'Carry on' }).click(); await page.clock.runFor(245_000); await expect(page.getByRole('timer')).toHaveText('0:00')
  await page.getByRole('dialog').getByRole('button', { name: /finished|Done/i }).first().click(); await expect(page.getByRole('heading', { name: 'How far did you get?' })).toBeVisible(); await page.goto('/#life/thoughts'); await expect(page.getByText('Buy string')).toBeVisible()
})

test('intentions rearrange Today, and nothing due disappears', async ({ page }) => {
  test.setTimeout(60_000); await begin(page); await due(page, 'Pay electricity'); await due(page, 'Return the book', 1); await anchor(page, 'Essay slides')
  const order = () => page.locator('[data-block]').evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.block)), seen = new Set<string>()
  for (const v of ['start', 'focus', 'create', 'admin', 'study', 'catchup', 'sort', 'slow', 'reflect', 'plan']) { await intend(page, v); await expect(page.getByText(/^Showing/)).toBeVisible(); const o = await order(); seen.add(o.join()); expect(o).toContain('due'); expect(o).toContain('anchors'); await expect(page.getByText('Pay electricity').first()).toBeVisible(); await expect(page.getByText('Return the book').first()).toBeVisible() }
  expect(seen.size).toBeGreaterThan(4)
  await page.getByRole('button', { name: 'I’m stuck' }).click(); await page.getByRole('button', { name: /Survival mode/ }).click(); await expect(page.getByText('Survival mode', { exact: true })).toBeVisible(); await expect(page.getByText('Pay electricity').first()).toBeVisible(); await expect(page.getByText('Essay slides').first()).toBeVisible()
  await page.getByRole('button', { name: 'Eat something' }).click(); await expect(page.getByRole('button', { name: 'Eat something' })).toHaveAttribute('aria-pressed', 'true')
})

test('free time, and sorting a long list', async ({ page }) => {
  await begin(page); await inbox(page); await page.getByLabel('Add to your Inbox').fill('Water plants\nLearn robotics'); await page.getByRole('button', { name: 'Save' }).click(); await expect(page.getByText('Learn robotics')).toBeVisible(); await tab(page, 'Today')
  await adjust(page); await page.getByText('What today is for').click(); await page.getByRole('button', { name: '20 min', exact: true }).click(); await shut(page); await expect(page.getByRole('heading', { name: 'Fits in 20 minutes' })).toBeVisible(); await page.reload(); await expect(page.getByRole('heading', { name: 'Fits in 20 minutes' })).toBeVisible()
  await adjust(page); await page.getByText('What today is for').click(); await page.getByRole('button', { name: 'Not set', exact: true }).click(); await page.getByLabel('Today I want to').selectOption('sort'); await shut(page)
  const card = page.getByRole('region', { name: 'Does this still matter?' }); await expect(card.getByText('Water plants')).toBeVisible(); await card.getByRole('button', { name: 'Delete it' }).click(); await expect(card.getByText('Learn robotics')).toBeVisible(); await undo(page); await expect(card.getByText('Water plants')).toBeVisible()
  await card.getByRole('button', { name: 'Yes, later' }).evaluate((b: HTMLElement) => { b.click(); b.click() }); await expect(card.getByText('The last one')).toBeVisible(); await card.getByRole('button', { name: 'Yes, today' }).click(); await expect(card.getByText('Nothing left to sort.')).toBeVisible(); await expect(page.getByTestId('next-card')).toContainText('Learn robotics')
})

const assignment = async (page: Page, title: string, days: number) => {
  await tab(page, 'Today'); await intend(page, 'study'); await page.getByRole('button', { name: 'Add an assignment' }).click(); await page.getByLabel('What is it?').fill(title); await page.getByLabel('When is it due?').fill(inDays(days))
  await page.getByLabel('Which course?').selectOption('new'); await page.getByLabel('Name of the course').fill('Research methods'); await page.getByRole('button', { name: 'Add it' }).click(); await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
test('study: assignment, steps, rubric, session, note, and all of it after a reload', async ({ page }) => {
  await begin(page); await assignment(page, 'Methods essay', 6); await expect(page.getByText(/Spread from today to/)).toBeVisible(); await page.getByRole('button', { name: 'Use these steps' }).click(); await expect(page.getByRole('dialog').getByText('0 of 8 steps')).toBeVisible()
  await page.getByText('What it must include', { exact: true }).click(); await page.getByLabel('Paste the brief or the marking criteria').fill('Welcome.\n- Compare two methods\n- Use APA style'); await page.getByRole('button', { name: 'Find what it asks for' }).click(); await page.getByRole('button', { name: 'Add to the list' }).click()
  await page.getByRole('checkbox', { name: 'Use APA style' }).click(); await expect(page.getByRole('checkbox', { name: 'Use APA style' })).toBeChecked(); await expect(page.getByText('(1 of 2 covered)')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: /^Start \d+ min/ }).click(); await expect(page.getByRole('timer')).toBeVisible(); await page.getByRole('button', { name: 'Stop here' }).click()
  await page.getByRole('button', { name: /^Part of it/ }).click(); await page.getByLabel('Leave a note for next time').fill('Underlined page 1, page 2 is next'); await page.getByRole('button', { name: 'Save and go back to Today' }).click(); await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible(); await tab(page, 'Now')
  await page.reload(); await expect(page.getByText('Underlined page 1, page 2 is next')).toBeVisible(); await tab(page, 'Today')
  await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Methods essay')).toBeVisible(); const study = page.getByRole('region', { name: 'Study' }); await expect(study.getByText('Underlined page 1, page 2 is next')).toBeVisible()
  for (const v of ['timeline', 'single', 'cards']) { await page.getByLabel('Show study as').selectOption(v); await expect(page.locator(`[data-block=study][data-variant=${v}]`)).toBeVisible(); await expect(study.getByText('Methods essay')).toBeVisible() }
  await adjust(page); await page.getByRole('button', { name: 'Misty' }).click(); await shut(page); await expect(page.locator('[data-block=study][data-variant=single]')).toBeVisible(); await expect(page.getByRole('region', { name: 'Coming up' }).getByText('Methods essay')).toBeVisible()
  await study.getByRole('button', { name: /^Methods essay/ }).click(); await page.getByRole('button', { name: 'Handed in' }).click(); await expect(page.getByRole('region', { name: 'Coming up' })).toHaveCount(0); await undo(page); await expect(page.getByRole('region', { name: 'Coming up' })).toBeVisible()
})

test('a week away: the rest can be spread again', async ({ page }) => {
  await page.clock.install(); await begin(page); await assignment(page, 'Long report', 30); await page.getByRole('button', { name: 'Use these steps' }).click(); await page.getByRole('button', { name: 'Close' }).click()
  await page.clock.setFixedTime(Date.now() + 9 * 86_400_000); await page.reload(); await expect(page.getByRole('heading', { name: 'Good to see you' })).toBeVisible(); await page.getByRole('button', { name: 'Skip' }).click(); await intend(page, 'catchup')
  await page.getByRole('button', { name: 'Spread the rest from today' }).click(); await expect(page.getByText('The rest is spread out again')).toBeVisible(); await expect(page.getByRole('button', { name: 'Spread the rest from today' })).toHaveCount(0)
})

test('calendar: weekly class, deadline, month view and search', async ({ page }) => {
  await begin(page); await assignment(page, 'Methods essay', 3); await page.getByRole('button', { name: 'Close' }).click(); await tab(page, 'Plan')
  await page.getByRole('button', { name: /^Add on/ }).first().click(); await page.getByLabel('What is it?').fill('Statistics lecture'); await page.getByLabel('Which day?').fill(inDays(0)); await page.getByLabel('From').fill('09:00'); await page.getByLabel('To', { exact: true }).fill('08:00'); await expect(page.getByText('The end is before the start.')).toBeVisible(); await page.getByLabel('To', { exact: true }).fill('11:00'); await page.getByRole('button', { name: 'Every week' }).click(); await page.getByRole('button', { name: 'Add it' }).click()
  await expect(page.getByText('Statistics lecture')).toBeVisible(); await page.getByRole('button', { name: 'Week after' }).click(); await expect(page.getByText('Statistics lecture')).toBeVisible(); await page.getByRole('button', { name: 'Month', exact: true }).click(); await expect(page.getByRole('button', { name: 'Month after' })).toBeVisible(); await page.waitForTimeout(150); await page.reload(); await expect(page.getByRole('button', { name: /, today, 1 thing/ })).toBeVisible()
  await page.getByRole('button', { name: 'Search' }).click(); await page.getByLabel('Find anything you saved').fill('essay'); await page.getByRole('button', { name: /Methods essay/ }).click(); await expect(page.getByRole('heading', { name: 'Break it into steps' })).toBeVisible(); await page.getByRole('button', { name: 'Close' }).click()
  await tab(page, 'Today'); await expect(page.getByRole('main').getByText('Statistics lecture').first()).toBeVisible()
})

test('pin, lock, look and history survive a reload', async ({ page }) => {
  await begin(page); await settings(page, 'today'); await page.getByRole('switch', { name: 'Latest thoughts' }).click(); await expect(page.getByRole('switch', { name: 'Latest thoughts' })).toHaveAttribute('aria-checked', 'true'); await page.getByRole('switch', { name: 'Lock this layout' }).click(); await expect(page.getByRole('switch', { name: 'Lock this layout' })).toHaveAttribute('aria-checked', 'true')
  await settings(page, 'look'); await page.getByRole('button', { name: 'Sage' }).click(); await page.getByRole('button', { name: 'Dark', exact: true }).click(); await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark'); await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'mint')
  await tab(page, 'Today'); await expect(page.locator('[data-block=ideas]')).toBeVisible(); await intend(page, 'create'); await expect(page.getByText('Showing the layout you locked')).toBeVisible(); await expect(page.locator('[data-block=capture]')).toHaveCount(0)
  await settings(page, 'help'); await page.getByText('What has changed').click(); await expect(page.getByText('You locked the layout')).toBeVisible()
})

test('I’m stuck always ends in something small', async ({ page }) => {
  await begin(page); const stuck = async (name: string | RegExp) => { await page.getByRole('button', { name: 'I’m stuck' }).click(); await page.getByRole('button', { name }).click() }
  await stuck(/My head is full/); await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill('Clean the kitchen'); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0)
  await stuck(/Make it smaller/); await expect(page.getByRole('button', { name: 'I did it' })).toBeVisible(); await page.getByRole('link', { name: 'Back to Today' }).click()
  for (const w of [/Pick one for me/, /afraid of getting it wrong/, /It’s boring/]) { await stuck(w); await expect(page.getByRole('button', { name: 'Begin this one' })).toBeVisible(); await shut(page) }
  await stuck(/Work beside someone/); await expect(page.getByText(/keep me company/)).toBeVisible(); await shut(page)
  await stuck(/I need a rest/); await page.getByRole('button', { name: 'Make room for just one thing' }).click(); await expect(page.getByText('room for 1')).toBeVisible()
})

test('Reset: one by one, by button and swipe, with undo; then all at once, and nothing is lost', async ({ page }) => {
  await begin(page); for (const t of ['One', 'Two', 'Three']) await anchor(page, t); await due(page, 'Pay rent'); await page.goto('/#reset'); await expect(page.getByRole('region', { name: 'These stay put' })).toContainText('Pay rent')
  await page.getByRole('button', { name: 'Go through them one by one' }).click(); const card = page.getByTestId('reset-card'); await expect(card).toContainText('One'); await expect(page.getByText('1 of 3')).toBeVisible(); await page.getByRole('button', { name: /^Choose a new day/ }).click(); await page.getByRole('button', { name: /^Tomorrow room for/ }).click(); await expect(card).toContainText('Two'); await expect(page.getByText('2 of 3')).toBeVisible(); await undo(page); await expect(card).toContainText('One')
  const b = (await card.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 150, y, { steps: 6 }); await page.mouse.up(); await expect(card).toContainText('Two')
  await page.getByRole('button', { name: 'Keep it for today' }).click(); await expect(card).toContainText('Three'); await page.getByRole('link', { name: 'Back to Bloom Reset' }).click(); await page.getByRole('button', { name: /^Clear 2 tasks/ }).click(); await expect(page.getByText(/Today is clear/)).toBeVisible(); await expect(page.getByText('Pay rent').last()).toBeVisible(); await inbox(page); for (const t of ['One', 'Two', 'Three', 'Pay rent']) await expect(page.getByRole('button', { name: new RegExp(`^${t}`) })).toBeVisible()
})
test('Reset: archive, hand over and make smaller; a deadline asks once more', async ({ page }) => {
  await begin(page); for (const t of ['Clean the kitchen', 'Return the parcel', 'Sort old photos', 'Pay the water bill']) { await anchor(page, t) }
  await inbox(page); await page.getByRole('main').getByRole('button', { name: /Pay the water bill/ }).click(); await page.getByLabel('Must it be done by a day?').fill(inDays(2)); await shut(page); await page.goto('/#reset'); await page.getByRole('button', { name: 'Go through them one by one' }).click()
  const card = page.getByTestId('reset-card'); await expect(card).toContainText('Clean the kitchen'); await page.getByRole('button', { name: /^Make it smaller/ }).click(); await expect(page.getByRole('heading', { name: 'One tiny step' })).toBeVisible(); await page.goto('/#reset/sort')
  await page.getByRole('button', { name: 'Keep it for today' }).click(); await expect(card).toContainText('Return the parcel'); await page.getByRole('button', { name: /^Ask for help/ }).click(); await expect(page.getByLabel('A message to send')).toHaveValue(/Return the parcel/); await page.getByLabel('Who has it now?').fill('Sam'); await page.getByRole('button', { name: 'They have it' }).click()
  if (await card.getByText('Clean the kitchen').isVisible()) await page.getByRole('button', { name: 'Keep it for today' }).click()
  await expect(card).toContainText('Sort old photos'); await page.getByRole('button', { name: /^Archive it/ }).click(); await expect(card).toContainText('Pay the water bill'); await page.getByRole('button', { name: /^Archive it/ }).click(); await expect(page.getByRole('main').getByRole('alert')).toContainText('Due'); await page.getByRole('button', { name: 'Leave it', exact: true }).click(); await expect(card).toContainText('Pay the water bill')
  await tab(page, 'My Life').catch(() => {}); await page.goto('/#life/archive'); await expect(page.getByText('Sort old photos')).toBeVisible(); await page.getByRole('button', { name: 'Bring back Sort old photos' }).click(); await expect(page.getByText('Nothing here.')).toBeVisible()
  await inbox(page); await expect(page.getByRole('button', { name: /^Return the parcel.*With Sam/ })).toBeVisible(); await expect(page.getByRole('button', { name: /^Sort old photos/ })).toBeVisible(); await page.getByRole('button', { name: /^Return the parcel/ }).click(); await page.getByRole('button', { name: 'I’ll do it myself' }).click(); await expect(page.getByText('With Sam')).toHaveCount(0)
})

test('a task can be deleted from a list and from itself, and erasing everything asks first', async ({ page }) => {
  await begin(page); await inbox(page); for (const t of ['One', 'Two', 'Three']) { await page.getByLabel('Add to your Inbox').fill(t); await page.getByRole('button', { name: 'Save', exact: true }).click(); await expect(page.getByLabel('Add to your Inbox')).toHaveValue('') }
  await page.getByRole('button', { name: 'Edit Inbox' }).click(); await page.getByRole('button', { name: 'Delete One' }).click(); await expect(page.getByRole('button', { name: 'Delete One' })).toHaveCount(0); await undo(page); await page.getByRole('button', { name: 'Delete One' }).click(); await page.getByRole('button', { name: 'Finish editing Inbox' }).click()
  await page.getByRole('button', { name: /^Two/ }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await page.reload(); await expect(page.getByRole('button', { name: /^Three/ })).toBeVisible(); await expect(page.getByRole('button', { name: /^Two|^One/ })).toHaveCount(0)
  await settings(page, 'data'); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.getByRole('button', { name: 'Keep everything' }).click(); await page.getByRole('button', { name: 'Erase everything' }).click(); await page.getByRole('button', { name: 'Yes, erase everything' }).click(); await expect(page.getByRole('button', { name: 'Not sure yet' })).toBeVisible()
})

test('crisis wording shows support and is not saved', async ({ page }) => {
  await begin(page); await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill('I want to end my life'); await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Find a helpline in your country' })).toBeVisible(); await page.getByRole('button', { name: 'Close' }).last().click(); await page.goto('/#life/inbox'); await page.reload(); await expect(page.getByText('Empty. What you save with + lands here.')).toBeVisible()
})

test('opens and saves with no internet', async ({ page, context }) => {
  await begin(page, { choice: 'Money' }); await page.evaluate(() => navigator.serviceWorker.ready); await expect.poll(() => page.evaluate(async () => (await (await caches.open('bloom-app')).match('/')) !== undefined)).toBe(true)
  await context.setOffline(true); await page.reload(); await anchor(page, 'Offline task'); await page.reload(); await expect(page.getByText('Offline task').first()).toBeVisible()
  expect(await page.evaluate(() => document.fonts.load('600 20px "Lexend Variable"').then((f) => f.length))).toBeGreaterThan(0)
  await tab(page, 'My Life'); await expect(page.getByRole('button', { name: /^Money(?!:)/ })).toBeVisible()
})

for (const [name, dark, width] of [['phone, light', false, 390], ['phone, dark', true, 390], ['small phone', false, 320], ['desktop', false, 1280]] as const) test(`accessible and nothing cut off: ${name}`, async ({ page }) => {
  test.setTimeout(120_000); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width, height: 844 }); const shot = name.replace(/\W+/g, '-')
  const check = async (where: string) => {
    await page.addStyleTag({ content: 'dialog > [role=status] { display: none }' }); await page.waitForTimeout(150)
    const bad = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations; expect.soft(bad.map((v) => `${where}: ${v.id} ${v.nodes[0]?.html.slice(0, 200)} ${v.nodes[0]?.failureSummary}`)).toEqual([])
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} scrolls sideways`).toBe(true)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${shot}-${where}.png` })
  }
  await page.goto('/'); await check('welcome'); await page.getByRole('button', { name: 'Learning' }).click(); await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible(); if (dark) { await settings(page, 'look'); await page.getByRole('button', { name: 'Dark', exact: true }).click(); await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark'); await tab(page, 'Today') }
  await due(page, 'Pay the electricity bill'); await check('first'); await page.getByRole('button', { name: 'Add body and attention' }).click(); await page.getByRole('button', { name: 'Okay', exact: true }).click(); await check('checkin'); await page.getByRole('button', { name: 'That’s me today' }).click()
  await anchor(page, 'Clean the kitchen'); await anchor(page, 'Reply to Amina'); await anchor(page, 'Water the plants'); await page.getByRole('button', { name: 'Finish Reply to Amina' }).click(); await page.getByText(/^If there’s time/).click(); await check('today')
  await page.getByRole('button', { name: 'Begin with the tiny step' }).click(); await check('step'); await page.getByRole('button', { name: 'I did it' }).click(); await check('began'); await page.getByRole('button', { name: 'Work on it with a timer' }).click(); await expect(page.getByRole('timer')).toBeVisible(); await check('now'); await page.getByRole('button', { name: 'Break' }).click(); await check('rest'); await page.getByRole('button', { name: '5 min', exact: true }).click(); await page.getByRole('button', { name: 'Back to it' }).click(); await page.getByRole('button', { name: 'Stop here' }).click(); await page.getByRole('button', { name: /^Part of it/ }).click(); await expect(page.getByLabel('Leave a note for next time')).toBeVisible(); await check('finish'); await page.getByRole('button', { name: 'Back to Today' }).click()
  await page.getByRole('button', { name: 'Capture' }).click(); await page.getByRole('button', { name: 'Idea' }).click(); await check('capture'); await shut(page); await page.getByRole('button', { name: 'I’m stuck' }).click(); await check('stuck'); await page.getByRole('button', { name: /Pick one/ }).click(); await check('stuck-pick'); await shut(page)
  await tab(page, 'My Life'); await check('life'); await inbox(page); await check('inbox'); await page.goto('/#life/sort'); await check('sort'); await page.goto('/#reset'); await check('reset'); await page.getByRole('button', { name: 'Go through them one by one' }).click(); await page.getByRole('button', { name: /^Choose a new day/ }).click(); await check('reset-sort'); await page.getByRole('button', { name: /^Ask for help/ }).click(); await check('reset-help')
  for (const g of ['look', 'today', 'spaces', 'timer', 'music', 'help', 'data', 'about']) { await settings(page, g); await check(`settings-${g}`) }
  await tab(page, 'Today'); await assignment(page, 'Research methods essay', 6); await check('assignment-new'); await page.getByRole('button', { name: 'Use these steps' }).click(); await check('assignment'); await shut(page); await check('study'); await page.getByLabel('Show study as').selectOption('timeline'); await check('study-timeline')
  await tab(page, 'Plan'); for (const v of ['Day', 'Week', 'Month', 'Year']) { await page.getByRole('button', { name: v, exact: true }).click(); await check(`plan-${v}`) } await page.getByRole('button', { name: 'Day', exact: true }).click(); await page.getByRole('button', { name: /^Add on/ }).first().click(); await check('event'); await shut(page)
  await page.getByRole('button', { name: 'Search' }).click(); await page.getByLabel('Find anything you saved').fill('essay'); await check('search'); await shut(page); await tab(page, 'My Life'); await page.getByRole('button', { name: /^Learning/ }).click(); await page.getByRole('button', { name: 'Certificates', exact: true }).click(); await check('learning-certificates'); await page.getByRole('button', { name: 'Academic', exact: true }).click(); await check('learning-academic'); await page.getByRole('button', { name: 'Notes', exact: true }).click(); await check('learning-notes'); await page.goto('/#life/home'); await check('home-next'); await page.goto('/#life/journal'); await check('journal')
})
