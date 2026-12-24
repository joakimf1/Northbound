import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

// Westreach (src/westreach/) in the running game: out with the Fulmar from
// the beach at Ravnhavn and home again; and a save made out there, with a
// word and a trade by the hall; and out and home on a phone, by finger alone.
// Rasterization is skipped, as in hunt.spec.ts.
// Fails on any page or console error.
async function open(page: Page, hash: string, phone = false) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  if (!phone) await page.setViewportSize({ width: 720, height: 460 })
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    gl.drawArrays = gl.drawArraysInstanced = gl.drawElements = gl.drawElementsInstanced = () => {}
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  await page.goto('/' + hash)
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  /** Lets the days at sea go by, in a hurry. */
  const arrive = async () => {
    const voyage = page.locator('#voyage')
    await expect(voyage).toBeVisible()
    for (let i = 0; i < 80 && (await voyage.isVisible()); i++) {
      if (phone) await page.touchscreen.tap(195, 300)
      else await page.keyboard.press('Enter')
      await frames(3)
    }
    await expect(voyage).toBeHidden()
    await frames(3)
  }
  return { errors, frames, arrive }
}

test('to Westreach with the Fulmar, and home', async ({ page }) => {
  const { errors, frames, arrive } = await open(page, '#hjalti')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await frames(3)
  const title = page.locator('h1'), hint = page.locator('#road-work')
  await expect(title).toHaveText('Ravnhavn')
  await expect(hint).toContainText('Sail to Westreach · 3 days')
  await page.keyboard.press('n')
  await frames(2)
  await expect(page.locator('#voyage')).toContainText('Day 1 at sea')
  await arrive()
  await expect(title).toHaveText('Fossavik')
  await expect(hint).toContainText('Sail home to Ravnhavn')

  // Its own sheets are in the chart case, and the journal knows where one is.
  await page.keyboard.press('m')
  await expect(page.locator('#local-map h2')).toHaveText('Fossavik')
  await expect(page.locator('#local-map')).toContainText('Westreach')
  await page.keyboard.press('m')
  await page.keyboard.press('l')
  const journal = page.locator('#journal')
  await expect(journal.locator('h2')).toHaveText('Day 4 of Spring')
  await expect(journal.locator('.journal-ideas')).toContainText('Hjalti at the jetty sails you home')
  // No word of the roads at home crosses the sea.
  await expect(journal.locator('.journal-roads')).toHaveCount(0)
  await page.keyboard.press('l')

  await page.keyboard.press('n')
  await frames(2)
  await arrive()
  await expect(title).toHaveText('Ravnhavn')
  await expect(hint).toContainText('Sail to Westreach · 3 days')
  await page.keyboard.press('l')
  await expect(journal.locator('h2')).toHaveText('Day 7 of Spring')
  await expect(journal.locator('.journal-roads')).toBeVisible()
  expect(errors).toEqual([])
})

test('a save made in Westreach goes on there', async ({ page }) => {
  const save = JSON.parse(readFileSync(new URL('./fixtures/save-v3.json', import.meta.url), 'utf8'))
  // Beside Thorhalla, before the hall.
  Object.assign(save.data.world, { 'westreach:player/stay': [-31, 5, 21.9, 1.2], 'westreach:map/known': 30 })
  const { errors, frames, arrive } = await open(page, '')
  const menu = page.locator('#menu')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu.getByRole('button', { name: 'Import save' }).click()])
  await chooser.setFiles({ name: 'northbound-westreach.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save)) })
  await expect(menu).toBeHidden()
  await frames(2)
  await arrive()
  await expect(page.locator('h1')).toHaveText('Fossavik')

  const hint = page.locator('#road-work')
  await expect(hint).toContainText('Ask Thorhalla about the ships')
  await page.keyboard.press('n')
  await frames(2)
  await expect(page.locator('#toast')).toContainText('Two summers running')
  await expect(hint).toContainText('Trade with Thorhalla')
  await page.keyboard.press('n')
  await frames(2)
  const trade = page.locator('#trade-panel')
  await expect(trade).toBeVisible()
  await expect(trade).toContainText('Bolt of homespun')
  await trade.getByRole('button', { name: 'Leave' }).click()

  // What is saved now is the place out there, and the errand under way.
  await page.keyboard.press('Escape')
  const [download] = await Promise.all([page.waitForEvent('download'), menu.getByRole('button', { name: 'Export save' }).click()])
  const { world } = JSON.parse(readFileSync((await download.path())!, 'utf8')).data
  expect(world['westreach:quest/sunstone-stage']).toBe('hermit')
  const [x, , z] = world['westreach:player/stay']
  expect(Math.hypot(x + 31, z - 21.9)).toBeLessThan(1.5)

  // A new game begins at home, with all of it back in place.
  await menu.getByRole('button', { name: 'Main menu' }).click()
  await menu.getByRole('button', { name: 'New Game' }).click()
  const sure = menu.getByRole('button', { name: /Start|Yes|Begin/ })
  if (await sure.count()) await sure.first().click()
  await frames(4)
  await expect(page.locator('h1')).toHaveText('Ravnhavn')
  expect(errors).toEqual([])
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a finger takes the passage out and home, and the charts fit', async ({ page }) => {
    const { errors, frames, arrive } = await open(page, '#hjalti', true)
    await page.locator('#menu').getByRole('button', { name: 'New Game' }).tap()
    await frames(3)
    // There is no N on a phone: the offer is the button, clear of the others.
    const title = page.locator('h1'), offer = page.locator('#road-work')
    await expect(offer).toHaveText(/^Sail to Westreach · 3 days/)
    const box = (await offer.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    for (const button of await page.locator('#touch .pad .touch-button').all())
      expect((await button.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height)
    await offer.tap()
    await frames(2)
    await expect(page.locator('#voyage')).toContainText('Day 1 at sea')
    await arrive()
    await expect(title).toHaveText('Fossavik')

    // The names of the charts end before the cross, and the sheet lies below the menu.
    await page.locator('#touch .map').tap()
    await frames(3)
    const cross = (await page.locator('#local-map .map-close').boundingBox())!
    for (const tab of await page.locator('#local-map .map-tabs button').all()) {
      const { x, width } = (await tab.boundingBox())!
      expect(x + width).toBeLessThanOrEqual(cross.x)
    }
    const menu = (await page.locator('#touch .back').boundingBox())!
    expect((await page.locator('#local-map').boundingBox())!.y).toBeGreaterThanOrEqual(menu.y + menu.height)
    await page.locator('#touch .back').tap()
    await frames(3)

    await expect(offer).toHaveText(/^Sail home to Ravnhavn/)
    await offer.tap()
    await frames(2)
    await arrive()
    await expect(title).toHaveText('Ravnhavn')
    expect(errors).toEqual([])
  })
})
