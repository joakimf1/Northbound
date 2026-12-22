import { test, expect, type Page } from '@playwright/test'

// A sparring bout with Brand in Ravnhavn's yard: draw the seax, accept the
// challenge, guard and stab until a touch lands either way, then sheathe to
// end the bout. Fails on any page or console error.
test('a sparring bout runs without errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  const toasts: string[] = []
  const frames = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      await page.clock.fastForward(100)
      const text = await toast(page)
      if (text && text !== toasts.at(-1)) toasts.push(text)
    }
  }
  await page.goto('/#yard')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await frames(3)
  // Equip the seax from the starting pack, then draw it beside Brand.
  await page.keyboard.press('i')
  await page.keyboard.press('b')
  await page.locator('.slot[title="Seax"]').dblclick()
  await page.keyboard.press('i')
  await frames(2)
  await page.mouse.move(540, 340)
  await page.keyboard.press('x')
  await frames(12)
  expect(toasts.join(' | ')).toContain('Three touches wins')
  await expect(page.locator('#bout')).toBeVisible()
  // Guard a moment, then stab a few times.
  await page.mouse.down({ button: 'right' })
  await frames(10)
  await page.mouse.up({ button: 'right' })
  for (let i = 0; i < 4; i++) {
    // Z stabs as well as a click.
    if (i % 2) await page.keyboard.press('z')
    else await page.mouse.click(540, 340)
    await frames(3)
    await expect(page.locator('.stroke-string')).toBeVisible()
    await frames(11)
    if (toasts.some((t) => /Touch!|touches you/.test(t))) break
  }
  expect(toasts.join(' | ')).toMatch(/Touch!|touches you/)
  await expect(page.locator('#bout')).toContainText('●')
  // Sheathing ends the bout. X is ignored while a stab is still playing or
  // the player reels from a touch, and Brand's moves are random, so press it
  // again if the blade stayed out.
  for (let i = 0; i < 3 && (await page.locator('#bout').isVisible()); i++) {
    await frames(15)
    await page.keyboard.press('x')
    await frames(20)
  }
  await expect(page.locator('#bout')).toBeHidden()
  expect(errors).toEqual([])
})

async function toast(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })
}
