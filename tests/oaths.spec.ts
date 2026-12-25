import { test, expect } from '@playwright/test'

test('a sword can hit the troll after accepting and the player can disengage', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setViewportSize({ width: 760, height: 456 })
  await page.addInitScript(() => {
    // Leave the production rig, sweep and HUD active. Screenshots are reviewed separately.
    const gl = WebGL2RenderingContext.prototype
    gl.drawArrays = gl.drawArraysInstanced = gl.drawElements = gl.drawElementsInstanced = () => {}
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const time = new Date('2026-02-01T12:00:00Z')
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(+time + 10000))
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  await page.goto('/#stone-duel')
  await page.getByRole('button', { name: 'New Game' }).click()
  await frames(8)
  const hint = page.locator('#road-work')
  await expect(hint).toContainText('Hear')
  await page.keyboard.press('x')
  await frames(18)
  await expect(hint).toContainText('Challenge')
  await page.keyboard.press('n')
  await frames(2)
  const hp = page.locator('[role="meter"][aria-label="Stone troll"]')
  await expect(hp).toHaveAttribute('aria-valuenow', '9')
  await page.keyboard.press('z')
  await frames(9)
  expect(Number(await hp.getAttribute('aria-valuenow'))).toBeLessThan(9)
  await page.keyboard.down('s')
  await frames(26)
  await page.keyboard.up('s')
  await expect(hp).not.toBeVisible()
  expect(errors).toEqual([])
})
