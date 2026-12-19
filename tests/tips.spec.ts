import { test, expect, type Page } from '@playwright/test'

// First-time tips (src/npc/tips.ts): nothing on a quiet morning at the market.
// With Settings → Tips Off the first evening (reached with the developer time
// skip) passes without one; turned On again, the night tip shows, because a
// tip held back is not spent. Fails on any page or console error.
async function settings(page: Page, run: (sheet: ReturnType<Page['locator']>) => Promise<void>) {
  const menu = page.locator('#menu')
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Settings' }).click()
  await run(menu.locator('.settings'))
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
}
const play = async (page: Page, steps = 15) => {
  for (let i = 0; i < steps; i++) await page.clock.fastForward(200)
}

test('the first night brings a tip, and Tips Off holds it back', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/?dev#market')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  const tip = page.locator('#tip')
  await play(page)
  await expect(tip).toBeHidden()

  // Tips off, then on to the evening: 07:45 + 13 hours.
  await settings(page, async (sheet) => {
    await sheet.getByRole('group', { name: 'Tips' }).getByRole('button', { name: 'Off' }).click()
    const developer = sheet.locator('.settings-developer')
    for (const step of ['+6 hours', '+6 hours', '+1 hour']) await developer.getByRole('button', { name: step }).click()
  })
  await play(page)
  await expect(tip).toBeHidden()

  await settings(page, (sheet) => sheet.getByRole('group', { name: 'Tips' }).getByRole('button', { name: 'On' }).click())
  await play(page)
  await expect(tip).toBeVisible()
  await expect(tip).toContainText('Night falls')
  expect(errors).toEqual([])
})
