import { test, expect, type Page } from '@playwright/test'

// Developer tools (src/dev/tools.ts) with ?dev in the address: not in the
// main menu's Settings, but in the pause menu's. Silver reaches the journal,
// flight turns on there and lands with O in play, speed and immortality stay
// set, and Travel closes the menu at East Landing. Fails on any page or
// console error.
const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

test('the developer section gives silver, flies and travels', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/?dev#market')
  const menu = page.locator('#menu')
  const sheet = menu.locator('.settings')
  const developer = sheet.locator('.settings-developer')

  // The main menu's Settings has no Developer section: there is no game yet.
  await menu.getByRole('button', { name: 'Settings' }).click()
  await expect(sheet.locator('h2')).toHaveText('Comfort and keys')
  await expect(developer).toHaveCount(0)
  await sheet.getByRole('button', { name: /^Back ?Esc$/ }).click()
  await menu.getByRole('button', { name: 'New Game' }).click()
  await expect(menu).toBeHidden()
  await page.clock.fastForward(200)

  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Settings' }).click()
  await expect(developer.locator('h3')).toHaveText('Developer')
  await developer.getByRole('button', { name: '+1,000' }).click()
  await expect(developer.getByRole('status')).toHaveText(/^1000 .+\.$/)
  // Typing a count does not close the menu or move the traveller.
  await developer.getByRole('spinbutton', { name: 'How many' }).fill('3')
  await developer.getByRole('combobox', { name: 'Item' }).selectOption('northbound:arrow')
  await developer.getByRole('button', { name: 'Give', exact: true }).click()
  await expect(developer.getByRole('status')).toHaveText(/^3 /)
  const flight = developer.getByRole('button', { name: 'Flight' })
  await expect(flight).toHaveText('Off')
  await flight.click()
  await expect(flight).toHaveAttribute('aria-pressed', 'true')
  await expect(flight).toHaveText('On')
  await developer.getByRole('button', { name: 'Speed ×3' }).click()
  await expect(developer.getByRole('button', { name: 'Speed ×3' })).toHaveAttribute('aria-pressed', 'true')
  await expect(developer.getByRole('button', { name: 'Speed ×1', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(developer.getByRole('status')).toHaveText('Walking and flying ×3.')
  const immortal = developer.getByRole('button', { name: 'Immortal' })
  await immortal.click()
  await expect(immortal).toHaveAttribute('aria-pressed', 'true')
  await expect(developer.getByRole('status')).toHaveText(/^Immortal: /)
  await developer.getByRole('combobox', { name: 'Place' }).selectOption('east-landing')
  await developer.getByRole('button', { name: 'Go' }).click()
  await expect(menu).toBeHidden()
  await expect(page.locator('body > header h1')).toHaveText('East Landing')

  // O lands without a word, and says on the way up which keys fly.
  await page.keyboard.press('KeyO')
  await page.keyboard.press('KeyO')
  await expect.poll(() => toast(page)).toMatch(/^Space Up.*O Land$/)
  await page.keyboard.press('KeyO')

  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toBeVisible()
  await expect(page.locator('#journal .ledger-purses .coin').first()).toHaveText(/^\d{4,}$/)
  // The settings outlast closing the menu.
  await page.keyboard.press('KeyL')
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Settings' }).click()
  await expect(developer.getByRole('button', { name: 'Speed ×3' })).toHaveAttribute('aria-pressed', 'true')
  await expect(developer.getByRole('button', { name: 'Immortal' })).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})
