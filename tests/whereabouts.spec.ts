import { test, expect, type Page } from '@playwright/test'

// "Where can I find…?" (src/npc/whereabouts.ts) on the local map: on the
// first day the map rings Ulf, the first step, and says how to hear of
// people; once everyone is met (the developer shortcut stands in for ten
// conversations) each is on the sheet and in a row of names that sets the
// compass to follow them. Fails on any page or console error.
async function developer(page: Page, action: string) {
  const menu = page.locator('#menu')
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Settings' }).click()
  await menu.locator('.settings-developer').getByRole('button', { name: action }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
}

test('the map shows the next step, the people you know and whom you follow', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/?dev')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await page.getByRole('button', { name: 'Step ashore' }).click()
  await page.clock.fastForward(300)

  const map = page.locator('#local-map')
  const people = map.locator('.map-people')
  await page.keyboard.press('KeyM')
  await expect(map).toBeVisible()
  await expect(map.locator('canvas').first()).toHaveAttribute('aria-label', /Gathering place/)
  await expect(map).toContainText('Red ring · Ulf: your next step.')
  await expect(map).toContainText('Who else should I know here?')
  await expect(people).toBeHidden()
  await page.keyboard.press('KeyM')
  await expect(map).toBeHidden()

  await developer(page, 'Meet everyone')
  await page.keyboard.press('KeyM')
  await expect(people).toBeVisible()
  await expect(people.getByRole('button')).toHaveCount(10)
  await people.locator('summary').click()
  await expect(people.locator('.map-names')).toBeHidden()
  await people.locator('summary').click()
  const torstein = people.getByRole('button', { name: 'Torstein' })
  await expect(torstein).toHaveAttribute('aria-pressed', 'false')
  await torstein.click()
  await expect(torstein).toHaveAttribute('aria-pressed', 'true')
  await expect(map).toContainText('Following Torstein.')
  // The sheet, the names and the close button all fit a 720-pixel screen.
  await expect(map.getByRole('button', { name: 'Close map (M)' })).toBeInViewport()
  await torstein.click()
  await expect(torstein).toHaveAttribute('aria-pressed', 'false')
  await expect(map).not.toContainText('Following')
  await page.keyboard.press('KeyM')
  await expect(map).toBeHidden()

  await page.keyboard.press('KeyL')
  const journal = page.locator('#journal')
  await expect(journal.locator('.journal-person')).toHaveCount(10)
  await expect(journal.locator('.journal-person.heard')).toHaveCount(0)
  expect(errors).toEqual([])
})
