import { test, expect, type Page } from '@playwright/test'

// The first day (src/npc/first-day.ts) from a plain start: the arrival card,
// Esc held back while it is open, the objective line under the compass, the
// journal's Now, the setting that hides the line, and the guide skipped from
// the card. Fails on any page or console error.
async function begin(page: Page) {
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
}

test('a new player comes ashore with a letter and a first step', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await begin(page)
  const card = page.getByRole('dialog', { name: 'Ravnhavn, in Hrafnfjord' })
  await expect(card).toBeVisible()
  await expect(card).toContainText('letter from your kinsman Ragnar')
  // Esc does not open the menu over the card.
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeHidden()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Step ashore' }).click()
  await expect(card).toBeHidden()
  await page.clock.fastForward(300)

  const line = page.locator('#objective')
  await expect(line).toBeVisible()
  await expect(line).toContainText('1 of 5')
  await expect(line).toContainText('Ask Ulf')

  await page.keyboard.press('KeyL')
  const journal = page.locator('#journal')
  await expect(journal).toBeVisible()
  await expect(journal.locator('.journal-now-step')).toHaveText(/^First day · step 1 of 5 · Ask Ulf/)
  // The line steps aside while a panel is open.
  await page.clock.fastForward(200)
  await expect(line).toBeHidden()
  await page.keyboard.press('KeyL')
  await page.keyboard.press('KeyI')
  await page.keyboard.press('KeyB')
  await expect(page.getByText('Ragnar’s letter to Hallvard').first()).toBeAttached()
  await page.keyboard.press('KeyI')

  // Settings → Objective line Off hides it.
  await page.keyboard.press('Escape')
  const menu = page.locator('#menu')
  await menu.getByRole('button', { name: 'Settings' }).click()
  const sheet = menu.locator('.settings')
  await sheet.getByRole('group', { name: 'Objective line' }).getByRole('button', { name: 'Off' }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await page.clock.fastForward(300)
  await expect(line).toBeHidden()
  expect(errors).toEqual([])
})

test('the arrival card asks who you were, and the choice comes ashore with you', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await begin(page)
  const past = page.getByRole('group', { name: 'Before you came north, you were' })
  await expect(past).toBeVisible()
  await expect(past.getByRole('radio')).toHaveCount(3)
  await expect(past.getByRole('radio', { name: /Farmhand/ })).toBeChecked()
  await past.getByRole('radio', { name: /Trader’s runner/ }).check()
  await page.getByRole('button', { name: 'Step ashore' }).click()
  await page.clock.fastForward(300)
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal .ledger-purses .coin').first()).toHaveText('15')
  expect(errors).toEqual([])
})

test('the guide can be skipped from the arrival card', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await begin(page)
  await page.getByRole('button', { name: 'I know Ravnhavn: no guide' }).click()
  await page.clock.fastForward(300)
  await expect(page.locator('#objective')).toBeHidden()
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toBeVisible()
  await expect(page.locator('#journal .journal-now-step')).toHaveCount(0)
  expect(errors).toEqual([])
})
