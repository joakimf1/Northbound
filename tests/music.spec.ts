import { test, expect } from '@playwright/test'

// The first calm tune begins a little after the start; a bout with Brand
// calls up the drums, and sheathing ends them. The slider in the View panel
// is kept for the next visit, and at 0 nothing is fetched. The notes, the
// tunes and the rules are tested in music.test.ts.
test('music plays, a fight changes it, and its volume is kept', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || /No music/.test(message.text())) errors.push(message.text())
  })
  let fetched = 0
  page.on('request', (request) => {
    if (request.url().includes('players.bin')) fetched++
  })
  // Small and plain: this is about what is heard.
  await page.setViewportSize({ width: 640, height: 400 })
  await page.addInitScript(() => {
    localStorage['northbound.view.v1'] ??= JSON.stringify({ quality: 'Low', effects: false, chosen: true })
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  const slider = page.locator('#music')
  /** Lets the game run until the music is what it should be. */
  const until = async (name: RegExp, steps: number) => {
    for (let i = 0; i < steps && !name.test((await slider.getAttribute('data-playing')) ?? ''); i++) await page.clock.fastForward(400)
    await expect(slider).toHaveAttribute('data-playing', name)
  }
  await page.goto('/#yard')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await until(/^(smoke-over-the-roofs|the-net-menders)$/, 60)

  await page.keyboard.press('i')
  await page.keyboard.press('b')
  await page.locator('.slot[title="Seax"]').dblclick()
  await page.keyboard.press('i')
  await page.clock.fastForward(200)
  await page.mouse.move(320, 200)
  await page.keyboard.press('x')
  await until(/^(shield-wall|wolves-at-the-ford)$/, 20)
  // X is ignored while a stroke is being played or the player reels, so try again (as in combat.spec.ts).
  const frames = async (count: number) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(100)
  }
  for (let i = 0; i < 4 && (await page.locator('#bout').isVisible()); i++) {
    await frames(12)
    await page.keyboard.press('x')
    await frames(20)
  }
  await expect(page.locator('#bout')).toBeHidden()
  // The last chord rings out in the time of the sound, not of the game.
  await expect(async () => {
    await page.clock.fastForward(400)
    await expect(slider).toHaveAttribute('data-playing', '', { timeout: 100 })
  }).toPass({ timeout: 40000 })
  expect(fetched).toBe(1)

  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '0'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect(page.locator('#loudness')).toHaveText('Off')
  await page.reload()
  await expect(page.locator('#loudness')).toHaveText('Off')
  await page.getByRole('button', { name: /New Game/ }).click()
  await page.clock.fastForward(400)
  expect(fetched).toBe(1)
  expect(errors).toEqual([])
})
