import { test, expect, type Page } from '@playwright/test'

// Ice fishing (src/seafaring/ice-fishing.ts) in the running game: the #ice
// start stands the traveller on the frozen bight at 11:00 on Day 12 of
// Winter. N cuts a hole, F lowers the line, and F at the jerk lands a cod.
// Rasterization is skipped, as in hunt.spec.ts. Fails on any page error.
async function start(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 640, height: 400 })
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    gl.drawArrays = gl.drawArraysInstanced = gl.drawElements = gl.drawElementsInstanced = () => {}
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  await page.goto('/#ice')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await frames(3)
  return { frames, errors }
}

test('a hole in the ice gives a cod', async ({ page }) => {
  const { frames, errors } = await start(page)
  const prompt = page.locator('#boat-hint')
  await expect(prompt).toContainText('N · Cut a hole with Ottar’s chisel')
  await page.keyboard.press('n')
  await frames(3)
  await expect(prompt).toContainText('Cutting a hole')
  await frames(76)
  await expect(prompt).toContainText('F · ')
  await page.keyboard.press('f')
  await frames(3)
  await expect(prompt).toContainText('Watch the line')
  // The bite comes within some seconds; its window is short.
  let bitten = false
  for (let i = 0; i < 160 && !bitten; i++) {
    await frames(1)
    bitten = /Pull up the cod/.test((await prompt.textContent()) ?? '')
  }
  expect(bitten).toBe(true)
  await page.keyboard.press('f')
  await frames(2)
  await expect(page.locator('#toast')).toContainText('cod')
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal .journal-ideas')).toContainText('The bight past the creek is frozen')
  expect(errors).toEqual([])
})
