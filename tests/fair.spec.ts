import { test, expect, type Page } from '@playwright/test'

// Market day (src/npc/fair.ts) in the running game: the #fair start stands
// the traveller by the stalls at 11:00 on Day 5 of Spring. The market is
// called, the journal tells of it, a visitor answers F, and N at a counter
// opens the trade; dried fish from the pack sells to Gyda.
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
  await page.goto('/#fair')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  return { frames, errors }
}

test('traders set up on market day, answer, and buy dried fish', async ({ page }) => {
  const { frames, errors } = await start(page)
  const toast = page.locator('#toast'), prompt = page.locator('#road-work')
  let called = ''
  for (let i = 0; i < 60 && !/Market day/.test(called); i++) {
    await frames(1)
    called = (await toast.textContent()) ?? ''
  }
  expect(called).toBe('Market day. Traders from Vikstrand, Ironwood and the hills have set up along the trail until 16:00.')

  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal h2')).toHaveText('Day 5 of Spring')
  await expect(page.locator('#journal .journal-ideas')).toContainText('It is market day until 16:00')
  await page.keyboard.press('KeyL')

  // Up the trail and over to Gyda's counter on the left-hand side.
  await page.keyboard.down('w')
  await frames(8)
  await page.keyboard.up('w')
  await page.keyboard.down('a')
  for (let i = 0; i < 25 && !/Trade with Gyda/.test((await prompt.textContent()) ?? ''); i++) await frames(1)
  await frames(5)
  await page.keyboard.up('a')
  await frames(3)
  await expect(prompt).toContainText('N · Trade with Gyda')
  // Her model may still be on its way.
  await expect(async () => {
    await frames(1)
    expect(await prompt.textContent()).toContain('F · Gyda · Hill farms · Food and wool')
  }).toPass({ timeout: 20000 })
  await page.keyboard.press('f')
  await frames(2)
  await expect(toast).toContainText('Gyda · The round ones are barley')

  await page.keyboard.press('n')
  const trade = page.locator('#trade-panel')
  await expect(trade).toContainText('Gyda')
  await expect(trade).toContainText('Wool')
  const fish = trade.locator('.trade-item').filter({ hasText: 'Dried fish' }).first()
  await fish.getByRole('button', { name: 'Sell 1 dried fish' }).click()
  await expect(fish).toContainText('you have 3')
  expect(errors).toEqual([])
})
