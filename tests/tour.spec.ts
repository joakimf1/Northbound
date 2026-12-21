import { test, expect, type Page } from '@playwright/test'

// A tour of every place (night list item 11): one game, and the developer
// tools' Travel (src/dev/tools.ts `destinations`) to each place in turn. At
// each stop the game must say it travelled, draw a detailed picture (a plain
// or empty frame compresses to almost nothing) and raise no page or console
// error. Each stop's picture is kept with the test output for review.
const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

test('every place can be reached and drawn without errors', async ({ page }, info) => {
  // SwiftShader on shared CI runners can take over 12 minutes for the full
  // route. Leave time for the other tests in the 30-minute job.
  test.setTimeout((process.env.CI ? 16 : 12) * 60_000)
  const errors: string[] = []
  let at = 'start'
  page.on('pageerror', (error) => errors.push(`${at}: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${at}: ${message.text()}`)
  })
  await page.setViewportSize({ width: 800, height: 480 })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/?dev#market')
  const menu = page.locator('#menu')
  await menu.getByRole('button', { name: 'New Game' }).click()
  await expect(menu).toBeHidden()
  await page.clock.fastForward(200)

  const developer = menu.locator('.settings .settings-developer')
  const place = developer.getByRole('combobox', { name: 'Place' })
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Settings' }).click()
  const stops = await place.locator('option').evaluateAll((options) =>
    options.map((o) => ({ id: (o as HTMLOptionElement).value, name: o.textContent ?? '' })),
  )
  expect(stops.length).toBeGreaterThan(20)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()

  const thin: string[] = []
  for (const stop of stops) {
    at = stop.id
    await page.keyboard.press('Escape')
    await menu.getByRole('button', { name: 'Settings' }).click()
    await place.selectOption(stop.id)
    await developer.getByRole('button', { name: 'Go' }).click()
    await expect(menu).toBeHidden()
    await expect.poll(() => toast(page), { message: stop.id }).toMatch(/^Travelled to /)
    for (let i = 0; i < 10; i++) await page.clock.fastForward(100)
    const shot = await page.screenshot({ path: info.outputPath(`${stop.id}.png`) })
    if (shot.length < 40_000) thin.push(`${stop.id} (${shot.length} bytes)`)
  }
  expect(thin, 'places drawn plain or empty').toEqual([])
  expect(errors).toEqual([])
})
