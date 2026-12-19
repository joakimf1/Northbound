import { test, expect, type Page } from '@playwright/test'

// The outlaw on the holding lane (#outlaw: 21:00 at the fork on a night he
// is out). He steps out and names his toll; F pays it. Another night the
// player pushes past him unarmed, loses the bout and is robbed, and comes to
// at the foot of the village trail. Fails on any page or console error.
async function start(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/#outlaw')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  return errors
}

const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

/** Runs frames until `done` holds for the toasts seen, or `limit` frames pass. */
async function until(page: Page, done: (seen: string[]) => boolean, limit: number, seen: string[] = []) {
  for (let i = 0; i < limit && !done(seen); i++) {
    await page.clock.fastForward(100)
    const text = await toast(page)
    if (text && text !== seen.at(-1)) seen.push(text)
  }
  return seen
}

/** Sells the starting dried fish to Asmund, so there is silver to lose. */
async function sellFish(page: Page) {
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('northbound:trade', { detail: { speaker: 'ravnhavn:npc/merchant' } })),
  )
  const fish = page.locator('#trade-panel .trade-item', { hasText: 'Dried fish' }).first()
  await fish.getByRole('button', { name: /^Sell all/ }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#trade-panel')).toBeHidden()
}

const silver = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', key: 'l' }))
    const purse = document.querySelector('#journal .ledger-purses dd')?.textContent ?? ''
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', key: 'l' }))
    return Number(purse)
  })

test('the outlaw names his toll and F pays it', async ({ page }) => {
  const errors = await start(page)
  const seen = await until(page, (s) => s.some((t) => /steps out of the trees/.test(t)), 40)
  expect(seen.join(' | ')).toContain('Empty purse')
  await sellFish(page)
  await until(page, () => false, 3)
  const hint = page.locator('#encounter-hint')
  await expect(hint).toBeVisible()
  await expect(hint).toHaveText(/^F\s*Pay \d+ silver·X\s*Draw and fight·Run$/)
  const before = await silver(page)
  await page.keyboard.press('KeyF')
  await until(page, (s) => s.some((t) => /You hand over/.test(t)), 10, seen)
  expect(seen.join(' | ')).toMatch(/You hand over \d+ silver/)
  await expect(hint).toBeHidden()
  expect(await silver(page)).toBeLessThan(before)
  expect(errors).toEqual([])
})

test('pushing past him unarmed ends in a robbery, not death', async ({ page }) => {
  // The bout lasts many seconds of rendered frames under software WebGL;
  // a small view keeps it quicker, and CI runners are slower still.
  test.slow()
  await page.setViewportSize({ width: 640, height: 400 })
  const errors = await start(page)
  await until(page, (s) => s.some((t) => /steps out of the trees/.test(t)), 40)
  await sellFish(page)
  const before = await silver(page)
  expect(before).toBeGreaterThan(0)
  // Walk up the lane into him.
  await page.keyboard.down('KeyW')
  const seen = await until(page, (s) => s.some((t) => /Have it your way/.test(t)), 120)
  await page.keyboard.up('KeyW')
  expect(seen.join(' | ')).toContain('Have it your way')
  await expect(page.locator('#bout')).toContainText('Outlaw')
  await until(page, (s) => s.some((t) => /You come to/.test(t)), 400, seen)
  expect(seen.join(' | ')).toMatch(/You come to at the foot of the village trail/)
  expect(seen.join(' | ')).toMatch(/The outlaw touches you, 0–2\.( \||$)/)
  expect(await silver(page)).toBe(before - Math.floor(before / 2))
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toContainText('The outlaw on the holding lane robbed you.')
  expect(errors).toEqual([])
})
