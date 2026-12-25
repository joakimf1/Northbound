import { test, expect } from '@playwright/test'

test('the slab, the ladder and the return to daylight', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setViewportSize({ width: 640, height: 400 })
  await page.addInitScript(() => {
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  await page.goto('/#fox-howe')
  await page.getByRole('button', { name: 'New Game' }).click()
  const prompt = page.locator('#road-work')
  async function check(text: string) {
    await page.clock.fastForward(200)
    await expect(prompt).toContainText(text)
  }
  await check('Lift the root-bound slab')
  await page.keyboard.press('n')
  await check('Descend into Fox Howe')
  await prompt.click()
  await check('Climb out at Fox Howe')
  await page.keyboard.press('n')
  await check('Descend into Fox Howe')
  expect(errors).toEqual([])
})
