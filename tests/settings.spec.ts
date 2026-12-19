import { test, expect } from '@playwright/test'

// Settings from the main menu: a larger interface, captions, and the journal
// moved from L to O. The choices outlast a reload; in the game O opens the
// journal and L no longer does. Fails on any page or console error.
test('settings change the interface size, captions and keys, and are kept', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/#market')
  const menu = page.locator('#menu')
  await menu.getByRole('button', { name: 'Settings' }).click()
  const sheet = menu.locator('.settings')
  await expect(sheet.locator('h2')).toHaveText('Comfort and keys')

  await sheet.getByRole('button', { name: '130%' }).click()
  await expect(sheet.getByRole('button', { name: '130%' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-scale'))).toBe('1.3')
  await sheet.getByRole('group', { name: 'Captions for sounds' }).getByRole('button', { name: 'On' }).click()

  const journalKey = sheet.getByRole('button', { name: /^Journal: L\. Change$/ })
  await journalKey.click()
  await expect(sheet.locator('.listening')).toHaveText('Press a key')
  await page.keyboard.press('o')
  await expect(sheet.getByRole('button', { name: /^Journal: O\. Change$/ })).toHaveClass(/changed-key/)

  await page.keyboard.press('Escape')
  await expect(menu.getByRole('button', { name: 'New Game' })).toBeVisible()
  await page.reload()
  await menu.getByRole('button', { name: 'Settings' }).click()
  await expect(sheet.getByRole('button', { name: /^Journal: O\. Change$/ })).toBeVisible()
  await expect(sheet.getByRole('button', { name: '130%' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: /^Back ?Esc$/ }).click()

  await menu.getByRole('button', { name: 'New Game' }).click()
  await expect(menu).toBeHidden()
  await page.clock.fastForward(200)
  await page.keyboard.press('KeyL')
  await page.clock.fastForward(100)
  await expect(page.locator('#journal')).toBeHidden()
  await page.keyboard.press('KeyO')
  await expect(page.locator('#journal')).toBeVisible()
  await page.keyboard.press('KeyO')
  await expect(page.locator('#journal')).toBeHidden()
  expect(errors).toEqual([])
})
