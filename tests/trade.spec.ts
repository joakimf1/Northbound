import { test, expect, type Page } from '@playwright/test'

// Trade and the journal in the real page. The walk to a trader depends on
// frame timing under software WebGL, so the test opens trade the way the
// trader's "trade" topic does (the northbound:trade event; the dialogue side
// is covered by tests/dialogue.test.ts). Fails on any page or console error.
async function start(page: Page, tap = false) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/#market')
  const newGame = page.getByRole('button', { name: 'New Game' })
  if (tap) await newGame.tap()
  else await newGame.click()
  await expect(page.locator('#menu')).toBeHidden()
  await page.clock.fastForward(200)
  return errors
}

const openTrade = (page: Page, speaker: string) =>
  page.evaluate(
    (id) => window.dispatchEvent(new CustomEvent('northbound:trade', { detail: { speaker: id } })),
    speaker,
  )

test('trading with Asmund moves silver and prices, and the journal opens', async ({ page }) => {
  const errors = await start(page)
  await openTrade(page, 'ravnhavn:npc/merchant')
  const panel = page.locator('#trade-panel')
  await expect(panel).toBeVisible()
  await expect(panel.locator('h2')).toContainText('Asmund')
  const carry = panel.locator('.trade-purse dd').first()
  await expect(carry).toHaveText('0')
  await expect(panel.locator('.trade-purse')).toHaveAttribute('aria-label', /You carry 0 silver\. Asmund can pay \d+ silver\./)
  const salt = panel.locator('.trade-item', { hasText: 'Sack of salt' })
  await expect(salt.getByRole('button', { name: 'Buy 1' })).toBeDisabled()

  const fish = panel.locator('.trade-item', { hasText: 'Dried fish' }).first()
  await expect(fish).toContainText('you have 4')
  await fish.getByRole('button', { name: 'Sell 1' }).click()
  await expect(panel.locator('.trade-note')).toHaveText(/^Sold dried fish ×1 for \d+ silver\.$/)
  await expect(fish).toContainText('you have 3')
  await expect(carry).not.toHaveText('0')

  const seed = panel.locator('.trade-item', { hasText: 'Seed barley' })
  await seed.getByRole('button', { name: 'Buy 1' }).click()
  await expect(panel.locator('.trade-note')).toHaveText(/^Bought seed barley ×1 for \d+ silver\.$/)
  await expect(seed).toContainText('5 in stock')

  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await page.keyboard.press('KeyL')
  const journal = page.locator('#journal')
  await expect(journal).toBeVisible()
  await expect(journal.locator('h2')).toHaveText('Day 1 of Spring')
  await expect(journal).toContainText('Year 1')
  await expect(journal).toContainText('Skills')
  await page.keyboard.press('KeyL')
  await expect(journal).toBeHidden()
  // Someone who does not trade opens nothing.
  await openTrade(page, 'ravnhavn:npc/wise-woman')
  await expect(panel).toBeHidden()
  expect(errors).toEqual([])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('the trade panel and the journal fit the screen', async ({ page }) => {
    const errors = await start(page, true)
    await openTrade(page, 'ravnhavn:npc/shipwright')
    const panel = page.locator('#trade-panel')
    await expect(panel).toBeVisible()
    const box = (await panel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    await panel.getByRole('button', { name: 'Leave' }).tap()
    await expect(panel).toBeHidden()
    await page.locator('#touch').getByRole('button', { name: 'Journal', exact: true }).tap()
    await expect(page.locator('#journal')).toBeVisible()
    const journal = (await page.locator('#journal').boundingBox())!
    expect(journal.x + journal.width).toBeLessThanOrEqual(390)
    expect(errors).toEqual([])
  })
})
